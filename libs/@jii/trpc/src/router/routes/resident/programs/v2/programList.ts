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

import { z } from "zod";

import {
  languageCodeSchema,
  localizeTranslationsForAll,
  programCategoryTranslations,
  programFacilityTranslations,
  programTranslations,
} from "~@jii/schemas";

import { residentRestrictedMiddleware } from "../../../../../middleware/residentRestrictedMiddleware";
import { firebaseAuthedResidentProcedure } from "../../../../../procedures/firebaseAuthedResidentProcedure";
import { splitEligibilityRequirements } from "./splitEligibilityRequirements";

export const programList = firebaseAuthedResidentProcedure
  .input(
    z.object({
      pseudonymizedId: z.string(),
      language: languageCodeSchema,
    }),
  )
  .use(residentRestrictedMiddleware)
  .query(async ({ ctx: { prisma }, input }) => {
    const [programs, categories, facilities] = await Promise.all([
      prisma.program
        .findMany({
          where: {
            deleted: false,
            // this isn't expected in practice,
            // but this filter is consistent with the categories query
            category: { deleted: false },
          },
          select: {
            dateUpdated: true,
            id: true,
            translations: true,
            categoryId: true,
            allFacilitiesOverride: true,
            facilities: {
              // as with categories above, this keeps facility IDs
              // consistent with the facilities query below
              where: { deleted: false },
              select: { id: true },
            },
            stars: {
              where: {
                pseudonymizedId: input.pseudonymizedId,
                starred: true,
              },
              select: {
                starred: true,
              },
            },
          },
        })
        .then((programsList) =>
          localizeTranslationsForAll(
            programsList,
            programTranslations,
            input.language,
          )
            .map(({ translations, ...program }) => ({
              ...program,
              translations: {
                ...translations,
                eligibilityRequirements: splitEligibilityRequirements(
                  translations.eligibilityRequirements,
                ),
              },
            }))
            .sort((a, b) =>
              a.translations.title.localeCompare(
                b.translations.title,
                input.language,
              ),
            ),
        ),
      prisma.programCategory
        .findMany({
          where: {
            deleted: false,
            // ignore categories that don't match any visible programs;
            // nothing prevents anyone from creating these but they have no functional value here
            programs: { some: { deleted: false } },
          },
          select: {
            id: true,
            translations: true,
          },
        })
        .then((categoriesList) =>
          localizeTranslationsForAll(
            categoriesList,
            programCategoryTranslations,
            input.language,
          ).sort((a, b) =>
            a.translations.name.localeCompare(
              b.translations.name,
              input.language,
            ),
          ),
        ),
      prisma.programFacility
        .findMany({
          where: {
            deleted: false,
            // unlike with categories, we don't filter by active program relations here
            // because of the allFacilities override; some facilities may not be explicitly
            // related to any program records
          },
          select: {
            id: true,
            translations: true,
          },
        })
        .then((facilitiesList) =>
          localizeTranslationsForAll(
            facilitiesList,
            programFacilityTranslations,
            input.language,
          ).sort((a, b) =>
            a.translations.name.localeCompare(
              b.translations.name,
              input.language,
            ),
          ),
        ),
    ]);

    return { programs, categories, facilities };
  });
