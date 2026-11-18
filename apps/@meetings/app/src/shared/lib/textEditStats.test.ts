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

import { getTextEditStats } from "./textEditStats";

describe("getTextEditStats", () => {
  it("returns zeros for identical text", () => {
    expect(getTextEditStats("same", "same")).toEqual({
      charsAdded: 0,
      charsRemoved: 0,
      isApproximate: false,
    });
  });

  it("counts pure additions", () => {
    expect(
      getTextEditStats("Met with client.", "Met with client today."),
    ).toEqual({ charsAdded: 6, charsRemoved: 0, isApproximate: false });
  });

  it("counts pure removals", () => {
    expect(
      getTextEditStats("Met with client today.", "Met with client."),
    ).toEqual({ charsAdded: 0, charsRemoved: 6, isApproximate: false });
  });

  it("counts a replacement as both added and removed", () => {
    expect(getTextEditStats("cat", "dog")).toEqual({
      charsAdded: 3,
      charsRemoved: 3,
      isApproximate: false,
    });
  });

  it("handles empty strings", () => {
    expect(getTextEditStats("", "abc")).toMatchObject({
      charsAdded: 3,
      charsRemoved: 0,
    });
    expect(getTextEditStats("abc", "")).toMatchObject({
      charsAdded: 0,
      charsRemoved: 3,
    });
  });
});
