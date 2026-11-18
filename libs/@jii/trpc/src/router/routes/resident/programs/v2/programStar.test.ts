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

import { TRPCError } from "@trpc/server";

import {
  caller,
  mockCtx,
  testPseudonymizedId,
} from "../../../../../test/mockResidentProcedure";
import { testPrismaClient } from "../../../../../test/prisma";

const programId = "program-ged";

beforeEach(async () => {
  await testPrismaClient.programCategory.create({
    data: {
      id: "category-education",
      translations: [{ lang: "en", name: "Education" }],
    },
  });
  await testPrismaClient.program.create({
    data: {
      id: programId,
      categoryId: "category-education",
      translations: [
        { lang: "en", title: "GED prep", description: "Study for the GED" },
      ],
    },
  });
});

function starRows() {
  return testPrismaClient.programStar.findMany({
    select: { pseudonymizedId: true, programId: true, starred: true },
  });
}

describe("programStar", () => {
  test("throws FORBIDDEN when starring for another resident without the global_write permission", async () => {
    const error: TRPCError = await caller
      .programStar({
        pseudonymizedId: "someone-else",
        programId,
        isStarred: true,
      })
      .catch((e) => e);

    expect(error).toBeInstanceOf(TRPCError);
    expect(error.code).toBe("FORBIDDEN");
    expect(await starRows()).toEqual([]);
  });

  test("allows a user with the global_write permission to star for another resident", async () => {
    mockCtx.permissions = ["global_write"];

    await caller.programStar({
      pseudonymizedId: "someone-else",
      programId,
      isStarred: true,
    });

    expect(await starRows()).toEqual([
      { pseudonymizedId: "someone-else", programId, starred: true },
    ]);
  });

  test("stars a program and returns the saved star", async () => {
    const result = await caller.programStar({
      pseudonymizedId: testPseudonymizedId,
      programId,
      isStarred: true,
    });

    expect(result).toEqual({
      pseudonymizedId: testPseudonymizedId,
      programId,
      starred: true,
    });
    expect(await starRows()).toEqual([result]);
  });

  test("starring an already-starred program succeeds without adding a row", async () => {
    // the frontend can be out of sync with the backend, e.g. a stale tab
    const input = {
      pseudonymizedId: testPseudonymizedId,
      programId,
      isStarred: true,
    };
    await caller.programStar(input);

    await expect(caller.programStar(input)).resolves.toEqual({
      pseudonymizedId: testPseudonymizedId,
      programId,
      starred: true,
    });
    expect(await starRows()).toEqual([
      { pseudonymizedId: testPseudonymizedId, programId, starred: true },
    ]);
  });

  test("unstars a starred program", async () => {
    await caller.programStar({
      pseudonymizedId: testPseudonymizedId,
      programId,
      isStarred: true,
    });

    await caller.programStar({
      pseudonymizedId: testPseudonymizedId,
      programId,
      isStarred: false,
    });

    expect(await starRows()).toEqual([
      { pseudonymizedId: testPseudonymizedId, programId, starred: false },
    ]);
  });

  test("unstarring a program that was never starred succeeds", async () => {
    await expect(
      caller.programStar({
        pseudonymizedId: testPseudonymizedId,
        programId,
        isStarred: false,
      }),
    ).resolves.toEqual({
      pseudonymizedId: testPseudonymizedId,
      programId,
      starred: false,
    });
  });

  test("keeps each resident's stars separate", async () => {
    mockCtx.permissions = ["global_write"];
    await caller.programStar({
      pseudonymizedId: "someone-else",
      programId,
      isStarred: true,
    });

    await caller.programStar({
      pseudonymizedId: testPseudonymizedId,
      programId,
      isStarred: false,
    });

    expect(await starRows()).toIncludeSameMembers([
      { pseudonymizedId: "someone-else", programId, starred: true },
      { pseudonymizedId: testPseudonymizedId, programId, starred: false },
    ]);
  });
});
