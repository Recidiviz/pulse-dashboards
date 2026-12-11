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

import Fuse, { IFuseOptions } from "fuse.js";

import { ResourceSummary } from "./types";

export const SEARCH_OPTIONS: IFuseOptions<ResourceSummary> = {
  keys: ["name"],
  threshold: 0.3,
  ignoreLocation: true,
  minMatchCharLength: 3,
};

// Below this length, Fuse's fuzzy scoring is erratic, so short queries use a
// plain substring match instead.
const MIN_FUZZY_QUERY_LENGTH = 3;

/** Returns the resources whose name matches query. */
export function searchResources(
  resources: ResourceSummary[],
  query: string,
  fuseIndex: Fuse<ResourceSummary>,
): ResourceSummary[] {
  const trimmedQuery = query.trim();
  if (!trimmedQuery) return [];

  if (trimmedQuery.length < MIN_FUZZY_QUERY_LENGTH) {
    const lowerQuery = trimmedQuery.toLowerCase();
    return resources.filter((resource) =>
      resource.name.toLowerCase().includes(lowerQuery),
    );
  }

  return fuseIndex.search(trimmedQuery).map((result) => result.item);
}
