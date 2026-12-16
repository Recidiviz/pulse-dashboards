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

import { canMarkReviewed } from "./canMarkReviewed";

describe("canMarkReviewed", () => {
  it("is false when nothing was edited", () => {
    const meeting = { caseNoteEditedAt: null, actionItemsEditedAt: null };

    expect(canMarkReviewed(meeting, "caseNote")).toBe(false);
    expect(canMarkReviewed(meeting, "actionItems")).toBe(false);
  });

  it("is false when only the other section was edited", () => {
    const meeting = {
      caseNoteEditedAt: null,
      actionItemsEditedAt: new Date(2026, 10, 12),
    };

    expect(canMarkReviewed(meeting, "caseNote")).toBe(false);
  });

  it("is true once the section was edited", () => {
    const meeting = {
      caseNoteEditedAt: new Date(2026, 10, 12),
      actionItemsEditedAt: null,
    };

    expect(canMarkReviewed(meeting, "caseNote")).toBe(true);
  });
});
