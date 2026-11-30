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

import { usIdCaseNoteSource } from "../caseNoteSource";

describe("usIdCaseNoteSource", () => {
  it("names a note by its type and contact types", () => {
    expect(
      usIdCaseNoteSource({
        type: "Supervision Notes",
        contactTypes: ["Face to Face", "Phone"],
      }),
    ).toBe("Supervision Notes - Face to Face, Phone");
  });

  it("names a note with no contact type by its type alone", () => {
    expect(
      usIdCaseNoteSource({ type: "Parole Board Note", contactTypes: [] }),
    ).toBe("Parole Board Note");
  });
});
