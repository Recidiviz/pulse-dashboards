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

import { getReviewState } from "./getReviewState";

const base = {
  mode: "review" as const,
  note: "Met at the office.",
  noteCharacterLimit: 1900,
  omsName: "ACIS",
  isEdited: true,
  isChecked: true,
};

describe("getReviewState", () => {
  test("blocks an empty note", () => {
    expect(getReviewState({ ...base, note: "  \n" })).toEqual({
      hint: "Add the note before you continue.",
      canContinue: false,
    });
  });

  test("blocks a note over the limit and says by how much", () => {
    expect(getReviewState({ ...base, note: "a".repeat(2140) })).toEqual({
      hint: "Note is 240 characters over ACIS's 1,900 limit.",
      canContinue: false,
    });
    expect(getReviewState({ ...base, note: "a".repeat(1901) }).hint).toBe(
      "Note is 1 character over ACIS's 1,900 limit.",
    );
  });

  test("asks for an edit before anything else in review mode", () => {
    expect(
      getReviewState({ ...base, isEdited: false, isChecked: false }),
    ).toEqual({
      hint: "Make at least one edit to the note first.",
      canContinue: false,
    });
  });

  test("asks to check the box once the note is edited", () => {
    expect(getReviewState({ ...base, isChecked: false })).toEqual({
      hint: "Check the box to confirm the note is accurate.",
      canContinue: false,
    });
  });

  test("is ready once the note is edited and the box is checked", () => {
    expect(getReviewState(base)).toEqual({
      hint: "Next: ACIS contact details.",
      canContinue: true,
    });
  });

  test("needs no edit or checkbox in edit mode", () => {
    expect(
      getReviewState({
        ...base,
        mode: "edit",
        isEdited: false,
        isChecked: false,
      }),
    ).toEqual({ hint: null, canContinue: true });
  });

  test("still enforces the limit in edit mode", () => {
    expect(
      getReviewState({ ...base, mode: "edit", note: "a".repeat(1901) })
        .canContinue,
    ).toBe(false);
  });
});
