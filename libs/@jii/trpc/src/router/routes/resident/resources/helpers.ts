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

import { TRPCError } from "@trpc/server";
import omit from "lodash-es/omit";
import upperFirst from "lodash-es/upperFirst";

import type {
  Categorizations,
  OrganizationBaseInput,
  OrganizationSummaryWithAddresses,
} from "./types";

export async function requestFailedError(res: Response) {
  const responseBody = await res.text();
  return new TRPCError({
    code: "INTERNAL_SERVER_ERROR",
    message: "Resource API request failed",
    cause: new Error(`${res.status} — ${responseBody.slice(0, 5000)}`),
  });
}

export function resourcesNotConfiguredError(stateCode: string) {
  return new TRPCError({
    code: "NOT_FOUND",
    message: `No resources configured for ${stateCode}`,
  });
}

export function contactDetailsHiddenError(stateCode: string) {
  return new TRPCError({
    code: "FORBIDDEN",
    message: `${stateCode} hides contact details, so organizations aren't available. Use getCityOnlyResources instead.`,
  });
}

function sanitizeString(s: string): string {
  // U+FFFC (Object Replacement Character) appears in raw API subcategory values
  return s.replace(/￼/g, "").trim();
}

// Capitalizes each tag and sorts them alphabetically
function normalizeTags(tags: string[]) {
  return tags.map((tag) => upperFirst(tag)).sort((a, b) => a.localeCompare(b));
}

// Renames each section and subsection to category and subcategory
function normalizeCategories(categorizations: Categorizations) {
  return categorizations.map(({ section, subsection }) => ({
    category: sanitizeString(section),
    subcategory: sanitizeString(subsection),
  }));
}

// Flattens attributes onto the organization, renames id to organizationId, and
// normalizes its categories, tags, and boroughs
export function organizationTransform<T extends OrganizationBaseInput>({
  id,
  attributes: { categorizations, tags, factSheetKey, ...otherAttributes },
  localities,
  ...rest
}: T) {
  return {
    organizationId: id,
    ...rest,
    ...otherAttributes,
    // The frontend only needs to know a fact sheet exists, not its storage key
    hasFactSheet: !!factSheetKey,
    categories: normalizeCategories(categorizations),
    tags: normalizeTags(tags),
    // An organization with several locations in one borough lists it once
    boroughs: [...new Set(localities?.borough)].sort((a, b) =>
      a.localeCompare(b),
    ),
  };
}

export function omitAddresses(
  organizations: OrganizationSummaryWithAddresses[],
) {
  return organizations.map((organization) => omit(organization, "addresses"));
}

// Counts an organization's locations in each city
function countLocationsPerCity(
  addresses: OrganizationSummaryWithAddresses["addresses"],
) {
  const locationsPerCity = new Map<string | undefined, number>();
  for (const { localities } of addresses) {
    const currentCount = locationsPerCity.get(localities.city) ?? 0;
    locationsPerCity.set(localities.city, currentCount + 1);
  }
  return locationsPerCity;
}

// Returns one city-only record per location across organizations, named "Provider - City",
// plus an optional " #n" location number when the provider has more than one location in that city
export function toCityOnlyLocations(
  organizations: OrganizationSummaryWithAddresses[],
) {
  return organizations.flatMap((organization) => {
    const locationsPerCity = countLocationsPerCity(organization.addresses);

    return organization.addresses.map(
      ({
        id,
        localities: { city },
        attributes: { locationNumber, tags, categorizations },
      }) => {
        const locationsInCity = locationsPerCity.get(city) ?? 0;
        const sharesCity = locationsInCity > 1;
        const hasLocationNumber = locationNumber !== undefined;
        const citySuffix = city ? ` - ${city}` : "";
        const numberSuffix =
          sharesCity && hasLocationNumber ? ` #${locationNumber}` : "";
        const name = `${organization.name}${citySuffix}${numberSuffix}`;

        return {
          locationId: id,
          organizationId: organization.organizationId,
          name,
          city,
          // A location without its own tags or categories falls back to its organization's
          tags: tags ? normalizeTags(tags) : organization.tags,
          categories: categorizations
            ? normalizeCategories(categorizations)
            : organization.categories,
        };
      },
    );
  });
}
