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

import type { JiiResidentAppRouterOutputs } from "~@jii/trpc-types";
import { dateStringSchema } from "~datatypes";

import type { Program } from "../types";

type ProgramCatalog = JiiResidentAppRouterOutputs["resident"]["programList"];

// TODO(JII2-187): update the shape to fit the new endpoint rather than mapping it
/**
 * Adapts the output of new programList to the Program shape the
 * catalog components already expect, so they can render it unchanged.
 */
export function programDataV2Adapter({
  categories,
  facilities,
  programs,
}: ProgramCatalog): { programs: Program[]; facilities: Array<string> } {
  const categoryNames = new Map(
    categories.map((category) => [category.id, category.translations.name]),
  );

  const facilityNames = new Map(
    facilities.map((facility) => [facility.id, facility.translations.name]),
  );

  const mappedProgramData = programs.map((program) => {
    const {
      title,
      description,
      abbreviatedDescription,
      eligibilityRequirements,
    } = program.translations;
    return {
      programId: program.id,
      // we are trusting the backend on this
      category: categoryNames.get(program.categoryId) as string,
      title,
      description,
      abbreviatedDescription,
      eligibilityRequirements,
      dateAddedOrUpdated: dateStringSchema.safeParse(program.dateUpdated).data,
      facilitiesOffered: program.facilities.flatMap(({ id }) => {
        const name = facilityNames.get(id);
        return name ? [name] : [];
      }),
      availableAtAllFacilities: program.allFacilitiesOverride,
      // there shouldn't ever be more than one item in this array
      // due to uniqueness constraints on the data model
      isStarred: program.stars.at(0)?.starred ?? false,
      // below this line, fields are not yet supported by v2 data
      prerequisites: undefined,
      numberOfDaysThatCanBeEarned: undefined,
    };
  });

  const mappedFacilityData = facilities.map(
    (facility) => facility.translations.name,
  );

  return { programs: mappedProgramData, facilities: mappedFacilityData };
}
