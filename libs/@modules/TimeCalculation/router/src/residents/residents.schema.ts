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

/** The most residents one page of search results holds. */
export const RESIDENTS_PAGE_SIZE = 10;

// The search box stops at 100 characters, so a longer query is malformed.
const MAX_QUERY_LENGTH = 100;

// No state has close to 10,000 pages of residents; the cap only bounds the input.
const MAX_PAGE = 10_000;

/** A resident's pseudonymized ID, the only ID a resident page's URL carries. */
export const pseudonymizedIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9_\-+=]{1,128}$/);

/**
 * A calendar date as YYYY-MM-DD, such as "2029-07-16". Sentence dates are
 * legal dates with no time of day, so they travel as text that no time zone
 * can shift.
 */
export const isoDateSchema = z.string().date();

export const sortDirectionSchema = z.enum(["ASC", "DESC"]);
export type SortDirection = z.infer<typeof sortDirectionSchema>;

/** The fields of a resident search that every state shares. */
const residentSearchSharedFieldsSchema = z.object({
  query: z.string().max(MAX_QUERY_LENGTH),
  sortDirection: sortDirectionSchema,
  page: z.number().int().min(1).max(MAX_PAGE),
});

/**
 * Returns the input of a state's resident search, whose list sorts by one of
 * sortKeys. Validation errors name the failing field but never echo the query.
 */
export function residentSearchInputSchema<TSortKey extends string>(
  sortKeys: readonly [TSortKey, ...TSortKey[]],
) {
  return residentSearchSharedFieldsSchema
    .extend({ sortKey: z.enum(sortKeys) })
    .strict();
}

// Zod can't tell that a generic sortKey is never undefined, so inferring the
// whole input types it as optional; only sortKey is typed by hand.
export type ResidentSearchRequest<TSortKey extends string> = z.infer<
  typeof residentSearchSharedFieldsSchema
> & { sortKey: TSortKey };

export const getResidentInputSchema = z
  .object({ pseudonymizedId: pseudonymizedIdSchema })
  .strict();

/** A schema whose input and output are both T, so parsing only validates. */
export type RecordSchema<T> = z.ZodType<T, z.ZodTypeDef, T>;

/** Returns the schema of one page of search results whose rows match summarySchema. */
export function residentSearchResponseSchema<TSummary extends object>(
  summarySchema: RecordSchema<TSummary>,
): RecordSchema<ResidentSearchResponse<TSummary>> {
  return z.object({
    residents: z.array(summarySchema),
    /** How many residents match the search across every page. */
    totalCount: z.number().int().nonnegative(),
    page: z.number().int().positive(),
    pageSize: z.number().int().positive(),
    /** The date the state's sentence data was last synced. */
    lastSyncedDate: isoDateSchema,
  });
}

export type ResidentSearchResponse<TSummary> = {
  residents: TSummary[];
  totalCount: number;
  page: number;
  pageSize: number;
  lastSyncedDate: string;
};

/** Returns the schema of the resident page's response for a resident matching detailSchema. */
export function residentDetailResponseSchema<TDetail extends object>(
  detailSchema: RecordSchema<TDetail>,
): RecordSchema<ResidentDetailResponse<TDetail>> {
  // Zod can't tell that a generic TDetail is never undefined, so it types
  // resident as optional; the schema still requires it.
  return z.object({
    resident: detailSchema,
    /** The date the state's sentence data was last synced. */
    lastSyncedDate: isoDateSchema,
  }) as RecordSchema<ResidentDetailResponse<TDetail>>;
}

export type ResidentDetailResponse<TDetail> = {
  resident: TDetail;
  lastSyncedDate: string;
};
