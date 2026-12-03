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
  HearingHistoryInput,
  PAROLE_UNKNOWN_TEXT,
  paroleBoardReportSchema,
  paroleCasesFixtureByState,
  ParoleHearingHistoryEntry,
} from "~datatypes";

import { paroleBoardReportsFixture } from "../../../../tools/fixtures/paroleBoardReports";
import { resolveHearingHistory } from "../hearingHistory";

// The schema's own types, so a schema change that no longer fits the config
// fails the type check here.
type Input = HearingHistoryInput;
type RowEntry = NonNullable<Input["rows"]>[string];

const EDITED_AT = new Date("2026-11-18T15:00:00Z");
const REMOVED_AT = new Date("2026-11-19T15:00:00Z");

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

const GRANTED: ParoleHearingHistoryEntry = {
  externalId: "930101",
  hearingDate: "2018-01-15",
  hearingType: "Hearing",
  hearingDecision: "Grant Parole",
};
const DENIED: ParoleHearingHistoryEntry = {
  externalId: "930102",
  hearingDate: "2019-11-20",
  hearingType: "Hearing",
  hearingDecision: "Deny Parole & Pass to FTRD",
};
const SCHEDULED: ParoleHearingHistoryEntry = {
  externalId: "930103",
  hearingDate: "2021-05-04",
  hearingType: "Executive Decision",
  hearingDecision: "Schedule Hearing",
};

const DENIED_LABEL = "11/2019, Hearing, Deny Parole & Pass to FTRD";
const CORRECTED_OUTCOME = "Denied, passed to full term release date";

const atlasRow = (entry: Omit<RowEntry, "source">): RowEntry => ({
  source: "ATLAS",
  ...entry,
});

const phiRow = (fields: RowEntry["fields"]): RowEntry => ({
  source: "PHI",
  fields,
});

const ids = (input: Input | undefined, hearings = [GRANTED, DENIED]) =>
  resolveHearingHistory(hearings, input).rows.map((row) => row.id);

describe("resolveHearingHistory", () => {
  it("shows each hearing Atlas lists, with its month, type, and outcome, before the PHI enters anything", () => {
    const section = resolveHearingHistory([GRANTED, DENIED], undefined);

    expect(section.fields).toEqual({});
    expect(section.rows).toEqual([
      {
        id: "930101",
        status: "IN_ATLAS",
        label: "1/2018, Hearing, Grant Parole",
        fields: {
          date: atlasValue("2018-01"),
          hearingType: atlasValue("Hearing"),
          outcome: atlasValue("Grant Parole"),
        },
      },
      {
        id: "930102",
        status: "IN_ATLAS",
        label: DENIED_LABEL,
        fields: {
          date: atlasValue("2019-11"),
          hearingType: atlasValue("Hearing"),
          outcome: atlasValue("Deny Parole & Pass to FTRD"),
        },
      },
    ]);
  });

  it("names a hearing with no decision by its month and type", () => {
    const [row] = resolveHearingHistory(
      [{ ...DENIED, hearingDecision: undefined }],
      undefined,
    ).rows;

    expect(row.label).toBe("11/2019, Hearing");
    expect(row.fields.outcome).toEqual(atlasValue(null));
  });

  it("leaves the type empty, and out of the name, for a hearing with no type in Atlas", () => {
    const [row] = resolveHearingHistory(
      [{ ...DENIED, hearingType: PAROLE_UNKNOWN_TEXT }],
      undefined,
    ).rows;

    expect(row.label).toBe("11/2019, Deny Parole & Pass to FTRD");
    expect(row.fields.hearingType).toEqual(atlasValue(null));
  });

  it("leaves out a hearing with no ID, which has nothing to key input on", () => {
    expect(
      ids(undefined, [{ ...GRANTED, externalId: undefined }, DENIED]),
    ).toEqual(["930102"]);
  });

  it("sorts hearings oldest first whatever order Atlas sends them in", () => {
    expect(ids(undefined, [SCHEDULED, GRANTED, DENIED])).toEqual([
      "930101",
      "930102",
      "930103",
    ]);
  });

  it("shows the PHI's corrected outcome, with who corrected it and Atlas's value", () => {
    const [, denied] = resolveHearingHistory([GRANTED, DENIED], {
      rows: {
        "930102": atlasRow({
          atlasLabel: DENIED_LABEL,
          fields: { outcome: phiEdit(CORRECTED_OUTCOME) },
        }),
      },
    }).rows;

    expect(denied.fields.outcome).toEqual({
      value: CORRECTED_OUTCOME,
      source: "PHI",
      atlasValue: "Deny Parole & Pass to FTRD",
      editedBy: "phi@us_id.gov",
      editedAt: EDITED_AT,
    });
    // The values the PHI left alone keep following Atlas.
    expect(denied.fields.hearingType).toEqual(atlasValue("Hearing"));
    expect(denied.fields.date).toEqual(atlasValue("2019-11"));
  });

  it("shows Atlas's value again once the PHI reverts their correction", () => {
    // Reverting deletes the field's entry and leaves the row's other entries.
    const [, denied] = resolveHearingHistory([GRANTED, DENIED], {
      rows: {
        "930102": atlasRow({
          atlasLabel: DENIED_LABEL,
          fields: { hearingType: phiEdit("Regular Hearing") },
        }),
      },
    }).rows;

    expect(denied.fields.outcome).toEqual(
      atlasValue("Deny Parole & Pass to FTRD"),
    );
    expect(denied.fields.hearingType.value).toBe("Regular Hearing");
  });

  it("keeps the PHI's correction when Atlas later changes the decision, and shows Atlas's new one beside it", () => {
    const [, denied] = resolveHearingHistory(
      [GRANTED, { ...DENIED, hearingDecision: "Deny Parole" }],
      {
        rows: {
          "930102": atlasRow({
            atlasLabel: DENIED_LABEL,
            fields: { outcome: phiEdit(CORRECTED_OUTCOME) },
          }),
        },
      },
    ).rows;

    expect(denied.label).toBe("11/2019, Hearing, Deny Parole");
    expect(denied.fields.outcome.value).toBe(CORRECTED_OUTCOME);
    expect(denied.fields.outcome.atlasValue).toBe("Deny Parole");
  });

  it("leaves out a hearing the PHI removed", () => {
    expect(
      ids({
        rows: {
          "930102": atlasRow({
            atlasLabel: DENIED_LABEL,
            removed: { by: "phi@us_id.gov", at: REMOVED_AT },
          }),
        },
      }),
    ).toEqual(["930101"]);
  });

  it("shows a hearing the PHI added among Atlas's, by its date, with no label", () => {
    const section = resolveHearingHistory([GRANTED, DENIED], {
      rows: {
        phi_1793800000000_a1b2c3d4: phiRow({
          date: phiEdit("2019-02"),
          hearingType: phiEdit("Parole Revocation Hearing"),
          outcome: phiEdit("Parole revoked"),
        }),
      },
    });

    expect(section.rows.map((row) => row.id)).toEqual([
      "930101",
      "phi_1793800000000_a1b2c3d4",
      "930102",
    ]);
    const [, added] = section.rows;
    expect(added.status).toBe("ADDED_BY_PHI");
    expect(added.label).toBeNull();
    expect(added.fields.hearingType.value).toBe("Parole Revocation Hearing");
  });

  it("puts hearings the PHI added without a date last, in the order they added them", () => {
    expect(
      ids({
        rows: {
          phi_1793800000900_b2c3d4e5: phiRow({}),
          phi_1793800000100_a1b2c3d4: phiRow({
            hearingType: phiEdit("Hearing"),
          }),
        },
      }),
    ).toEqual([
      "930101",
      "930102",
      "phi_1793800000100_a1b2c3d4",
      "phi_1793800000900_b2c3d4e5",
    ]);
  });

  it("moves a hearing when the PHI changes its date", () => {
    expect(
      ids({
        rows: {
          "930101": atlasRow({
            atlasLabel: "1/2018, Hearing, Grant Parole",
            fields: { date: phiEdit("2020-06") },
          }),
        },
      }),
    ).toEqual(["930102", "930101"]);
  });

  it("keeps a hearing the PHI corrected after it drops out of Atlas, under its saved label", () => {
    const section = resolveHearingHistory([GRANTED], {
      rows: {
        "930102": atlasRow({
          atlasLabel: DENIED_LABEL,
          fields: { outcome: phiEdit(CORRECTED_OUTCOME) },
        }),
      },
    });

    expect(
      section.rows.map(({ id, status, label }) => [id, status, label]),
    ).toEqual([
      ["930101", "IN_ATLAS", "1/2018, Hearing, Grant Parole"],
      ["930102", "NO_LONGER_IN_ATLAS", DENIED_LABEL],
    ]);
    const [, gone] = section.rows;
    expect(gone.fields.outcome.value).toBe(CORRECTED_OUTCOME);
    // Atlas no longer has the hearing, so the values the PHI left alone are
    // gone with it.
    expect(gone.fields.date).toEqual(atlasValue(null));
  });

  it("drops a hearing that left Atlas once none of the PHI's values are on it", () => {
    expect(
      ids(
        {
          rows: {
            "930102": atlasRow({ atlasLabel: DENIED_LABEL, fields: {} }),
          },
        },
        [GRANTED],
      ),
    ).toEqual(["930101"]);
  });
});

describe("the offline report fixture", () => {
  // The fixture's rows key on the offline case's synthetic hearing IDs, so
  // the two fixtures have to stay in step.
  it("resolves to the added hearing, three from Atlas with one corrected, and one that left Atlas, without the removed one", () => {
    const report = paroleBoardReportSchema.parse(
      paroleBoardReportsFixture.report,
    );
    const { hearingHistory } =
      paroleCasesFixtureByState.US_ID[report.pseudonymizedId];

    const section = resolveHearingHistory(
      hearingHistory ?? [],
      report.sections.hearingHistory,
    );

    expect(
      section.rows.map(({ id, status, fields }) => [
        id,
        status,
        fields.outcome.source,
      ]),
    ).toEqual([
      ["phi_1793800120000_c9d0e1f2", "ADDED_BY_PHI", "PHI"],
      ["930001", "IN_ATLAS", "ATLAS"],
      ["930003", "IN_ATLAS", "PHI"],
      ["930004", "IN_ATLAS", "ATLAS"],
      ["930099", "NO_LONGER_IN_ATLAS", "PHI"],
    ]);
  });
});
