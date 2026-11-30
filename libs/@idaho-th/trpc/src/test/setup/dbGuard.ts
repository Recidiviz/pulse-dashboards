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

import { vi } from "vitest";

import { isOptedIntoDb } from "./dbOptIn";

// Setup files run before every test file, isolated or not. A flag already set
// here means modules are shared, which `--no-isolate` or a pool-level
// `isolate: false` causes; later files would then skip the reset unnoticed.
if (isOptedIntoDb()) {
  throw new Error(
    "Test isolation is off, so the database opt-in in ~@idaho-th/trpc/test/setup " +
      "carried over from an earlier file. Run @idaho-th/trpc tests with isolation on.",
  );
}

// Every Prisma client is built on PrismaPg, so no Prisma path reaches Postgres
// from a file that skipped the reset in ~@idaho-th/trpc/test/setup. Raw pg is
// exempt: src/test/migrations.ts uses it on scratch databases it creates.
vi.mock("@prisma/adapter-pg", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@prisma/adapter-pg")>();
  const { isOptedIntoDb } = await import("./dbOptIn");

  class GuardedPrismaPg extends actual.PrismaPg {
    constructor(...args: ConstructorParameters<typeof actual.PrismaPg>) {
      if (!isOptedIntoDb()) {
        throw new Error(
          "This test file reached Postgres without importing ~@idaho-th/trpc/test/setup, " +
            "so its tests would not start from an empty database. Use testPrismaClient " +
            "from there, or the contexts and callers in ~@idaho-th/trpc/test/caller.",
        );
      }
      super(...args);
    }
  }

  return { ...actual, PrismaPg: GuardedPrismaPg };
});
