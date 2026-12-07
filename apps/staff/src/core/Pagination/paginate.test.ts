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

import { paginate } from "./paginate";

describe("paginate", () => {
  const makeItems = (count: number) =>
    Array.from({ length: count }, (_, i) => `Item ${i + 1}`);

  test("fits exactly one page size of items on a single page", () => {
    const result = paginate(makeItems(3), 0, 3);
    expect(result.totalPages).toBe(1);
    expect(result.currentPage).toBe(0);
    expect(result.items).toEqual(["Item 1", "Item 2", "Item 3"]);
  });

  test("one item past the page size starts a second page", () => {
    const items = makeItems(4);
    const page0 = paginate(items, 0, 3);
    expect(page0.totalPages).toBe(2);
    expect(page0.items).toEqual(["Item 1", "Item 2", "Item 3"]);

    const page1 = paginate(items, 1, 3);
    expect(page1.items).toEqual(["Item 4"]);
  });

  test("clamps a too-large requested page down to the last valid page", () => {
    const result = paginate(makeItems(4), 10, 3);
    expect(result.currentPage).toBe(1);
    expect(result.items).toEqual(["Item 4"]);
  });

  test("clamps a negative requested page up to 0", () => {
    const result = paginate(makeItems(4), -3, 3);
    expect(result.currentPage).toBe(0);
  });

  test("returns totalPages 1 with no items for an empty list", () => {
    const result = paginate([], 0, 3);
    expect(result.totalPages).toBe(1);
    expect(result.currentPage).toBe(0);
    expect(result.items).toEqual([]);
  });

  test("returns a middle page", () => {
    const result = paginate(makeItems(5), 1, 2);
    expect(result.totalPages).toBe(3);
    expect(result.items).toEqual(["Item 3", "Item 4"]);
  });

  test.each([0, -1, 2.5])("throws for a pageSize of %s", (pageSize) => {
    expect(() => paginate(makeItems(3), 0, pageSize)).toThrow(RangeError);
  });
});
