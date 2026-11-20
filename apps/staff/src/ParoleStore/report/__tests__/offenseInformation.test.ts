// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2026 Recidiviz, Inc.
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with this program.  If not, see <https://www.gnu.org/licenses/>.
// =============================================================================

import {
  OffenseInformationInput,
  paroleBoardReportSchema,
  paroleCasesFixtureByState,
  ParoleOffense,
} from "~datatypes";

import { paroleBoardReportsFixture } from "../../../../tools/fixtures/paroleBoardReports";
import {
  instantOffenseLabel,
  resolveOffenseInformation,
} from "../offenseInformation";

// The schema's own types, so a schema change that no longer fits the config
// fails the type check here.
type Input = OffenseInformationInput;
type RowEntry = NonNullable<Input["rows"]>[string];

const EDITED_AT = new Date("2026-11-12T15:00:00Z");

const phiEdit = <T>(value: T | null) => ({
  value,
  updatedBy: "phi@example.com",
  updatedAt: EDITED_AT,
});

const atlasValue = <T>(value: T | null) => ({
  value,
  source: "ATLAS",
  atlasValue: value,
  editedBy: null,
  editedAt: null,
});

const NOT_ENTERED = atlasValue(null);

function makeOffense(fields: Partial<ParoleOffense>): ParoleOffense {
  return {
    id: "1001",
    county: "Ada County",
    docket: "CR25-08-1142",
    conviction: "Robbery",
    classFelony: "Felony",
    sentence: "10 years DOC",
    dateOfOffense: "2019-06-01",
    convictionDate: "2020-01-15",
    statute: "18-6501",
    sentencingDate: "2020-01-15",
    sentenceStartDate: "2020-01-20",
    paroleEligibilityDate: "2026-03-01",
    fullTermDate: "2029-12-08",
    indeterminateStartDate: "2026-06-01",
    indeterminateEndDateInclusive: "2029-12-07",
    ...fields,
  };
}

const ROBBERY = makeOffense({});
const ESCAPE = makeOffense({
  id: "1002",
  docket: "CR25-11-0877",
  conviction: "Escape",
  statute: "18-2505",
  sentencingDate: "2024-11-17",
});

const atlasRow = (entry: Omit<RowEntry, "source">): RowEntry => ({
  source: "ATLAS",
  ...entry,
});

describe("instantOffenseLabel", () => {
  it("names the charge, its statute, and the case number", () => {
    expect(instantOffenseLabel(ROBBERY)).toBe(
      "Robbery §18-6501, Case # CR25-08-1142",
    );
  });

  it("leaves out a statute Atlas doesn't have", () => {
    expect(instantOffenseLabel({ ...ROBBERY, statute: undefined })).toBe(
      "Robbery, Case # CR25-08-1142",
    );
  });
});

describe("resolveOffenseInformation", () => {
  it("shows Atlas's offenses, in Atlas's order, before the PHI enters anything", () => {
    const section = resolveOffenseInformation([ROBBERY, ESCAPE], undefined);

    expect(section.fields).toEqual({
      psychologicalEvaluation: NOT_ENTERED,
      victim: NOT_ENTERED,
    });
    expect(
      section.rows.map(({ id, status, label, fields }) => ({
        id,
        status,
        label,
        sentencingDate: fields.sentencingDate,
      })),
    ).toEqual([
      {
        id: "1001",
        status: "IN_ATLAS",
        label: "Robbery §18-6501, Case # CR25-08-1142",
        sentencingDate: atlasValue("2020-01-15"),
      },
      {
        id: "1002",
        status: "IN_ATLAS",
        label: "Escape §18-2505, Case # CR25-11-0877",
        sentencingDate: atlasValue("2024-11-17"),
      },
    ]);
  });

  it("carries every fact the card shows, so a submitted report keeps them", () => {
    const [row] = resolveOffenseInformation(
      [makeOffense({ isLife: false, isOutOfState: true, isDeterminate: true })],
      undefined,
    ).rows;

    expect(
      Object.fromEntries(
        Object.entries(row.fields).map(([name, field]) => [name, field.value]),
      ),
    ).toEqual({
      sentencingDate: "2020-01-15",
      conviction: "Robbery",
      statute: "18-6501",
      docket: "CR25-08-1142",
      sentenceStartDate: "2020-01-20",
      paroleEligibilityDate: "2026-03-01",
      fullTermDate: "2029-12-08",
      indeterminateStartDate: "2026-06-01",
      indeterminateEndDateInclusive: "2029-12-07",
      isLife: false,
      isOutOfState: true,
      isDeterminate: true,
    });
  });

  it("leaves out an offense with no id, which has nothing to key input on", () => {
    const section = resolveOffenseInformation(
      [makeOffense({ id: undefined }), ESCAPE],
      undefined,
    );

    expect(section.rows.map((row) => row.id)).toEqual(["1002"]);
  });

  it("starts an interstate compact sentence's date empty, since Atlas has none", () => {
    const [row] = resolveOffenseInformation(
      [makeOffense({ sentencingDate: undefined })],
      undefined,
    ).rows;

    expect(row.fields.sentencingDate).toEqual(NOT_ENTERED);
  });

  it("shows the PHI's sentencing date over Atlas's, with Atlas's beside it", () => {
    const [row] = resolveOffenseInformation([ROBBERY], {
      rows: {
        "1001": atlasRow({
          atlasLabel: "Robbery §18-6501, Case # CR25-08-1142",
          fields: { sentencingDate: phiEdit("2020-01-17") },
        }),
      },
    }).rows;

    expect(row.status).toBe("IN_ATLAS");
    expect(row.fields.sentencingDate).toEqual({
      value: "2020-01-17",
      source: "PHI",
      atlasValue: "2020-01-15",
      editedBy: "phi@example.com",
      editedAt: EDITED_AT,
    });
    // The PHI corrects only the date, so the other facts stay Atlas's.
    expect(row.fields.conviction).toEqual(atlasValue("Robbery"));
  });

  it("keeps the PHI's date when Atlas later changes its own", () => {
    const [row] = resolveOffenseInformation(
      [makeOffense({ sentencingDate: "2020-02-01" })],
      {
        rows: {
          "1001": atlasRow({
            fields: { sentencingDate: phiEdit("2020-01-17") },
          }),
        },
      },
    ).rows;

    expect(row.fields.sentencingDate.value).toBe("2020-01-17");
    expect(row.fields.sentencingDate.atlasValue).toBe("2020-02-01");
  });

  it("keeps a date the PHI cleared empty rather than falling back to Atlas's", () => {
    const [row] = resolveOffenseInformation([ROBBERY], {
      rows: {
        "1001": atlasRow({ fields: { sentencingDate: phiEdit(null) } }),
      },
    }).rows;

    expect(row.fields.sentencingDate.value).toBeNull();
    expect(row.fields.sentencingDate.source).toBe("PHI");
  });

  it("keeps an offense the PHI dated after it drops out of Atlas, under its saved label", () => {
    const section = resolveOffenseInformation([ESCAPE], {
      rows: {
        "1001": atlasRow({
          atlasLabel: "Robbery §18-6501, Case # CR25-08-1142",
          fields: { sentencingDate: phiEdit("2020-01-17") },
        }),
      },
    });

    expect(
      section.rows.map(({ id, status, label }) => [id, status, label]),
    ).toEqual([
      ["1002", "IN_ATLAS", "Escape §18-2505, Case # CR25-11-0877"],
      ["1001", "NO_LONGER_IN_ATLAS", "Robbery §18-6501, Case # CR25-08-1142"],
    ]);
    const [, gone] = section.rows;
    expect(gone.fields.sentencingDate.value).toBe("2020-01-17");
    // Atlas no longer has the offense, so its facts are gone with it.
    expect(gone.fields.conviction).toEqual(NOT_ENTERED);
  });

  it("drops an offense that left Atlas once the PHI has reverted every edit on it", () => {
    const section = resolveOffenseInformation([ESCAPE], {
      rows: {
        "1001": atlasRow({
          atlasLabel: "Robbery §18-6501, Case # CR25-08-1142",
          fields: {},
        }),
      },
    });

    expect(section.rows.map((row) => row.id)).toEqual(["1002"]);
  });

  it("leaves out a row marked as the PHI's, since the PHI can't add an offense", () => {
    const section = resolveOffenseInformation([ROBBERY], {
      rows: {
        phi_1793800000000_a1b2c3d4: {
          source: "PHI",
          fields: { sentencingDate: phiEdit("2020-01-17") },
        },
      },
    });

    expect(section.rows.map((row) => row.id)).toEqual(["1001"]);
  });

  it("shows the PHI's Case Details answers", () => {
    const { fields } = resolveOffenseInformation([ROBBERY], {
      fields: {
        psychologicalEvaluation: phiEdit("NONE"),
        victim: phiEdit("NO"),
      },
    });

    expect(fields.psychologicalEvaluation.value).toBe("NONE");
    expect(fields.victim).toEqual({
      value: "NO",
      source: "PHI",
      atlasValue: null,
      editedBy: "phi@example.com",
      editedAt: EDITED_AT,
    });
  });
});

describe("the offline report fixture", () => {
  // The fixture's rows key on the offline case's synthetic offense ids, so
  // the two fixtures have to stay in step.
  it("resolves to one corrected offense and one that left Atlas", () => {
    const report = paroleBoardReportSchema.parse(
      paroleBoardReportsFixture.report,
    );
    const { offenses } =
      paroleCasesFixtureByState.US_ID[report.pseudonymizedId].offenseHistory;

    const section = resolveOffenseInformation(
      offenses,
      report.sections.offenseInformation,
    );

    expect(
      section.rows.map(({ id, status, fields }) => [
        id,
        status,
        fields.sentencingDate.source,
      ]),
    ).toEqual([
      ["900101", "IN_ATLAS", "PHI"],
      ["900102", "IN_ATLAS", "ATLAS"],
      ["900103", "IN_ATLAS", "ATLAS"],
      ["900099", "NO_LONGER_IN_ATLAS", "PHI"],
    ]);
    const [corrected] = section.rows;
    expect(corrected.fields.sentencingDate.value).not.toBe(
      corrected.fields.sentencingDate.atlasValue,
    );
  });
});
