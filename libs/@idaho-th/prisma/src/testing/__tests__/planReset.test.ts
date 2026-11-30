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

import { describe, expect, it, vi } from "vitest";

import type { PrismaClient } from "~@idaho-th/prisma/client";

import { planReset } from "../resetDb";

/** A client connected to `database`, whatever DATABASE_URL says. */
function clientConnectedTo(database: string) {
  const $queryRaw = vi.fn(async () => [{ database }]);
  return { client: { $queryRaw } as unknown as PrismaClient, $queryRaw };
}

describe("planReset", () => {
  it("refuses a client connected to a non-test database even when DATABASE_URL is a test one", async () => {
    vi.stubEnv(
      "DATABASE_URL",
      "postgresql://postgres:postgres@localhost:6601/idaho_th_test",
    );
    const { client, $queryRaw } = clientConnectedTo("idaho_th");

    await expect(planReset(client)).rejects.toThrow(
      /refuses idaho_th: it is not a test database/,
    );
    // Nothing beyond the connection check ran.
    expect($queryRaw).toHaveBeenCalledTimes(1);
  });
});
