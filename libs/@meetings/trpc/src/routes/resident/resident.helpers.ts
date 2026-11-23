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

import { Prisma, PrismaClient } from "~@meetings/prisma/client";

/**
 * Builds the extra WHERE clause that limits the residents list to the given
 * facilities. `undefined` means no facility filter; an empty array matches no
 * one, since the user has unchecked every facility.
 */
export function facilityFilterSql(
  facilityIds: string[] | undefined,
): Prisma.Sql | undefined {
  if (facilityIds === undefined) return undefined;
  if (facilityIds.length === 0) return Prisma.sql`AND FALSE`;
  return Prisma.sql`AND p."facilityId" IN (${Prisma.join(facilityIds)})`;
}

/**
 * Lists the facilities that have active residents, with the number of active
 * residents in each
 */
export async function listResidentFacilities(prisma: PrismaClient) {
  const groups = await prisma.resident.groupBy({
    by: ["facilityId"],
    where: { isActive: true },
    _count: { _all: true },
    orderBy: { facilityId: "asc" },
  });

  return groups.map(({ facilityId, _count }) => ({
    facilityId,
    count: _count._all,
  }));
}
