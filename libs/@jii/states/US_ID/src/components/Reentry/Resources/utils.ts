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

import { UsIdTFunction } from "~@jii/translation";

import { TAG_CHIPS } from "./constants";
import { ResourceSummary } from "./types";

/**
 * Returns the resources in targetCategory grouped by subcategory, sorted by subcategory
 * name. A resource with several subcategories appears under each of its subcategories.
 */
export function groupResourcesBySubcategory(
  resources: ResourceSummary[],
  targetCategory: string,
): [string, ResourceSummary[]][] {
  const resourcesBySubcategory = new Map<string, ResourceSummary[]>();

  for (const resource of resources) {
    for (const { category, subcategory } of resource.categories) {
      if (category.toLowerCase() !== targetCategory.toLowerCase()) continue;

      const subcategoryResources =
        resourcesBySubcategory.get(subcategory) ?? [];

      subcategoryResources.push(resource);
      resourcesBySubcategory.set(subcategory, subcategoryResources);
    }
  }

  const subcategoryEntries = [...resourcesBySubcategory.entries()];

  return subcategoryEntries.sort(([subcategoryA], [subcategoryB]) =>
    subcategoryA.localeCompare(subcategoryB),
  );
}

/** Returns every subcategory the resources have in targetCategory. */
export function getSubcategories(
  resources: ResourceSummary[],
  targetCategory: string,
) {
  return resources.flatMap((resource) =>
    resource.categories
      .filter(
        ({ category }) =>
          category.toLowerCase() === targetCategory.toLowerCase(),
      )
      .map(({ subcategory }) => subcategory),
  );
}

export function hasTag(resourceTags: string[], tag: string) {
  return resourceTags.some(
    (resourceTag) => resourceTag.toLowerCase() === tag.toLowerCase(),
  );
}

export function getResourceChips(resourceTags: string[], t: UsIdTFunction) {
  return TAG_CHIPS.filter(({ tag }) => hasTag(resourceTags, tag)).map(
    ({ label }) => label(t),
  );
}
