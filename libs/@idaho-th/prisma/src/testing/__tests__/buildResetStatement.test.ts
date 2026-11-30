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

import { buildResetStatement } from "../resetDb";

describe("buildResetStatement", () => {
  it("deletes from Prisma tables under the default lock timeout", () => {
    expect(buildResetStatement(["ThreadMessage", "HousingProvider"])).toBe(
      `DO $reset$ BEGIN SET LOCAL lock_timeout = '5s'; ` +
        `DELETE FROM "ThreadMessage"; DELETE FROM "HousingProvider"; END $reset$;`,
    );
  });

  it("refuses a table that no Prisma model describes", () => {
    expect(() =>
      buildResetStatement(["HousingProvider", `x"; DROP TABLE "y"; --`]),
    ).toThrow(/only deletes from Prisma tables/);
  });

  it.each([
    // The LockTimeout type accepts these without a cast.
    "-1s",
    "1e3ms",
    // A cast gets past the type entirely.
    '5s\'; DROP TABLE "HousingProvider"; --',
  ])("refuses the lock timeout %s", (lockTimeout) => {
    expect(() =>
      buildResetStatement(["HousingProvider"], lockTimeout as "5s"),
    ).toThrow(/lock timeout/);
  });
});
