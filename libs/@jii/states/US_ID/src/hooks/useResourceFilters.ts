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

import { useTypedSearchParams } from "react-router-typesafe-routes/dom";

import { useTrackEvent } from "~@jii/data";
import { State } from "~@jii/paths";

import { EMPTY_FILTER_SELECTION } from "../components/Reentry/Resources/constants";
import { RESOURCE_FILTERS } from "../components/Reentry/Resources/filterConfig";
import {
  countSelectedOptions,
  getFilterSelectionFromSearchParams,
  getSelectedOptions,
  matchesFilterSelection,
} from "../components/Reentry/Resources/filterUtils";
import {
  FilterGroup,
  FilterKey,
  FilterSelection,
  ResourceSummary,
} from "../components/Reentry/Resources/types";

export function useResourceFilters(
  resources: ResourceSummary[],
  category: string,
) {
  const trackEvent = useTrackEvent();

  const [searchParams, setSearchParams] = useTypedSearchParams(
    State.Resident.UsIdReentry.Resources.CategoryResults,
  );

  const filterGroups: FilterGroup[] = RESOURCE_FILTERS.map((filter) => ({
    ...filter,
    options: filter.getOptions(resources, category),
  }));
  const filterSelection = getFilterSelectionFromSearchParams(
    filterGroups,
    searchParams,
  );
  const filteredResources = resources.filter((resource) =>
    matchesFilterSelection(resource, filterSelection, RESOURCE_FILTERS),
  );

  const selectedOptions = getSelectedOptions(filterGroups, filterSelection);
  const selectedOptionCount = countSelectedOptions(filterSelection);

  const applyFilterSelection = (selection: FilterSelection) => {
    if (countSelectedOptions(selection) === 0) {
      trackEvent("frontend_cre_filter_cleared", { category });
    } else {
      trackEvent("frontend_cre_filters_updated", {
        category,
        filters: selection,
      });
    }
    // Keeps search params the filters don't use
    setSearchParams((current) => ({ ...current, ...selection }));
  };

  const removeFilter = (filterKey: FilterKey, id: string) =>
    applyFilterSelection({
      ...filterSelection,
      [filterKey]: filterSelection[filterKey].filter(
        (selectedId) => selectedId !== id,
      ),
    });

  const clearFilters = () => applyFilterSelection(EMPTY_FILTER_SELECTION);

  return {
    filterGroups,
    filterSelection,
    filteredResources,
    selectedOptions,
    selectedOptionCount,
    applyFilterSelection,
    removeFilter,
    clearFilters,
  };
}
