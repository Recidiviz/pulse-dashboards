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

import { useSuspenseQuery } from "@tanstack/react-query";
import { useTypedParams } from "react-router-typesafe-routes/dom";

import { useRootStore } from "~@jii/data";
import { State } from "~@jii/paths";

import { groupResourcesBySubcategory } from "../components/Reentry/Resources/utils";

export const ONE_HOUR_MS = 60 * 60 * 1000;

/**
 * Returns the resources in the route's category, grouped by subcategory, and how
 * many there are. A resource in two subcategories counts once.
 */
export function useResources() {
  const {
    apiClient: { trpcQuerier },
  } = useRootStore();
  const { data } = useSuspenseQuery({
    ...trpcQuerier.resident.resources.getCityOnlyResources.queryOptions({
      stateCode: "US_ID",
    }),
    staleTime: ONE_HOUR_MS,
  });

  const { category } = useTypedParams(
    State.Resident.UsIdReentry.Resources.CategoryResults,
  );

  // A to Z, with numbered houses in number order
  const resources = [...data].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true }),
  );

  const resourcesBySubcategory = groupResourcesBySubcategory(
    resources,
    category,
  );

  const resourceCount = new Set(
    resourcesBySubcategory.flatMap(([, subcategoryResources]) =>
      subcategoryResources.map((resource) => resource.locationId),
    ),
  ).size;

  return { resourcesBySubcategory, resourceCount };
}
