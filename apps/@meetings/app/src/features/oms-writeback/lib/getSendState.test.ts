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

import { getSendState } from "./getSendState";

const base = {
  note: "Met at the office.",
  noteCharacterLimit: 1900,
  omsName: "ACIS",
  missingFields: [],
};

describe("getSendState", () => {
  test("blocks an empty note", () => {
    expect(getSendState({ ...base, note: " " })).toEqual({
      hint: "Add the note before you send it.",
      canSend: false,
    });
  });

  test("blocks a note over the limit before asking for fields", () => {
    expect(
      getSendState({
        ...base,
        note: "a".repeat(1901),
        missingFields: ["note type"],
      }),
    ).toEqual({
      hint: "Note is 1 character over ACIS's 1,900 limit.",
      canSend: false,
    });
  });

  test("lists the missing fields", () => {
    expect(
      getSendState({ ...base, missingFields: ["a contact code", "note type"] }),
    ).toEqual({
      hint: "Still needed: a contact code, note type.",
      canSend: false,
    });
  });

  test("is ready once everything is filled in", () => {
    expect(getSendState(base)).toEqual({
      hint: "Ready to send. This adds a contact note to ACIS.",
      canSend: true,
    });
  });
});
