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

import { describe, expect, it } from "vitest";

import { MessageSenderType } from "~@idaho-th/prisma/client";
import {
  buildResetStatement,
  MIGRATIONS_TABLE,
  planReset,
  resetDb,
} from "~@idaho-th/prisma/testing/resetDb";
import {
  createHousingApplication,
  createProviderApplicationThread,
  createThreadMessage,
  seedApplicationWithProviders,
  TEST_PROVIDER_PSEUDONYMIZED_ID,
} from "~@idaho-th/trpc/test/factories";
import { testPrismaClient } from "~@idaho-th/trpc/test/setup";

/** Row count of every table in the public schema, whether Prisma models it or not. */
async function rowCounts(): Promise<Record<string, number>> {
  const tables = await testPrismaClient.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'`;
  return Object.fromEntries(
    await Promise.all(
      tables.map(async ({ tablename }) => {
        const [{ count }] = await testPrismaClient.$queryRawUnsafe<
          { count: bigint }[]
        >(`SELECT count(*) AS count FROM "${tablename}"`);
        return [tablename, Number(count)] as const;
      }),
    ),
  );
}

/**
 * Rows at every depth of the foreign-key graph: a message on a thread on a
 * provider application, which points at both an application and a provider
 * location, plus an application that references another (the self-relation).
 */
async function seedDeepRows() {
  const {
    application,
    providers: [{ providerApplication }],
  } = await seedApplicationWithProviders(testPrismaClient, {
    providers: [{}],
  });
  const thread = await createProviderApplicationThread(testPrismaClient, {
    providerApplicationId: providerApplication.id,
  });
  await createThreadMessage(testPrismaClient, {
    threadId: thread.id,
    senderType: MessageSenderType.PROVIDER,
    senderPseudonymizedId: TEST_PROVIDER_PSEUDONYMIZED_ID,
  });
  await createHousingApplication(testPrismaClient, {
    duplicatedFromId: application.id,
  });
}

describe("resetDb", () => {
  it("empties every table, children and parents alike", async () => {
    await seedDeepRows();
    const before = await rowCounts();
    expect(before["ThreadMessage"]).toBe(1);
    expect(before["HousingApplication"]).toBe(2);

    await resetDb(testPrismaClient);

    const { [MIGRATIONS_TABLE]: migrations, ...appTables } = await rowCounts();
    expect(Object.keys(appTables).length).toBeGreaterThan(0);
    expect(appTables).toEqual(
      Object.fromEntries(Object.keys(appTables).map((table) => [table, 0])),
    );
    // Prisma's record of applied migrations is not test data.
    expect(migrations).toBeGreaterThan(0);
  });

  it("gives up on a locked table after its lock timeout and keeps every row", async () => {
    await seedDeepRows();
    // resetDb's own statement, with a timeout short enough to wait out here.
    const resetStatement = buildResetStatement(
      await planReset(testPrismaClient),
      "200ms",
    );

    // HousingProvider is a parent, so the reset reaches it only after
    // deleting from its children. Holding the lock from another connection
    // makes the reset fail part-way through.
    await testPrismaClient.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `LOCK TABLE "HousingProvider" IN ACCESS EXCLUSIVE MODE`,
      );
      await expect(
        testPrismaClient.$executeRawUnsafe(resetStatement),
      ).rejects.toThrow(/lock timeout/);
    });

    // The rows deleted before the failure come back with the rollback.
    const after = await rowCounts();
    expect(after["ThreadMessage"]).toBe(1);
    expect(after["HousingProvider"]).toBe(1);
  });

  it("refuses a database holding a table that no Prisma model describes", async () => {
    await testPrismaClient.$executeRawUnsafe(
      `CREATE TABLE "UnmodelledTable" (id int)`,
    );
    try {
      await expect(planReset(testPrismaClient)).rejects.toThrow(
        /UnmodelledTable/,
      );
    } finally {
      await testPrismaClient.$executeRawUnsafe(`DROP TABLE "UnmodelledTable"`);
    }
  });
});
