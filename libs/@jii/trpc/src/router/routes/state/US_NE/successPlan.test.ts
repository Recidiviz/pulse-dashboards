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

import {
  caller,
  mockCtx,
  testPseudonymizedId,
} from "../../../../test/mockStateProcedure";
import { testPrismaClient } from "../../../../test/prisma";

beforeEach(() => {
  mockCtx.stateCode = "US_NE";
});

describe("getSuccessPlanCheckedItems", () => {
  it("returns an empty object if there are no checks", async () => {
    await expect(
      caller.usNe.getSuccessPlanCheckedItems({
        pseudonymizedId: testPseudonymizedId,
      }),
    ).resolves.toBeEmptyObject();
  });

  it("returns checks grouped by focus area", async () => {
    await testPrismaClient.usNeSuccessPlanChecklistItemState.createMany({
      data: [
        {
          pseudonymizedId: testPseudonymizedId,
          focusArea: "TEST_AREA",
          item: "Test 1",
          checked: true,
        },
        {
          pseudonymizedId: testPseudonymizedId,
          focusArea: "TEST_AREA",
          item: "Test 2",
          checked: true,
        },
        {
          pseudonymizedId: testPseudonymizedId,
          focusArea: "OTHER_AREA",
          item: "Other 1",
          checked: true,
        },
      ],
    });

    await expect(
      caller.usNe.getSuccessPlanCheckedItems({
        pseudonymizedId: testPseudonymizedId,
      }),
    ).resolves.toMatchObject({
      TEST_AREA: ["Test 1", "Test 2"],
      OTHER_AREA: ["Other 1"],
    });
  });

  it("ignores unchecked items and items from other people", async () => {
    await testPrismaClient.usNeSuccessPlanChecklistItemState.createMany({
      data: [
        {
          pseudonymizedId: testPseudonymizedId,
          focusArea: "TEST_AREA",
          item: "Test 1",
          checked: false,
        },
        {
          pseudonymizedId: testPseudonymizedId,
          focusArea: "OTHER_AREA",
          item: "Other 1",
          checked: false,
        },
        {
          pseudonymizedId: "some-other-id",
          focusArea: "TEST_AREA",
          item: "Test 1",
          checked: true,
        },
        {
          pseudonymizedId: "some-other-id",
          focusArea: "TEST_AREA",
          item: "Test 2",
          checked: true,
        },
      ],
    });

    await expect(
      caller.usNe.getSuccessPlanCheckedItems({
        pseudonymizedId: testPseudonymizedId,
      }),
    ).resolves.toBeEmptyObject();
  });
});

describe("updateSuccessPlanChecklistItems", () => {
  const testItem = {
    pseudonymizedId: testPseudonymizedId,
    focusArea: "TEST_AREA",
    item: "Test 1",
  };

  it("inserts if item doesn't exist", async () => {
    await caller.usNe.updateSuccessPlanChecklistItems({
      ...testItem,
      checked: true,
    });

    const result =
      await testPrismaClient.usNeSuccessPlanChecklistItemState.findMany({
        where: {
          pseudonymizedId: testPseudonymizedId,
        },
      });

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      ...testItem,
      checked: true,
    });
  });

  it("updates item with newest value", async () => {
    await caller.usNe.updateSuccessPlanChecklistItems({
      ...testItem,
      checked: true,
    });

    await caller.usNe.updateSuccessPlanChecklistItems({
      ...testItem,
      checked: false,
    });

    const result =
      await testPrismaClient.usNeSuccessPlanChecklistItemState.findMany({
        where: {
          pseudonymizedId: testPseudonymizedId,
        },
      });

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      ...testItem,
      checked: false,
    });
  });

  it("treats items as unique on focus area + item name", async () => {
    await caller.usNe.updateSuccessPlanChecklistItems({
      ...testItem,
      checked: true,
    });

    await caller.usNe.updateSuccessPlanChecklistItems({
      ...testItem,
      focusArea: "OTHER_AREA",
      checked: true,
    });

    await caller.usNe.updateSuccessPlanChecklistItems({
      ...testItem,
      item: "Test 2",
      checked: true,
    });

    const result =
      await testPrismaClient.usNeSuccessPlanChecklistItemState.findMany({
        where: {
          pseudonymizedId: testPseudonymizedId,
        },
      });

    expect(result).toHaveLength(3);
  });
});
