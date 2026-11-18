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

import { calculateElementsPerPage } from "../PaginatedPrintablePages";

describe("calculateElementsPerPage", () => {
  it("returns no pages when there are no blocks", () => {
    expect(calculateElementsPerPage([], 738)).toEqual([]);
  });

  it("keeps blocks on one page while they fit", () => {
    expect(calculateElementsPerPage([200, 238, 300], 738)).toEqual([[0, 1, 2]]);
  });

  it("moves a whole block to the next page when it does not fit", () => {
    expect(calculateElementsPerPage([300, 300, 300, 100], 738)).toEqual([
      [0, 1],
      [2, 3],
    ]);
  });

  it("gives a block taller than the page a page to itself", () => {
    expect(calculateElementsPerPage([300, 900, 100], 738)).toEqual([
      [0],
      [1],
      [2],
    ]);
  });

  it("moves a block to the next page with the block it keeps with", () => {
    expect(
      calculateElementsPerPage([300, 300, 300, 100], 738, [
        false,
        true,
        false,
        false,
      ]),
    ).toEqual([[0], [1, 2, 3]]);
  });

  it("keeps a run of blocks together when each keeps with the next", () => {
    expect(
      calculateElementsPerPage([500, 100, 100, 100, 100], 738, [
        false,
        true,
        true,
        false,
        false,
      ]),
    ).toEqual([[0], [1, 2, 3, 4]]);
  });

  it("holds the last row of a long list with the block after it", () => {
    // A heading, four 200px rows, and a footer that must follow the last row.
    expect(
      calculateElementsPerPage([50, 200, 200, 200, 200, 100], 738, [
        true,
        false,
        false,
        false,
        true,
        false,
      ]),
    ).toEqual([
      [0, 1, 2, 3],
      [4, 5],
    ]);
  });

  it("breaks a run taller than the page wherever a page fills", () => {
    expect(
      calculateElementsPerPage([400, 400, 400], 738, [true, true, false]),
    ).toEqual([[0], [1], [2]]);
  });
});
