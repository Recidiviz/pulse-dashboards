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

import { EMPTY_FILTER_SELECTION } from "./constants";
import {
  FilterGroup,
  FilterKey,
  FilterOption,
  FilterSelection,
  ResourceFilter,
  ResourceSummary,
  SelectedOption,
  TagOption,
} from "./types";

/**
 * Returns one option shape per distinct value, A to Z, with the value as both the
 * option's id and label. For example:
 *
 * toOptions(["Nampa", "Boise", "Boise", undefined]) returns:
 *   [{ id: "Boise", label: () => "Boise" }, { id: "Nampa", label: () => "Nampa" }]
 */
export function toOptions(values: (string | undefined)[]): FilterOption[] {
  const uniqueValues = [...new Set(values)].filter(
    (value) => value !== undefined,
  );
  return uniqueValues
    .sort((a, b) => a.localeCompare(b))
    .map((value) => ({ id: value, label: () => value }));
}

/** Returns the selection with the option toggled. */
export function toggleFilterOption(
  selection: FilterSelection,
  filterKey: FilterKey,
  id: string,
): FilterSelection {
  const selectedIds = selection[filterKey];
  const isSelected = selectedIds.includes(id);

  return {
    ...selection,
    [filterKey]: isSelected
      ? selectedIds.filter((selectedId) => selectedId !== id)
      : [...selectedIds, id],
  };
}

/**
 * Returns the tag names of the options whose ids are selected, since the URL
 * stores option ids and resources store tag names.
 */
export function getSelectedTags(options: TagOption[], selectedIds: string[]) {
  return options
    .filter(({ id }) => selectedIds.includes(id))
    .map(({ tag }) => tag);
}

/** Returns each selected option and its filterKey, for the applied-filter chips. */
export function getSelectedOptions(
  groups: FilterGroup[],
  selection: FilterSelection,
): SelectedOption[] {
  return groups.flatMap(({ filterKey, options }) =>
    options
      .filter(({ id }) => selection[filterKey].includes(id))
      .map((option) => ({ filterKey, option })),
  );
}

/**
 * Returns the filter selection from the URL's search params, dropping ids that
 * aren't options (so an old or mistyped link can't leave a filter applied that
 * the resident can't see or remove).
 */
export function getFilterSelectionFromSearchParams(
  groups: FilterGroup[],
  searchParams: FilterSelection,
): FilterSelection {
  const selection = { ...EMPTY_FILTER_SELECTION };
  for (const { filterKey, options } of groups) {
    selection[filterKey] = searchParams[filterKey].filter((id) =>
      options.some((option) => option.id === id),
    );
  }
  return selection;
}

/** Returns whether a resource matches every filter that has a selection. */
export function matchesFilterSelection(
  resource: ResourceSummary,
  selection: FilterSelection,
  filters: ResourceFilter[],
) {
  return filters.every(
    ({ filterKey, matchesSelection }) =>
      selection[filterKey].length === 0 ||
      matchesSelection(resource, selection[filterKey]),
  );
}

/**
 * Returns how many options are selected across all filters, for counts like
 * "Filters (2)" and to check whether nothing is selected.
 */
export function countSelectedOptions(selection: FilterSelection) {
  return Object.values(selection).flat().length;
}

/**
 * Returns whether the draft selects different options than the applied
 * selection, in any order, so the sheet only enables Apply when something changed.
 */
export function hasFilterSelectionChanged(
  appliedSelection: FilterSelection,
  draftSelection: FilterSelection,
) {
  const filterKeys = Object.keys(appliedSelection) as FilterKey[];

  return filterKeys.some((filterKey) => {
    const appliedIds = appliedSelection[filterKey];
    const draftIds = draftSelection[filterKey];
    return (
      appliedIds.length !== draftIds.length ||
      appliedIds.some((id) => !draftIds.includes(id))
    );
  });
}
