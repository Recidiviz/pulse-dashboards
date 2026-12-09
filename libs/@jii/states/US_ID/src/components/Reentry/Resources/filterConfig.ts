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

import { TAGS } from "./constants";
import { getSelectedTags, toOptions } from "./filterUtils";
import { FilterOption, ResourceFilter, TagOption } from "./types";
import { getSubcategories, hasTag } from "./utils";

const POPULATION_SERVED_OPTIONS: TagOption[] = [
  {
    id: "men",
    tag: TAGS.men,
    label: (t) =>
      t(($) => $.reentry.resources.filters.groups.populationServed.options.men),
  },
  {
    id: "women",
    tag: TAGS.women,
    label: (t) =>
      t(
        ($) =>
          $.reentry.resources.filters.groups.populationServed.options.women,
      ),
  },
  {
    id: "coEd",
    tag: TAGS.coEd,
    label: (t) =>
      t(
        ($) => $.reentry.resources.filters.groups.populationServed.options.coEd,
      ),
  },
];

const ACCEPTS_OPTIONS: TagOption[] = [
  {
    id: "riders",
    tag: TAGS.ridersAccepted,
    label: (t) =>
      t(($) => $.reentry.resources.filters.groups.accepts.options.riders),
  },
  {
    id: "sexOffenses",
    tag: TAGS.sexOffendersAccepted,
    label: (t) =>
      t(($) => $.reentry.resources.filters.groups.accepts.options.sexOffenses),
  },
  {
    id: "violenceHistory",
    tag: TAGS.violenceHistoryAccepted,
    label: (t) =>
      t(
        ($) =>
          $.reentry.resources.filters.groups.accepts.options.violenceHistory,
      ),
  },
];

const FAITH_BASED_OPTIONS: FilterOption[] = [
  {
    id: "faithBased",
    label: (t) =>
      t(
        ($) => $.reentry.resources.filters.groups.faithBased.options.faithBased,
      ),
  },
  {
    id: "notFaithBased",
    label: (t) =>
      t(
        ($) =>
          $.reentry.resources.filters.groups.faithBased.options.notFaithBased,
      ),
  },
];

/**
 * Each filter in the sheet, in display order, with its copy, how its options
 * are built, and how a resource matches the selected options.
 */
export const RESOURCE_FILTERS: ResourceFilter[] = [
  {
    filterKey: "subcategories",
    heading: (t) =>
      t(($) => $.reentry.resources.filters.groups.subcategory.heading),
    getOptions: (resources, targetCategory) =>
      toOptions(getSubcategories(resources, targetCategory)),
    matchesSelection: (resource, selectedSubcategories) =>
      resource.categories.some(({ subcategory }) =>
        selectedSubcategories.includes(subcategory),
      ),
  },
  {
    filterKey: "cities",
    heading: (t) => t(($) => $.reentry.resources.filters.groups.city.heading),
    getOptions: (resources) =>
      toOptions(resources.map((resource) => resource.city)),
    matchesSelection: (resource, selectedCities) =>
      selectedCities.some((city) => city === resource.city),
  },
  {
    filterKey: "gender",
    heading: (t) =>
      t(($) => $.reentry.resources.filters.groups.populationServed.heading),
    description: (t) =>
      t(($) => $.reentry.resources.filters.groups.populationServed.description),
    getOptions: () => POPULATION_SERVED_OPTIONS,
    matchesSelection: (resource, selectedPopulationIds) =>
      getSelectedTags(POPULATION_SERVED_OPTIONS, selectedPopulationIds).some(
        (tag) => hasTag(resource.tags, tag),
      ),
  },
  {
    filterKey: "accepts",
    heading: (t) =>
      t(($) => $.reentry.resources.filters.groups.accepts.heading),
    description: (t) =>
      t(($) => $.reentry.resources.filters.groups.accepts.description),
    getOptions: () => ACCEPTS_OPTIONS,
    matchesSelection: (resource, selectedAcceptsIds) =>
      getSelectedTags(ACCEPTS_OPTIONS, selectedAcceptsIds).every((tag) =>
        hasTag(resource.tags, tag),
      ),
  },
  {
    filterKey: "faithBased",
    heading: (t) =>
      t(($) => $.reentry.resources.filters.groups.faithBased.heading),
    getOptions: () => FAITH_BASED_OPTIONS,
    matchesSelection: (resource, selectedFaithBasedIds) => {
      const isFaithBased = hasTag(resource.tags, TAGS.faithBased);
      return selectedFaithBasedIds.includes(
        isFaithBased ? "faithBased" : "notFaithBased",
      );
    },
  },
];
