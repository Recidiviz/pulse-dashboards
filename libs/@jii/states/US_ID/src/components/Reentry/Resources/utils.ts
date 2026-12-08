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

// Chips are displayed in this order. Tags are lowercase to match resource tags in
// any casing (since imported tags can vary in casing).
const TAG_CHIPS: Array<{ tag: string; label: (t: UsIdTFunction) => string }> = [
  { tag: "men", label: (t) => t(($) => $.reentry.resources.tags.men) },
  { tag: "women", label: (t) => t(($) => $.reentry.resources.tags.women) },
  { tag: "co-ed", label: (t) => t(($) => $.reentry.resources.tags.coEd) },
  {
    tag: "riders accepted",
    label: (t) => t(($) => $.reentry.resources.tags.ridersAccepted),
  },
  {
    tag: "sex offenders accepted",
    label: (t) => t(($) => $.reentry.resources.tags.sexOffensesAccepted),
  },
  {
    tag: "violence history accepted",
    label: (t) => t(($) => $.reentry.resources.tags.violenceHistoryAccepted),
  },
  {
    tag: "faith-based",
    label: (t) => t(($) => $.reentry.resources.tags.faithBased),
  },
];

export function getResourceChips(tags: string[], t: UsIdTFunction) {
  const lowercaseTags = tags.map((tag) => tag.toLowerCase());
  return TAG_CHIPS.filter(({ tag }) => lowercaseTags.includes(tag)).map(
    ({ label }) => label(t),
  );
}
