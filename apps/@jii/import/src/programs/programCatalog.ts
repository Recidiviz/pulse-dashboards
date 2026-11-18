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

import { PrismaClient } from "~@jii/prisma";
import {
  programCategoryTranslations,
  programFacilityTranslations,
  programTranslations,
} from "~@jii/schemas";

import { getSheetRows } from "../utils/googleSheets";

// data starts on row 6 of every tab
export const FIRST_DATA_ROW = 6;
const CATEGORIES_RANGE = `Categories!A${FIRST_DATA_ROW}:C`;
const FACILITIES_RANGE = `Facilities!A${FIRST_DATA_ROW}:C`;
const PROGRAMS_RANGE = `Programs!A${FIRST_DATA_ROW}:M`;

const columnSchema = z.string().regex(/^[A-Z]$/);

/** Converts a single column letter to its zero-based position in a row, e.g. "C" -> 2 */
export function columnIndex(letter: string): number {
  return (
    columnSchema
      .parse(letter)
      // character codes A-Z are sequential integers, which is why this works
      .charCodeAt(0) - "A".charCodeAt(0)
  );
}

/** Reads a cell by its column letter as a trimmed string, treating blank cells as missing */
function cell(row: string[], column: string): string | undefined {
  const value = row[columnIndex(column)]?.trim();
  return value ? value : undefined;
}

/** True for rows with nothing in any cell, such as spacer rows between programs */
function isBlankRow(row: string[]): boolean {
  return row.every((value) => !value?.trim());
}

/**
 * Returns a function that throws when an ID repeats within one tab. All IDs must be unique.
 */
function uniqueIdChecker(tab: string) {
  const firstRowById = new Map<string, number>();
  return (id: string, rowNumber: number) => {
    const firstRow = firstRowById.get(id);
    if (firstRow !== undefined) {
      throw new Error(
        `${tab} row ${rowNumber} repeats ID ${id} from row ${firstRow}`,
      );
    }
    firstRowById.set(id, rowNumber);
  };
}

const dateUpdatedSchema = z.string().date().optional();

/** Drops keys with undefined values. Used to prune undefined properties from translation objects */
function withoutEmpty<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(obj).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}

export type SheetRows = {
  categoryRows: string[][];
  facilityRows: string[][];
  programRows: string[][];
};

/** Reads every tab of a state's program catalog spreadsheet */
export async function fetchSheetRows(
  spreadsheetId: string,
): Promise<SheetRows> {
  const [categoryRows, facilityRows, programRows] = await Promise.all([
    getSheetRows(spreadsheetId, CATEGORIES_RANGE),
    getSheetRows(spreadsheetId, FACILITIES_RANGE),
    getSheetRows(spreadsheetId, PROGRAMS_RANGE),
  ]);
  return { categoryRows, facilityRows, programRows };
}

/**
 * Validates the sheet rows and converts them into catalog records, ready to be written.
 * Partial success is not supported; this will throw on the first invalid row.
 */
export function parseProgramCatalog({
  categoryRows,
  facilityRows: [sentinelRow, ...facilityRows],
  programRows,
}: SheetRows) {
  const checkCategoryId = uniqueIdChecker("Categories");
  const categories = categoryRows.flatMap((row, index) => {
    const id = cell(row, "A");
    if (!id) return [];
    checkCategoryId(id, index + FIRST_DATA_ROW);

    const translations = programCategoryTranslations.parse([
      { lang: "en", name: cell(row, "B") },
      { lang: "es", ...withoutEmpty({ name: cell(row, "C") }) },
    ]);
    return [{ id, translations }];
  });

  // The first row of the Facilities tab is not a real facility: its ID is a sentinel
  // that, when it appears in a program's facilities cell, means "offered at all facilities"
  const allFacilitiesId = sentinelRow && cell(sentinelRow, "A");

  const checkFacilityId = uniqueIdChecker("Facilities");
  // a facility reusing the sentinel ID would be indistinguishable from "all facilities"
  if (allFacilitiesId) checkFacilityId(allFacilitiesId, FIRST_DATA_ROW);
  const facilities = facilityRows.flatMap((row, index) => {
    const id = cell(row, "A");
    if (!id) return [];
    // the sentinel row was destructured off the front, so these rows start one lower
    checkFacilityId(id, index + FIRST_DATA_ROW + 1);

    const translations = programFacilityTranslations.parse([
      { lang: "en", name: cell(row, "B") },
      { lang: "es", ...withoutEmpty({ name: cell(row, "C") }) },
    ]);
    return [{ id, translations }];
  });

  // Programs may only reference categories and facilities in this sheet. Rows left in the
  // DB by an earlier import would otherwise satisfy the link, and the sheet's own dropdown
  // validation doesn't clear cells whose value was later removed from its tab
  const categoryIds = new Set(categories.map(({ id }) => id));
  const facilityIdsInSheet = new Set(facilities.map(({ id }) => id));

  // Only active programs are imported: those whose status is blank or "Active".
  // Any other status causes the row to be skipped.
  // Only active programs are checked for repeated IDs.
  const checkProgramId = uniqueIdChecker("Programs");
  const programs = programRows.flatMap((row, index) => {
    const rowNumber = index + FIRST_DATA_ROW;
    const status = cell(row, "B");
    if (isBlankRow(row) || (status && status !== "Active")) return [];

    const id = cell(row, "A");
    if (!id) {
      throw new Error(`Programs row ${rowNumber} has no program ID`);
    }
    checkProgramId(id, rowNumber);

    const translations = programTranslations.parse([
      {
        lang: "en",
        title: cell(row, "C"),
        description: cell(row, "E"),
        abbreviatedDescription: cell(row, "G"),
        eligibilityRequirements: cell(row, "J"),
      },
      {
        lang: "es",
        ...withoutEmpty({
          title: cell(row, "D"),
          description: cell(row, "F"),
          abbreviatedDescription: cell(row, "H"),
          eligibilityRequirements: cell(row, "K"),
        }),
      },
    ]);

    // validate all of the category relations
    const categoryId = cell(row, "I");
    if (!categoryId) {
      throw new Error(`Programs row ${rowNumber} has no category`);
    }
    if (!categoryIds.has(categoryId)) {
      throw new Error(
        `Programs row ${rowNumber} references unknown category ${categoryId}`,
      );
    }

    // validate all of the facility relations
    const facilityIds =
      cell(row, "L")
        // facilities are multi-selected, so the cell holds a comma-separated list of IDs
        ?.split(",")
        .map((s) => s.trim())
        .filter(Boolean) ?? [];
    // the sentinel overrides anything else in the cell
    const allFacilitiesOverride =
      !!allFacilitiesId && facilityIds.includes(allFacilitiesId);
    // with the sentinel selected, the other values are ignored, so they aren't checked either
    const unknownFacilityId =
      !allFacilitiesOverride &&
      facilityIds.find((facilityId) => !facilityIdsInSheet.has(facilityId));
    if (unknownFacilityId) {
      throw new Error(
        `Programs row ${rowNumber} references unknown facility ${unknownFacilityId}`,
      );
    }

    const dateUpdatedResult = dateUpdatedSchema.safeParse(cell(row, "M"));
    if (!dateUpdatedResult.success) {
      throw new Error(
        `Programs row ${rowNumber} has an invalid date in column M; expected YYYY-MM-DD`,
      );
    }

    return [
      {
        id,
        translations,
        categoryId,
        allFacilitiesOverride,
        facilityIds: allFacilitiesOverride ? [] : facilityIds,
        dateUpdated: dateUpdatedResult.data,
      },
    ];
  });

  return { categories, facilities, programs };
}

export type ProgramCatalog = ReturnType<typeof parseProgramCatalog>;

export type ProgramCatalogWriteResult = {
  categoryCount: number;
  facilityCount: number;
  programCount: number;
  /** programs soft-deleted because they are inactive or no longer in the sheet */
  deletedProgramCount: number;
  /** categories soft-deleted because they are no longer in the sheet */
  deletedCategoryCount: number;
  /** facilities soft-deleted because they are no longer in the sheet */
  deletedFacilityCount: number;
};

/**
 * Writes a parsed catalog to the DB. Everything runs in one transaction, so any error
 * rolls back the whole import. Returns how many records of each kind were written.
 */
export async function writeProgramCatalog(
  prisma: PrismaClient,
  { categories, facilities, programs }: ProgramCatalog,
): Promise<ProgramCatalogWriteResult> {
  if (programs.length === 0) {
    throw new Error(
      "No active programs to import; proceeding would delete all existing programs",
    );
  }

  return prisma.$transaction(
    async (tx) => {
      // Categories and facilities go first, since programs link to them by ID.
      // They don't depend on each other, so they're written together
      const [writtenCategories, writtenFacilities] = await Promise.all([
        Promise.all(
          categories.map(async ({ id, translations }) => {
            return tx.programCategory.upsert({
              where: { id },
              create: { id, translations },
              // restores a category that was soft-deleted and has since returned to the sheet
              update: { translations, deleted: false },
            });
          }),
        ),
        Promise.all(
          facilities.map(async ({ id, translations }) => {
            return tx.programFacility.upsert({
              where: { id },
              create: { id, translations },
              // restores a facility that was soft-deleted and has since returned to the sheet
              update: { translations, deleted: false },
            });
          }),
        ),
      ]);

      const writtenPrograms = await Promise.all(
        programs.map(
          async ({
            id,
            translations,
            categoryId,
            allFacilitiesOverride,
            facilityIds,
            dateUpdated,
          }) => {
            const facilityLinks = facilityIds.map((facilityId) => ({
              id: facilityId,
            }));
            return tx.program.upsert({
              where: { id },
              create: {
                id,
                translations,
                allFacilitiesOverride,
                category: { connect: { id: categoryId } },
                facilities: { connect: facilityLinks },
                dateUpdated,
              },
              update: {
                translations,
                allFacilitiesOverride,
                category: { connect: { id: categoryId } },
                // `set` replaces any existing links rather than adding to them
                facilities: { set: facilityLinks },
                // restores a program that was soft-deleted and has since returned to the sheet
                deleted: false,
                dateUpdated,
              },
            });
          },
        ),
      );

      // Soft-delete programs that are no longer present or active in the sheet.
      // We don't hard-delete them to preserve relation data in case they return or were removed in error
      const { count: deletedProgramCount } = await tx.program.updateMany({
        where: { id: { notIn: programs.map(({ id }) => id) }, deleted: false },
        data: { deleted: true },
      });

      // Soft-delete categories and facilities that are no longer in the sheet, for the same reason.
      // The validation step has already ensured that no active programs link to them
      const { count: deletedCategoryCount } =
        await tx.programCategory.updateMany({
          where: {
            id: { notIn: categories.map(({ id }) => id) },
            deleted: false,
          },
          data: { deleted: true },
        });

      const { count: deletedFacilityCount } =
        await tx.programFacility.updateMany({
          where: {
            id: { notIn: facilities.map(({ id }) => id) },
            deleted: false,
          },
          data: { deleted: true },
        });

      return {
        categoryCount: writtenCategories.length,
        facilityCount: writtenFacilities.length,
        programCount: writtenPrograms.length,
        deletedProgramCount,
        deletedCategoryCount,
        deletedFacilityCount,
      };
    },
    // the default 5s limit is too short for a full catalog
    { timeout: 60_000 },
  );
}
