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

import { caseNoteMatchesQuery } from "../caseNoteSearch";

const NOTE = {
  type: "Supervision Notes",
  contactTypes: ["Positive", "Work History"],
  body: "Attended the scheduled office meeting.",
};

describe("caseNoteMatchesQuery", () => {
  it.each([
    ["the text", "office meeting"],
    ["the type", "supervision"],
    ["a contact mode", "work history"],
  ])("matches %s, ignoring case", (_, query) => {
    expect(caseNoteMatchesQuery(NOTE, query)).toBe(true);
  });

  it("matches every note for a blank query", () => {
    expect(caseNoteMatchesQuery(NOTE, "   ")).toBe(true);
  });

  it("doesn't match a note without the query", () => {
    expect(caseNoteMatchesQuery(NOTE, "escape")).toBe(false);
  });
});
