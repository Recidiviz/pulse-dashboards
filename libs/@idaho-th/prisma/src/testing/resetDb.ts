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

import { Prisma, PrismaClient } from "~@idaho-th/prisma/client";

const PRISMA_TABLES: readonly string[] = Object.values(Prisma.ModelName);

// Prisma's record of applied migrations. Emptying it would make the next
// `prisma migrate deploy` replay every migration against existing tables.
export const MIGRATIONS_TABLE = "_prisma_migrations";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

// test-db in libs/@idaho-th/prisma/compose.yml and the test_idaho_th service in
// .github/workflows/build.yml. The dev (idaho_th) and deployed (us_id) names
// are deliberately absent: the reset deletes every row.
const TEST_DATABASE_NAMES = new Set(["idaho_th_test", "idaho-th"]);

function assertTestDatabaseName(databaseName: string): void {
  if (!TEST_DATABASE_NAMES.has(databaseName)) {
    throw new Error(
      `The test database reset refuses ${databaseName}: it is not a test database (expected one of ${[...TEST_DATABASE_NAMES].join(", ")}).`,
    );
  }
}

// A local host alone proves nothing: the dev database and tunnels to deployed
// ones are local too, and deployed Cloud SQL URLs use `localhost` with the
// socket in a `host` parameter.
export function assertTestDatabaseUrl(url: string | undefined): void {
  if (!process.env["VITEST"]) {
    throw new Error("The test database reset only runs under Vitest.");
  }
  if (!url) {
    throw new Error(
      "The test database reset needs DATABASE_URL pointing at a local test database.",
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    // The parse error repeats the whole URL, password included, into the
    // test output.
    throw new Error("The test database reset found an invalid DATABASE_URL.");
  }
  if (parsed.searchParams.has("host")) {
    throw new Error(
      "The test database reset refuses a socket connection (DATABASE_URL has a `host` parameter).",
    );
  }
  if (!LOCAL_HOSTS.has(parsed.hostname)) {
    throw new Error(
      `The test database reset only runs against a local database, not ${parsed.hostname}.`,
    );
  }
  assertTestDatabaseName(
    decodeURIComponent(parsed.pathname.replace(/^\//, "")),
  );
}

// Children before parents, so a plain DELETE never trips a foreign key. A
// table with no Prisma model is refused because the reset would leave its
// rows behind.
export async function planReset(prismaClient: PrismaClient): Promise<string[]> {
  assertTestDatabaseUrl(process.env["DATABASE_URL"]);
  // The client may not be connected where DATABASE_URL points, and it is the
  // client that runs the deletes.
  const [{ database }] = await prismaClient.$queryRaw<{ database: string }[]>`
    SELECT current_database() AS database`;
  assertTestDatabaseName(database);

  const tables = await prismaClient.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'`;
  const unmodelled = tables
    .map(({ tablename }) => tablename)
    .filter((t) => t !== MIGRATIONS_TABLE && !PRISMA_TABLES.includes(t));
  if (unmodelled.length > 0) {
    throw new Error(
      `The test database reset only knows Prisma's tables; add a model for, or drop: ${unmodelled.join(", ")}`,
    );
  }

  // Self-references (HousingApplication.duplicatedFrom) are left out: a
  // DELETE that removes every row of a table leaves no referencing row
  // behind, which satisfies any ON DELETE action.
  const edges = await prismaClient.$queryRaw<
    { child: string; parent: string }[]
  >`
    SELECT child.relname AS child, parent.relname AS parent
    FROM pg_constraint c
    JOIN pg_class child ON child.oid = c.conrelid
    JOIN pg_class parent ON parent.oid = c.confrelid
    JOIN pg_namespace n ON n.oid = child.relnamespace
    WHERE c.contype = 'f' AND n.nspname = 'public' AND c.conrelid <> c.confrelid`;
  const childrenOf = new Map<string, string[]>(
    PRISMA_TABLES.map((table) => [table, []]),
  );
  for (const { child, parent } of edges) childrenOf.get(parent)?.push(child);

  const order: string[] = [];
  const state = new Map<string, "visiting" | "done">();
  const visit = (table: string) => {
    if (state.get(table) === "done") return;
    if (state.get(table) === "visiting") {
      throw new Error(
        `The test database reset cannot order a foreign-key cycle through ${table}.`,
      );
    }
    state.set(table, "visiting");
    childrenOf.get(table)?.forEach(visit);
    state.set(table, "done");
    order.push(table);
  };
  PRISMA_TABLES.forEach(visit);
  return order;
}

type LockTimeout = `${number}ms` | `${number}s`;

const LOCK_TIMEOUT_PATTERN = /^\d+(ms|s)$/;

// One statement is one round trip and its own transaction, so a failed reset
// leaves every row in place. The lock timeout turns a lock left by a timed-out
// test into a named error instead of a deadlock somewhere unrelated.
export function buildResetStatement(
  tables: readonly string[],
  lockTimeout: LockTimeout = "5s",
): string {
  // Both arguments are interpolated into raw SQL, and the type alone admits
  // "-1s" and gives way to a cast, so check the values themselves.
  const unknownTables = tables.filter((t) => !PRISMA_TABLES.includes(t));
  if (unknownTables.length > 0) {
    throw new Error(
      `The test database reset only deletes from Prisma tables, not: ${unknownTables.join(", ")}`,
    );
  }
  if (!LOCK_TIMEOUT_PATTERN.test(lockTimeout)) {
    throw new Error(
      `The test database reset needs a lock timeout such as 5s or 200ms, not ${lockTimeout}.`,
    );
  }
  const deletes = tables.map((table) => `DELETE FROM "${table}";`).join(" ");
  return `DO $reset$ BEGIN SET LOCAL lock_timeout = '${lockTimeout}'; ${deletes} END $reset$;`;
}

let resetStatement: Promise<string> | undefined;

// DELETE rather than TRUNCATE: TRUNCATE locks every table exclusively and does
// file-level work on each call, while DELETE on a test's few rows is near free.
export async function resetDb(prismaClient: PrismaClient) {
  // The plan runs once per file and starts with the database check. A failed
  // plan is forgotten, so a refused database fails every test that tries,
  // and one dropped connection doesn't fail the rest with a stale error.
  resetStatement ??= planReset(prismaClient)
    .then(buildResetStatement)
    .catch((error: unknown) => {
      resetStatement = undefined;
      throw error;
    });
  await prismaClient.$executeRawUnsafe(await resetStatement);
}
