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

import upperFirst from "lodash-es/upperFirst";
import { z } from "zod";

import { nullishAsUndefined } from "~datatypes";
import { camelCaseObject } from "~utils";

const rangeSchema = z.object({
  min: z.number(),
  max: z.number(),
});

const usMaHousingAttributesSchema = z.object({
  category: z.literal("Housing"),
  weeklyRent: nullishAsUndefined(rangeSchema),
  rentAsIncomePercent: nullishAsUndefined(z.number()),
  programLengthMonths: nullishAsUndefined(rangeSchema),
  numBeds: nullishAsUndefined(z.number()),
});

// Add a schema here for each category whose organizations carry
// category_attributes. An organization with an unrecognized category fails to
// parse, and resourceApiClient drops and reports it.
const categoryAttributesSchema = nullishAsUndefined(
  z.discriminatedUnion("category", [usMaHousingAttributesSchema]),
);

const localitiesSchema = z.object({
  borough: z.array(z.string()).optional(),
});

const organizationBaseSchema = z.object({
  id: z.number(),
  name: z.string(),
  description: nullishAsUndefined(z.string()),
  attributes: z.object({
    categorizations: z.array(
      z.object({
        section: z.string(),
        subsection: z.string(),
      }),
    ),
    tags: z.array(z.string()),
    county: nullishAsUndefined(z.string()),
    categoryAttributes: categoryAttributesSchema,
    factSheetKey: nullishAsUndefined(z.string()),
  }),
  primaryContactMethod: nullishAsUndefined(z.string()),
  primaryContactValue: nullishAsUndefined(z.string()),
  localities: nullishAsUndefined(localitiesSchema),
});

const organizationDetailBaseSchema = organizationBaseSchema.extend({
  addresses: z.array(
    z.object({
      id: z.number(),
      address: z.string(),
      googlePlaceId: nullishAsUndefined(z.string()),
      label: nullishAsUndefined(z.string()),
    }),
  ),
  phoneNumbers: z.array(
    z.object({
      id: z.number(),
      phoneNumber: z.string(),
      label: nullishAsUndefined(z.string()),
      addressId: nullishAsUndefined(z.number()),
    }),
  ),
  websites: z.array(
    z.object({
      id: z.number(),
      url: z.string(),
      addressId: nullishAsUndefined(z.number()),
    }),
  ),
});

function sanitizeString(s: string): string {
  // U+FFFC (Object Replacement Character) appears in raw API subcategory values
  return s.replace(/￼/g, "").trim();
}

function organizationTransform<
  T extends z.infer<typeof organizationBaseSchema>,
>({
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
    categories: categorizations.map(({ section, subsection }) => ({
      category: sanitizeString(section),
      subcategory: sanitizeString(subsection),
    })),
    tags: tags.map((tag) => upperFirst(tag)).sort((a, b) => a.localeCompare(b)),
    // An organization with several locations in one borough lists it once
    boroughs: [...new Set(localities?.borough)].sort((a, b) =>
      a.localeCompare(b),
    ),
  };
}

// Each exported schema runs two steps:
// 1. preprocess: camelCaseObject converts snake_case API fields before validation.
// 2. transform: semantic renames are applied after validation on the typed output.
export const organizationApiSchema = z.preprocess(
  (val) => camelCaseObject(z.object({}).passthrough().parse(val)),
  organizationBaseSchema.transform(organizationTransform),
);

export const organizationDetailApiSchema = z.preprocess(
  (val) => camelCaseObject(z.object({}).passthrough().parse(val)),
  organizationDetailBaseSchema.transform(organizationTransform),
);

export type OrganizationSummary = z.infer<typeof organizationApiSchema>;
export type OrganizationDetail = z.infer<typeof organizationDetailApiSchema>;
