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

import { useResources } from "./useResources";

/** Returns the resource in the route's category with this locationId. */
export function useResource(locationId: number) {
  // Reads the same cached getCityOnlyResources query as the resource list page,
  // so it only fetches if the list page hasn't loaded it first (e.g. after a refresh)
  const resources = useResources();

  const resource = resources.find(
    (resource) => resource.locationId === locationId,
  );

  if (!resource) throw new Error(`No resource with locationId ${locationId}`);

  return resource;
}
