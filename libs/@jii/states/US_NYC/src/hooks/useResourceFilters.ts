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

import {
  useTypedParams,
  useTypedSearchParams,
} from "react-router-typesafe-routes/dom";

import { useTrackEvent } from "~@jii/data";
import { ResourceExplorer } from "~@jii/paths";

import { ResourceSummary } from "../types";
import { groupResourcesBySubcategory, toggleFilterSelection } from "./utils";

export function useResourceFilters(resources: ResourceSummary[]) {
  const trackEvent = useTrackEvent();

  const { category } = useTypedParams(ResourceExplorer.CategoryResults);
  const [
    {
      subcategories: selectedSubcategories,
      tags: selectedTags,
      boroughs: selectedBoroughs,
    },
    setSearchParams,
  ] = useTypedSearchParams(ResourceExplorer.CategoryResults);

  const categoryResources = resources.filter((resource) =>
    resource.categories.some((cat) => cat.category === category),
  );

  const filteredCategoryResources = categoryResources.filter((resource) => {
    const resourceSubcategories = new Set(
      resource.categories
        .filter((cat) => cat.category === category)
        .map((cat) => cat.subcategory),
    );
    const matchesSubcategories = selectedSubcategories.every((subcategory) =>
      resourceSubcategories.has(subcategory),
    );
    const matchesTags = selectedTags.every((tag) =>
      resource.tags.includes(tag),
    );
    const matchesBoroughs =
      selectedBoroughs.length === 0 ||
      selectedBoroughs.some((borough) => resource.boroughs.includes(borough));
    return matchesSubcategories && matchesTags && matchesBoroughs;
  });

  const availableSubcategories = [
    ...new Set(
      categoryResources.flatMap((resource) =>
        resource.categories
          .filter((cat) => cat.category === category)
          .map((cat) => cat.subcategory),
      ),
    ),
  ].sort();

  const availableTags = [
    ...new Set(categoryResources.flatMap((resource) => resource.tags)),
  ].sort();

  const availableBoroughs = [
    ...new Set(categoryResources.flatMap((resource) => resource.boroughs)),
  ].sort();

  const subcategoryGroupEntries = [
    ...groupResourcesBySubcategory(
      filteredCategoryResources,
      category,
    ).entries(),
  ].sort(([a], [b]) => a.localeCompare(b));

  const activeFilterCount =
    selectedSubcategories.length +
    selectedTags.length +
    selectedBoroughs.length;

  return {
    filteredCategoryResources,
    subcategoryGroupEntries,

    availableSubcategories,
    availableTags,
    availableBoroughs,

    selectedSubcategories,
    selectedTags,
    selectedBoroughs,
    activeFilterCount,
    hasActiveFilters: activeFilterCount > 0,

    toggleSubcategory: (subcategory: string) => {
      const newSubcategories = toggleFilterSelection(
        selectedSubcategories,
        subcategory,
      );
      setSearchParams((prev) => ({
        ...prev,
        subcategories: newSubcategories,
      }));
      trackEvent("frontend_cre_filters_updated", {
        category,
        subcategories: newSubcategories,
        tags: selectedTags,
        boroughs: selectedBoroughs,
      });
    },
    toggleTag: (tag: string) => {
      const newTags = toggleFilterSelection(selectedTags, tag);
      setSearchParams((prev) => ({ ...prev, tags: newTags }));
      trackEvent("frontend_cre_filters_updated", {
        category,
        subcategories: selectedSubcategories,
        tags: newTags,
        boroughs: selectedBoroughs,
      });
    },
    toggleBorough: (borough: string) => {
      const newBoroughs = toggleFilterSelection(selectedBoroughs, borough);
      setSearchParams((prev) => ({ ...prev, boroughs: newBoroughs }));
      trackEvent("frontend_cre_filters_updated", {
        category,
        subcategories: selectedSubcategories,
        tags: selectedTags,
        boroughs: newBoroughs,
      });
    },
    clearFilters: () => {
      setSearchParams({ subcategories: [], tags: [], boroughs: [] });
      trackEvent("frontend_cre_filter_cleared", { category });
    },
  };
}
