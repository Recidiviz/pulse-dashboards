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

import { noteOverLimit, overLimitHint } from "./noteOverLimit";

describe("noteOverLimit", () => {
  test("is 0 for an empty note", () => {
    expect(noteOverLimit("", 1900)).toBe(0);
  });

  test("is 0 for a note exactly at the limit", () => {
    expect(noteOverLimit("a".repeat(1900), 1900)).toBe(0);
  });

  test("counts the characters past the limit", () => {
    expect(noteOverLimit("a".repeat(1901), 1900)).toBe(1);
    expect(noteOverLimit("a".repeat(2140), 1900)).toBe(240);
  });
});

describe("overLimitHint", () => {
  test("is null when the note fits", () => {
    expect(overLimitHint("a".repeat(1900), 1900, "ACIS")).toBeNull();
  });

  test("says how far over the limit the note is", () => {
    expect(overLimitHint("a".repeat(1901), 1900, "ACIS")).toBe(
      "Note is 1 character over ACIS's 1,900 limit.",
    );
    expect(overLimitHint("a".repeat(2140), 1900, "ACIS")).toBe(
      "Note is 240 characters over ACIS's 1,900 limit.",
    );
  });
});
