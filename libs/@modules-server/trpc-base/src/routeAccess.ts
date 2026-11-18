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

/**
 * Whether the user's routes claim grants the given route. The claim carries
 * Admin Panel keys such as "parole_publicCalendar". A key matches when its
 * last "_" segment equals the route exactly and its value is true, the way
 * the staff app reads route keys.
 */
export function resolveHasRouteAccess(
  routes: Record<string, boolean> | undefined,
  route: string,
): boolean {
  if (!routes) return false;
  return Object.entries(routes).some(
    ([key, allowed]) => allowed === true && key.split("_").pop() === route,
  );
}
