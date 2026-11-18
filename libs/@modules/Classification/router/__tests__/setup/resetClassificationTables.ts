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

import type { ClassificationPrismaClient } from "~@modules/Classification/prisma";

/**
 * Empties the Classification tables. Throws outside Vitest or on a database
 * whose name doesn't end in "-test", so it can't wipe a dev or deployed one.
 */
export async function resetClassificationTables(
  prisma: ClassificationPrismaClient,
): Promise<void> {
  if (!process.env["VITEST"]) {
    throw new Error("resetClassificationTables only runs under Vitest");
  }
  const [{ name }] = await prisma.$queryRawUnsafe<[{ name: string }]>(
    "SELECT current_database()::text AS name",
  );
  if (!name.endsWith("-test")) {
    throw new Error(
      `resetClassificationTables only runs on a test database, not ${name}`,
    );
  }
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "ClassificationForm"');
}
