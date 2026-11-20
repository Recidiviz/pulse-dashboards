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
  DescriptionOfCrimesInput,
  paroleBoardReportSchema,
  paroleCasesFixtureByState,
  ParoleOffense,
} from "~datatypes";

import { paroleBoardReportsFixture } from "../../../../tools/fixtures/paroleBoardReports";
import { resolveDescriptionOfCrimes } from "../descriptionOfCrimes";
import { resolveOffenseInformation } from "../offenseInformation";

// The schema's own types, so a schema change that no longer fits the config
// fails the type check here.
type Input = DescriptionOfCrimesInput;
type RowEntry = NonNullable<Input["rows"]>[string];

const EDITED_AT = new Date("2026-11-18T15:00:00Z");

const phiEdit = <T>(value: T | null) => ({
  value,
  updatedBy: "phi@us_id.gov",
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

const DESCRIPTION =
  "Took about $300 from a store clerk at gunpoint.\n\nArrested two blocks away.";

function makeOffense(fields: Partial<ParoleOffense>): ParoleOffense {
  return {
    id: "1001",
    county: "Canyon County",
    docket: "CR25-08-1142",
    conviction: "Robbery",
    classFelony: "Felony",
    sentence: "10 years DOC",
    dateOfOffense: "2025-06-01",
    convictionDate: "2025-08-12",
    statute: "18-6501",
    ...fields,
  };
}

const ROBBERY = makeOffense({});
const ESCAPE = makeOffense({
  id: "1002",
  docket: "CR25-11-0877",
  conviction: "Escape",
  statute: "18-2505",
});

const atlasRow = (entry: Omit<RowEntry, "source">): RowEntry => ({
  source: "ATLAS",
  ...entry,
});

describe("resolveDescriptionOfCrimes", () => {
  it("shows a card for each instant offense, with empty boxes, before the PHI writes anything", () => {
    const section = resolveDescriptionOfCrimes([ROBBERY, ESCAPE], undefined);

    expect(section.fields).toEqual({});
    expect(section.rows).toEqual([
      {
        id: "1001",
        status: "IN_ATLAS",
        label: "Robbery §18-6501, Case # CR25-08-1142",
        fields: {
          description: NOT_ENTERED,
          residentComments: NOT_ENTERED,
          conviction: atlasValue("Robbery"),
          statute: atlasValue("18-6501"),
          docket: atlasValue("CR25-08-1142"),
        },
      },
      {
        id: "1002",
        status: "IN_ATLAS",
        label: "Escape §18-2505, Case # CR25-11-0877",
        fields: {
          description: NOT_ENTERED,
          residentComments: NOT_ENTERED,
          conviction: atlasValue("Escape"),
          statute: atlasValue("18-2505"),
          docket: atlasValue("CR25-11-0877"),
        },
      },
    ]);
  });

  it("has the same offenses, ids, and order as Offense Information", () => {
    const offenses = [ESCAPE, makeOffense({ id: undefined }), ROBBERY];

    expect(
      resolveDescriptionOfCrimes(offenses, undefined).rows.map((row) => row.id),
    ).toEqual(
      resolveOffenseInformation(offenses, undefined).rows.map((row) => row.id),
    );
  });

  it("leaves out an offense with no id, which has nothing to key input on", () => {
    const section = resolveDescriptionOfCrimes(
      [makeOffense({ id: undefined })],
      undefined,
    );

    expect(section.rows).toEqual([]);
  });

  it("shows the PHI's text, line breaks and all, with who wrote it", () => {
    const [row] = resolveDescriptionOfCrimes([ROBBERY], {
      rows: {
        "1001": atlasRow({
          atlasLabel: "Robbery §18-6501, Case # CR25-08-1142",
          fields: {
            description: phiEdit(DESCRIPTION),
            residentComments: phiEdit("Says they needed money for rent."),
          },
        }),
      },
    }).rows;

    expect(row.fields.description).toEqual({
      value: DESCRIPTION,
      source: "PHI",
      atlasValue: null,
      editedBy: "phi@us_id.gov",
      editedAt: EDITED_AT,
    });
    expect(row.fields.residentComments.value).toBe(
      "Says they needed money for rent.",
    );
  });

  it("shows a box the PHI emptied as null, marked as theirs", () => {
    const [row] = resolveDescriptionOfCrimes([ROBBERY], {
      rows: { "1001": atlasRow({ fields: { description: phiEdit(null) } }) },
    }).rows;

    expect(row.fields.description.value).toBeNull();
    expect(row.fields.description.source).toBe("PHI");
  });

  it("keeps the PHI's text on an offense whose charge Atlas renames", () => {
    const [row] = resolveDescriptionOfCrimes(
      [makeOffense({ conviction: "Robbery, Armed" })],
      {
        rows: {
          "1001": atlasRow({
            atlasLabel: "Robbery §18-6501, Case # CR25-08-1142",
            fields: { description: phiEdit(DESCRIPTION) },
          }),
        },
      },
    ).rows;

    expect(row.label).toBe("Robbery, Armed §18-6501, Case # CR25-08-1142");
    expect(row.fields.conviction.value).toBe("Robbery, Armed");
    expect(row.fields.description.value).toBe(DESCRIPTION);
  });

  it("keeps an offense the PHI wrote about after it drops out of Atlas, under its saved label", () => {
    const section = resolveDescriptionOfCrimes([ESCAPE], {
      rows: {
        "1001": atlasRow({
          atlasLabel: "Robbery §18-6501, Case # CR25-08-1142",
          fields: { description: phiEdit(DESCRIPTION) },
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
    expect(gone.fields.description.value).toBe(DESCRIPTION);
    // Atlas no longer has the offense, so its facts are gone with it.
    expect(gone.fields.conviction).toEqual(NOT_ENTERED);
  });

  it("drops an offense that left Atlas once none of the PHI's text is on it", () => {
    const section = resolveDescriptionOfCrimes([ESCAPE], {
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
    const section = resolveDescriptionOfCrimes([ROBBERY], {
      rows: {
        phi_1793800000000_a1b2c3d4: {
          source: "PHI",
          fields: { description: phiEdit(DESCRIPTION) },
        },
      },
    });

    expect(section.rows.map((row) => row.id)).toEqual(["1001"]);
  });
});

describe("the offline report fixture", () => {
  // The fixture's rows key on the offline case's synthetic offense ids, so
  // the two fixtures have to stay in step.
  it("resolves to one described offense, two empty ones, and one that left Atlas", () => {
    const report = paroleBoardReportSchema.parse(
      paroleBoardReportsFixture.report,
    );
    const { offenses } =
      paroleCasesFixtureByState.US_ID[report.pseudonymizedId].offenseHistory;

    const section = resolveDescriptionOfCrimes(
      offenses,
      report.sections.descriptionOfCrimes,
    );

    expect(
      section.rows.map(({ id, status, fields }) => [
        id,
        status,
        fields.description.source,
        fields.residentComments.source,
      ]),
    ).toEqual([
      ["900101", "IN_ATLAS", "PHI", "PHI"],
      ["900102", "IN_ATLAS", "ATLAS", "ATLAS"],
      ["900103", "IN_ATLAS", "ATLAS", "ATLAS"],
      ["900099", "NO_LONGER_IN_ATLAS", "PHI", "ATLAS"],
    ]);
  });
});
