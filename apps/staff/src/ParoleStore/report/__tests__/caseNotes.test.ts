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
  CaseNotesInput,
  ParoleCaseNote,
  ParoleReportCaseNoteTag,
} from "~datatypes";

import {
  caseNoteCopy,
  caseNoteLabel,
  caseNoteLeftAtlas,
  caseNoteReportRow,
  IdentifiedCaseNote,
  identifiedCaseNotes,
  resolveCaseNotes,
} from "../caseNotes";

const EDITED_AT = new Date("2026-11-02T15:00:00Z");
const TODAY = new Date(2026, 10, 24);

const phiEdit = <T>(value: T | null) => ({
  value,
  updatedBy: "phi@us_id.gov",
  updatedAt: EDITED_AT,
});

const note = (fields: Partial<ParoleCaseNote>): IdentifiedCaseNote => ({
  id: "0",
  externalId: "910001",
  type: "Supervision Notes",
  contactTypes: ["Positive"],
  contactTypeCodes: ["POS"],
  date: "2026-03-14",
  body: "Attended the scheduled office meeting.",
  ...fields,
});

const MEETING = note({});
const MISSED_SHIFT = note({
  id: "1",
  externalId: "910002",
  type: "Facility Notes",
  contactTypes: ["Work History"],
  contactTypeCodes: ["WRKHST"],
  date: "2026-04-02",
  body: "Missed a scheduled work-release shift.",
});

/** Returns the input after the PHI tagged each note, as the writers save it. */
function tagged(
  ...tags: Array<[IdentifiedCaseNote, ParoleReportCaseNoteTag]>
): CaseNotesInput {
  return {
    rows: Object.fromEntries(
      tags.map(([taggedNote, tag]) => {
        const { id, ...row } = caseNoteReportRow(taggedNote);
        return [id, { ...row, fields: { tag: phiEdit(tag) } }];
      }),
    ),
  } as CaseNotesInput;
}

/** Whether any value anywhere in value is undefined. */
function containsUndefined(value: unknown): boolean {
  if (value === undefined) return true;
  if (value === null || typeof value !== "object" || value instanceof Date) {
    return false;
  }
  return Object.values(value).some(containsUndefined);
}

describe("resolveCaseNotes", () => {
  it("holds nothing until the PHI tags a note", () => {
    expect(resolveCaseNotes([MEETING, MISSED_SHIFT], undefined).rows).toEqual(
      [],
    );
  });

  it("holds each tagged note with its tag and Atlas's note", () => {
    const [row] = resolveCaseNotes(
      [MEETING, MISSED_SHIFT],
      tagged([MEETING, "FACILITY"]),
    ).rows;

    expect(row).toMatchObject({
      id: "910001",
      status: "IN_ATLAS",
      label: "03/14/2026, Supervision Notes",
    });
    expect(row.fields.tag).toMatchObject({ value: "FACILITY", source: "PHI" });
    expect(row.fields.body.value).toBe(
      "Attended the scheduled office meeting.",
    );
    expect(row.fields.contactTypeCodes.value).toEqual(["POS"]);
  });

  it("shows a switched tag", () => {
    const [row] = resolveCaseNotes(
      [MEETING],
      tagged([MEETING, "DISCIPLINARY"]),
    ).rows;

    expect(row.fields.tag.value).toBe("DISCIPLINARY");
  });

  it("orders tagged notes newest first", () => {
    const rows = resolveCaseNotes(
      [MEETING, MISSED_SHIFT],
      tagged([MEETING, "FACILITY"], [MISSED_SHIFT, "DISCIPLINARY"]),
    ).rows;

    expect(rows.map((row) => row.id)).toEqual(["910002", "910001"]);
  });

  it("keeps each tag on its note when new notes arrive and shift the list", () => {
    const input = tagged([MEETING, "FACILITY"]);
    const newNote = note({ id: "0", externalId: "910003", date: "2026-05-01" });

    const rows = resolveCaseNotes(
      [newNote, { ...MEETING, id: "1" }, { ...MISSED_SHIFT, id: "2" }],
      input,
    ).rows;

    expect(rows.map((row) => [row.id, row.fields.tag.value])).toEqual([
      ["910001", "FACILITY"],
    ]);
  });

  it("shows Atlas's current text for a tagged note Atlas edited", () => {
    const input = tagged([MEETING, "FACILITY"]);

    const [row] = resolveCaseNotes(
      [{ ...MEETING, body: "Attended the meeting and turned in pay stubs." }],
      input,
    ).rows;

    expect(row.fields.body.value).toBe(
      "Attended the meeting and turned in pay stubs.",
    );
  });

  it("shows a tagged note that left the profile from its copy", () => {
    const input = tagged([MEETING, "FACILITY"]);

    const [row] = resolveCaseNotes([], input).rows;

    expect(row).toMatchObject({
      id: "910001",
      status: "NO_LONGER_IN_ATLAS",
      label: "03/14/2026, Supervision Notes",
    });
    expect(row.fields.body.value).toBe(
      "Attended the scheduled office meeting.",
    );
    expect(row.fields.date.value).toBe("2026-03-14");
  });

  it("returns no undefined values, since submitting writes the output to Firestore", () => {
    const section = resolveCaseNotes(
      [MEETING],
      tagged([MEETING, "FACILITY"], [MISSED_SHIFT, "DISCIPLINARY"]),
    );

    expect(containsUndefined(section)).toBe(false);
  });
});

describe("caseNoteLeftAtlas", () => {
  const leftNote = (date: string) =>
    resolveCaseNotes([], tagged([note({ date }), "FACILITY"])).rows[0];

  it("says a note older than three years aged out", () => {
    expect(caseNoteLeftAtlas(leftNote("2023-06-10"), TODAY)).toBe("AGED_OUT");
  });

  it("says a newer note that left was struck out", () => {
    expect(caseNoteLeftAtlas(leftNote("2025-06-10"), TODAY)).toBe("STRUCK_OUT");
  });

  it("counts a note just inside the three years as aged out, since the export and the page count them a little differently", () => {
    expect(caseNoteLeftAtlas(leftNote("2023-11-27"), TODAY)).toBe("AGED_OUT");
  });

  it("says nothing about a note still in the profile", () => {
    const [row] = resolveCaseNotes(
      [MEETING],
      tagged([MEETING, "FACILITY"]),
    ).rows;

    expect(caseNoteLeftAtlas(row, TODAY)).toBeUndefined();
  });
});

describe("identifiedCaseNotes", () => {
  it("leaves out a note without an Atlas note ID, which can't be tagged", () => {
    expect(
      identifiedCaseNotes([
        MEETING,
        { ...MISSED_SHIFT, externalId: undefined },
      ]),
    ).toEqual([MEETING]);
  });
});

describe("caseNoteReportRow", () => {
  it("identifies a note's row by its Atlas ID, with its label and copy", () => {
    expect(caseNoteReportRow(MISSED_SHIFT)).toEqual({
      id: "910002",
      source: "ATLAS",
      atlasLabel: "04/02/2026, Facility Notes",
      atlasCopy: {
        date: "2026-04-02",
        type: "Facility Notes",
        contactTypes: ["Work History"],
        contactTypeCodes: ["WRKHST"],
        body: "Missed a scheduled work-release shift.",
      },
    });
  });

  it("copies only the note's own content", () => {
    expect(Object.keys(caseNoteCopy(MEETING)).sort()).toEqual([
      "body",
      "contactTypeCodes",
      "contactTypes",
      "date",
      "type",
    ]);
  });

  it("labels a note by its date and type", () => {
    expect(
      caseNoteLabel({ date: "2026-03-14", type: "Supervision Notes" }),
    ).toBe("03/14/2026, Supervision Notes");
  });
});
