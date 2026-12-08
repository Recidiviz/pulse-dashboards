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

import { toItemState } from "./useSuccessPlanChecklist";

const mockSavedItems = [
  {
    focusArea: "WELLNESS",
    item: "Create a weekly exercise routine",
    checked: true,
  },
  {
    focusArea: "WELLNESS",
    item: "Attend counseling sessions",
    checked: false,
  },
  {
    focusArea: "FAMILY",
    item: "Explore parenting classes",
    checked: true,
  },
];

const mockResult = {
  WELLNESS: {
    "Create a weekly exercise routine": { checked: true },
    "Attend counseling sessions": { checked: false },
  },
  FAMILY: {
    "Explore parenting classes": { checked: true },
  },
};

describe("toItemState", () => {
  test("when there are no changes, groups saved items by focus area", () => {
    expect(toItemState(mockSavedItems, [])).toEqual(mockResult);
  });

  test("changes to existing items take precedence over saved values", () => {
    expect(
      toItemState(mockSavedItems, [
        {
          focusArea: "FAMILY",
          item: "Explore parenting classes",
          checked: false,
        },
      ]),
    ).toEqual({
      ...mockResult,
      FAMILY: {
        "Explore parenting classes": { checked: false },
      },
    });
  });

  test("with multiple changes for the same item, the last saved value takes precedence", () => {
    expect(
      toItemState(mockSavedItems, [
        {
          focusArea: "FAMILY",
          item: "Explore parenting classes",
          checked: false,
        },
        {
          focusArea: "FAMILY",
          item: "Explore parenting classes",
          checked: true,
        },
      ]),
    ).toEqual({
      ...mockResult,
      FAMILY: {
        "Explore parenting classes": { checked: true },
      },
    });
  });

  it("adds changes to an existing focus area", () => {
    expect(
      toItemState(mockSavedItems, [
        {
          focusArea: "FAMILY",
          item: "Call my spouse weekly",
          checked: false,
        },
      ]),
    ).toEqual({
      ...mockResult,
      FAMILY: {
        "Explore parenting classes": { checked: true },
        "Call my spouse weekly": { checked: false },
      },
    });
  });

  it("adds changes to a new focus area", () => {
    expect(
      toItemState(mockSavedItems, [
        {
          focusArea: "JOBS",
          item: "Create a resume",
          checked: true,
        },
      ]),
    ).toEqual({
      ...mockResult,
      JOBS: {
        "Create a resume": { checked: true },
      },
    });
  });

  it("treats different focus areas separately even with the same item text", () => {
    expect(
      toItemState(mockSavedItems, [
        {
          focusArea: "FAMILY",
          item: "Attend counseling sessions",
          checked: true,
        },
      ]),
    ).toEqual({
      ...mockResult, // no changes to the WELLNESS area
      FAMILY: {
        "Explore parenting classes": { checked: true },
        "Attend counseling sessions": { checked: true },
      },
    });
  });

  it("handles multiple changes to a new item in a new focus area", () => {
    expect(
      toItemState(mockSavedItems, [
        {
          focusArea: "HOUSING",
          item: "Look into transitional housing",
          checked: true,
        },
        {
          focusArea: "FAMILY",
          item: "Explore parenting classes",
          checked: false,
        },
        {
          focusArea: "HOUSING",
          item: "Write down my housing goals",
          checked: true,
        },
        {
          focusArea: "HOUSING",
          item: "Look into transitional housing",
          checked: false,
        },
        {
          focusArea: "HOUSING",
          item: "Look into transitional housing",
          checked: true,
        },
        // Only these last two changes should be reflected in the result
        {
          focusArea: "HOUSING",
          item: "Write down my housing goals",
          checked: true,
        },
        {
          focusArea: "HOUSING",
          item: "Look into transitional housing",
          checked: false,
        },
      ]),
    ).toEqual({
      ...mockResult, // no changes to the WELLNESS area
      FAMILY: {
        "Explore parenting classes": { checked: false },
      },
      HOUSING: {
        "Write down my housing goals": { checked: true },
        "Look into transitional housing": { checked: false },
      },
    });
  });
});
