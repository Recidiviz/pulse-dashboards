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
import type { JiiResidentAppRouterOutputs } from "~@jii/trpc-types";

export type ResourceSummary =
  JiiResidentAppRouterOutputs["resident"]["resources"]["getCityOnlyResources"][number];

export type KeyDetail = { label: string; value: string };

export type FilterKey =
  | "subcategories"
  | "cities"
  | "gender"
  | "accepts"
  | "faithBased";

export type FilterSelection = Record<FilterKey, string[]>;

export type FilterOption = {
  id: string;
  label: (t: UsIdTFunction) => string;
};

export type TagOption = FilterOption & { tag: string };

export type SelectedOption = { filterKey: FilterKey; option: FilterOption };

export type ResourceFilter = {
  filterKey: FilterKey;
  heading: (t: UsIdTFunction) => string;
  description?: (t: UsIdTFunction) => string;
  getOptions: (
    resources: ResourceSummary[],
    targetCategory: string,
  ) => FilterOption[];
  matchesSelection: (
    resource: ResourceSummary,
    selectedIds: string[],
  ) => boolean;
};

export type FilterGroup = ResourceFilter & { options: FilterOption[] };
