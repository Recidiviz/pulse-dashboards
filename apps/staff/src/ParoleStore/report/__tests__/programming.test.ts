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
  ParoleDocProgram,
  ParoleProgramStatus,
  ParoleReportProgramStatus,
  ProgrammingInput,
} from "~datatypes";

import {
  blankProgramRow,
  programDateChanges,
  programLabel,
  programRevertFields,
  resolveProgramming,
} from "../programming";

const EDITED_AT = new Date("2026-11-02T15:00:00Z");

const phiEdit = <T>(value: T | null) => ({
  value,
  updatedBy: "phi@us_id.gov",
  updatedAt: EDITED_AT,
});

const program = (fields: Partial<ParoleDocProgram>): ParoleDocProgram => ({
  name: "Welding",
  type: "Education/Vocational",
  criminogenicNeed: "Employment",
  status: "IN_PROGRESS",
  referralDate: "2025-11-03",
  startDate: "2026-01-05",
  completionDate: null,
  externalId: "900201",
  statusRawText: "ENROLLED",
  ...fields,
});

const WELDING = program({ requiredForRelease: true });
const ANGER_MANAGEMENT = program({
  name: "Anger Management",
  externalId: "900202",
  status: "PENDING",
  statusRawText: "WAITLISTED",
  referralDate: "2026-02-10",
  startDate: undefined,
});

/** Returns the input with values the PHI saved on one row from Atlas. */
const atlasRowInput = (
  id: string,
  fields: NonNullable<NonNullable<ProgrammingInput["rows"]>[string]["fields"]>,
  atlasLabel = "Welding, Enrolled 01/05/2026",
): ProgrammingInput => ({
  rows: { [id]: { source: "ATLAS", atlasLabel, fields } },
});

/** Whether any value anywhere in value is undefined. */
function containsUndefined(value: unknown): boolean {
  if (value === undefined) return true;
  if (value === null || typeof value !== "object" || value instanceof Date) {
    return false;
  }
  return Object.values(value).some(containsUndefined);
}

describe("resolveProgramming", () => {
  it("shows a program the PHI hasn't touched as Atlas has it", () => {
    const [row] = resolveProgramming([WELDING], undefined).rows;

    expect(row).toMatchObject({
      id: "900201",
      status: "IN_ATLAS",
      label: "Welding, Enrolled 01/05/2026",
    });
    expect(row.fields.program).toMatchObject({
      value: "Welding",
      source: "ATLAS",
    });
    expect(row.fields.status.value).toBe("ENROLLED");
    expect(row.fields.date.value).toBe("2026-01-05");
    expect(row.fields.currentlyAssigned.value).toBe(true);
    expect(row.fields.statusRawText.value).toBe("ENROLLED");
  });

  it.each<[ParoleProgramStatus, string, ParoleReportProgramStatus | null]>([
    ["IN_PROGRESS", "ENROLLED", "ENROLLED"],
    ["PENDING", "WAITLISTED", "WAITLISTED"],
    ["DISCHARGED_SUCCESSFUL", "COMPLETE", "COMPLETED"],
    ["DISCHARGED_UNSUCCESSFUL", "REMOVED: DISCIPLINARY", "REMOVED"],
    ["DISCHARGED_OTHER", "REMOVED: TRANSFER", "REMOVED"],
    ["DENIED", "REMOVED FROM WAIT LIST", "REMOVED"],
    ["INTERNAL_UNKNOWN", "SUSPENDED", null],
  ])("pre-fills %s (Atlas's %s) as %s", (status, statusRawText, expected) => {
    const [row] = resolveProgramming(
      [program({ status, statusRawText })],
      undefined,
    ).rows;

    expect(row.fields.status.value).toBe(expected);
    expect(row.fields.statusRawText.value).toBe(statusRawText);
  });

  it.each<[ParoleProgramStatus, string | null]>([
    ["PENDING", "2025-11-03"],
    ["IN_PROGRESS", "2026-01-05"],
    ["DISCHARGED_SUCCESSFUL", "2026-04-30"],
    ["DISCHARGED_UNSUCCESSFUL", "2026-04-30"],
    // A program with no report status, such as Suspended, shows its start.
    ["INTERNAL_UNKNOWN", "2026-01-05"],
  ])("dates a %s program by the date for its status", (status, expected) => {
    const [row] = resolveProgramming(
      [program({ status, completionDate: "2026-04-30" })],
      undefined,
    ).rows;

    expect(row.fields.date.value).toBe(expected);
  });

  it("leaves Currently Assigned empty when Atlas doesn't say", () => {
    const [row] = resolveProgramming([ANGER_MANAGEMENT], undefined).rows;

    expect(row.fields.currentlyAssigned.value).toBeNull();
  });

  it("leaves out a program without an Atlas enrollment ID", () => {
    const rows = resolveProgramming(
      [WELDING, program({ name: "Unkeyed", externalId: undefined })],
      undefined,
    ).rows;

    expect(rows.map((row) => row.id)).toEqual(["900201"]);
  });

  it("shows the PHI's name for a program they renamed, and keeps Atlas's beside it", () => {
    const [row] = resolveProgramming(
      [WELDING],
      atlasRowInput("900201", { program: phiEdit("Welding I") }),
    ).rows;

    expect(row.fields.program).toMatchObject({
      value: "Welding I",
      source: "PHI",
      atlasValue: "Welding",
    });
    expect(row.label).toBe("Welding, Enrolled 01/05/2026");
  });

  it("switches the date to Atlas's date for a status the PHI picks", () => {
    const [completed] = resolveProgramming(
      [program({ completionDate: "2026-04-30" })],
      atlasRowInput("900201", { status: phiEdit("COMPLETED") }),
    ).rows;
    const [waitlisted] = resolveProgramming(
      [program({ referralDate: undefined })],
      atlasRowInput("900201", { status: phiEdit("WAITLISTED") }),
    ).rows;

    expect(completed.fields.date).toMatchObject({
      value: "2026-04-30",
      source: "ATLAS",
    });
    // Atlas has no waitlist date, so the PHI enters one.
    expect(waitlisted.fields.date.value).toBeNull();
  });

  it("keeps the PHI's date and the status saved with it after Atlas moves the program on", () => {
    const [waitlistedRow] = resolveProgramming(
      [ANGER_MANAGEMENT],
      undefined,
    ).rows;
    const input = atlasRowInput(
      "900202",
      Object.fromEntries(
        Object.entries(programDateChanges(waitlistedRow, "2026-02-12")).map(
          ([name, value]) => [name, phiEdit(value)],
        ),
      ),
      "Anger Management, Waitlisted 02/10/2026",
    );

    const [afterAtlasEnrolls] = resolveProgramming(
      [
        {
          ...ANGER_MANAGEMENT,
          status: "IN_PROGRESS",
          statusRawText: "ENROLLED",
          startDate: "2026-03-01",
        },
      ],
      input,
    ).rows;

    expect(afterAtlasEnrolls.fields.status).toMatchObject({
      value: "WAITLISTED",
      source: "PHI",
      atlasValue: "ENROLLED",
    });
    expect(afterAtlasEnrolls.fields.date).toMatchObject({
      value: "2026-02-12",
      source: "PHI",
      // Atlas's date for the status the row shows, Waitlisted.
      atlasValue: "2026-02-10",
    });
  });

  it("shows Atlas's status again when the PHI reverts it, and keeps their date", () => {
    // Reverting deletes the PHI's status, leaving their date.
    const [row] = resolveProgramming(
      [WELDING],
      atlasRowInput("900201", { date: phiEdit("2026-01-12") }),
    ).rows;

    expect(row.fields.status).toMatchObject({
      value: "ENROLLED",
      source: "ATLAS",
    });
    expect(row.fields.date).toMatchObject({
      value: "2026-01-12",
      source: "PHI",
    });
  });

  it("shows the PHI's Currently Assigned with Atlas's flag beside it", () => {
    const [row] = resolveProgramming(
      [WELDING],
      atlasRowInput("900201", { currentlyAssigned: phiEdit(false) }),
    ).rows;

    expect(row.fields.currentlyAssigned).toMatchObject({
      value: false,
      source: "PHI",
      atlasValue: true,
    });
  });

  it("keeps a program the PHI removed hidden, even after Atlas changes it", () => {
    const rows = resolveProgramming(
      [
        {
          ...WELDING,
          status: "DISCHARGED_SUCCESSFUL",
          completionDate: "2026-05-01",
        },
      ],
      {
        rows: {
          "900201": {
            source: "ATLAS",
            atlasLabel: "Welding, Enrolled 01/05/2026",
            removed: { by: "phi@us_id.gov", at: EDITED_AT },
          },
        },
      },
    ).rows;

    expect(rows).toEqual([]);
  });

  it("shows a program the PHI added, and a blank one before it has values", () => {
    const rows = resolveProgramming([WELDING], {
      rows: {
        phi_1793800000000_a1b2c3d4: {
          source: "PHI",
          fields: {
            program: phiEdit("Resume Writing"),
            status: phiEdit("COMPLETED"),
            date: phiEdit("2025-06-12"),
          },
        },
      },
    }).rows;
    const blank = blankProgramRow("phi_1793800060000_e5f6a7b8");

    expect(rows[1]).toMatchObject({
      id: "phi_1793800000000_a1b2c3d4",
      status: "ADDED_BY_PHI",
      label: null,
    });
    expect(rows[1].fields.program.value).toBe("Resume Writing");
    expect(blank).toMatchObject({
      id: "phi_1793800060000_e5f6a7b8",
      status: "ADDED_BY_PHI",
    });
    expect(Object.values(blank.fields).map((field) => field.value)).toEqual([
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it("adds a row with Atlas's values when Atlas adds an enrollment", () => {
    const rows = resolveProgramming(
      [WELDING, ANGER_MANAGEMENT],
      atlasRowInput("900201", { program: phiEdit("Welding I") }),
    ).rows;

    expect(rows.map((row) => row.id)).toEqual(["900202", "900201"]);
    expect(rows[0].fields.program.source).toBe("ATLAS");
  });

  it("keeps a program the PHI edited after it leaves Atlas, under its saved label", () => {
    const [row] = resolveProgramming(
      [],
      atlasRowInput("900201", { date: phiEdit("2026-01-12") }),
    ).rows;

    expect(row).toMatchObject({
      id: "900201",
      status: "NO_LONGER_IN_ATLAS",
      label: "Welding, Enrolled 01/05/2026",
    });
    expect(row.fields.date.value).toBe("2026-01-12");
  });

  it("orders rows newest date first, with undated rows last", () => {
    const rows = resolveProgramming(
      [
        program({ externalId: "1", startDate: "2024-05-01" }),
        program({ externalId: "2", startDate: undefined }),
        program({ externalId: "3", startDate: "2026-02-01" }),
      ],
      undefined,
    ).rows;

    expect(rows.map((row) => row.id)).toEqual(["3", "1", "2"]);
  });

  it("returns no undefined values, since submitting writes the output to Firestore", () => {
    const section = resolveProgramming(
      [
        ANGER_MANAGEMENT,
        program({ externalId: "3", statusRawText: undefined }),
      ],
      undefined,
    );

    expect(containsUndefined(section)).toBe(false);
  });
});

describe("programLabel", () => {
  it("names the course, Atlas's status, and the date for it", () => {
    expect(
      programLabel(
        program({
          name: "Anger Management",
          status: "DISCHARGED_SUCCESSFUL",
          completionDate: "2024-06-12",
        }),
      ),
    ).toBe("Anger Management, Completed 06/12/2024");
  });

  it("leaves out a status or date Atlas doesn't have", () => {
    expect(
      programLabel(
        program({ status: "INTERNAL_UNKNOWN", startDate: undefined }),
      ),
    ).toBe("Welding");
  });
});

describe("programDateChanges", () => {
  it("saves the status a row from Atlas shows along with its date", () => {
    const [row] = resolveProgramming([ANGER_MANAGEMENT], undefined).rows;

    expect(programDateChanges(row, "2026-02-12")).toEqual({
      date: "2026-02-12",
      status: "WAITLISTED",
    });
  });

  it("saves only the date once the status is the PHI's", () => {
    const [row] = resolveProgramming(
      [ANGER_MANAGEMENT],
      atlasRowInput("900202", { status: phiEdit("ENROLLED") }),
    ).rows;

    expect(programDateChanges(row, "2026-02-12")).toEqual({
      date: "2026-02-12",
    });
  });

  it("saves only the date on a row the PHI added", () => {
    expect(
      programDateChanges(blankProgramRow("phi_1793800000000_a1b2c3d4"), null),
    ).toEqual({ date: null });
  });
});

describe("programRevertFields", () => {
  it("reverts the status saved with the date along with the date", () => {
    const [row] = resolveProgramming(
      [ANGER_MANAGEMENT],
      atlasRowInput("900202", {
        date: phiEdit("2026-02-12"),
        status: phiEdit("WAITLISTED"),
      }),
    ).rows;

    expect(programRevertFields(row, "date")).toEqual(["date", "status"]);
  });

  it("keeps a status the PHI changed from Atlas's", () => {
    const [row] = resolveProgramming(
      [ANGER_MANAGEMENT],
      atlasRowInput("900202", {
        date: phiEdit("2026-02-12"),
        status: phiEdit("ENROLLED"),
      }),
    ).rows;

    expect(programRevertFields(row, "date")).toEqual(["date"]);
  });

  it("keeps a saved status once Atlas has moved the program on", () => {
    const [row] = resolveProgramming(
      [{ ...ANGER_MANAGEMENT, status: "IN_PROGRESS" }],
      atlasRowInput("900202", {
        date: phiEdit("2026-02-12"),
        status: phiEdit("WAITLISTED"),
      }),
    ).rows;

    expect(programRevertFields(row, "date")).toEqual(["date"]);
  });

  it("reverts only the field the PHI reverted otherwise", () => {
    const [row] = resolveProgramming(
      [ANGER_MANAGEMENT],
      atlasRowInput("900202", {
        program: phiEdit("Anger Management II"),
        status: phiEdit("WAITLISTED"),
      }),
    ).rows;

    expect(programRevertFields(row, "program")).toEqual(["program"]);
  });
});
