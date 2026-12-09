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

import { captureException } from "@sentry/node";

import { StateCode } from "~@jii/configs";

import {
  caller,
  mockCtx,
  testPseudonymizedId,
} from "../../../../test/mockResidentProcedure";
import { testPrismaClient } from "../../../../test/prisma";

vi.mock("@sentry/node", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@sentry/node")>()),
  captureException: vi.fn(),
}));

const v2ProgramId = "program-ged";
const title = "GED prep";

// old AR data has no program IDs, so the frontend sends an empty string
const legacyInput = {
  pseudonymizedId: testPseudonymizedId,
  programId: "",
  title,
};

beforeEach(async () => {
  await testPrismaClient.programCategory.create({
    data: {
      id: "category-education",
      translations: [{ lang: "en", name: "Education" }],
    },
  });
  await testPrismaClient.program.create({
    data: {
      id: v2ProgramId,
      categoryId: "category-education",
      translations: [
        { lang: "en", title, description: "Study for the GED" },
        { lang: "es", title: "Preparación GED", description: "Estudia" },
      ],
    },
  });
});

function legacyRows() {
  return testPrismaClient.starredProgram.findMany({
    select: { pseudonymizedId: true, programId: true, title: true },
  });
}

function v2Rows() {
  return testPrismaClient.programStar.findMany({
    select: { pseudonymizedId: true, programId: true, starred: true },
  });
}

describe("setStarredProgram double-write", () => {
  describe("in US_AR", () => {
    beforeEach(() => {
      mockCtx.stateCode = "US_AR" as StateCode;
    });

    test("starring writes to both models, matching the v2 program by title", async () => {
      await expect(
        caller.setStarredProgram({ ...legacyInput, isStarred: true }),
      ).resolves.toEqual({ success: true });

      expect(await legacyRows()).toEqual([legacyInput]);
      expect(await v2Rows()).toEqual([
        {
          pseudonymizedId: testPseudonymizedId,
          programId: v2ProgramId,
          starred: true,
        },
      ]);
      expect(captureException).not.toHaveBeenCalled();
    });

    test("unstarring deletes the old row and marks the v2 star as unstarred", async () => {
      await caller.setStarredProgram({ ...legacyInput, isStarred: true });

      await caller.setStarredProgram({ ...legacyInput, isStarred: false });

      expect(await legacyRows()).toEqual([]);
      expect(await v2Rows()).toEqual([
        {
          pseudonymizedId: testPseudonymizedId,
          programId: v2ProgramId,
          starred: false,
        },
      ]);
    });

    test("starring twice leaves a single row in each model", async () => {
      await caller.setStarredProgram({ ...legacyInput, isStarred: true });
      await caller.setStarredProgram({ ...legacyInput, isStarred: true });

      expect(await legacyRows()).toHaveLength(1);
      expect(await v2Rows()).toEqual([
        {
          pseudonymizedId: testPseudonymizedId,
          programId: v2ProgramId,
          starred: true,
        },
      ]);
    });

    test("does not match on a non-first translation's title", async () => {
      await caller.setStarredProgram({
        ...legacyInput,
        title: "Preparación GED",
        isStarred: true,
      });

      expect(await v2Rows()).toEqual([]);
      expect(captureException).toHaveBeenCalledOnce();
    });

    test("still succeeds and reports to Sentry when no v2 program has the title", async () => {
      const input = {
        ...legacyInput,
        title: "Not in the v2 catalog",
        isStarred: true,
      };

      await expect(caller.setStarredProgram(input)).resolves.toEqual({
        success: true,
      });

      expect(await legacyRows()).toEqual([
        {
          pseudonymizedId: input.pseudonymizedId,
          programId: input.programId,
          title: input.title,
        },
      ]);
      expect(await v2Rows()).toEqual([]);
      expect(captureException).toHaveBeenCalledOnce();
    });

    test("still succeeds and reports to Sentry when the v2 write fails", async () => {
      const writeError = new Error("v2 write failed");
      const upsertSpy = vi
        .spyOn(testPrismaClient.programStar, "upsert")
        .mockRejectedValueOnce(writeError);

      await expect(
        caller.setStarredProgram({ ...legacyInput, isStarred: true }),
      ).resolves.toEqual({ success: true });

      expect(await legacyRows()).toEqual([legacyInput]);
      expect(captureException).toHaveBeenCalledWith(writeError);

      upsertSpy.mockRestore();
    });
  });

  test("other states write only to the old model", async () => {
    // mockCtx.stateCode defaults to a non-AR test state code
    await caller.setStarredProgram({ ...legacyInput, isStarred: true });

    expect(await legacyRows()).toEqual([legacyInput]);
    expect(await v2Rows()).toEqual([]);
    expect(captureException).not.toHaveBeenCalled();
  });
});
