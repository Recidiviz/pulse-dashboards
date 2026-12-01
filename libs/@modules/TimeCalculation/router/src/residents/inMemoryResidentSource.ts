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
  RESIDENTS_PAGE_SIZE,
  ResidentSearchRequest,
  ResidentSearchResponse,
} from "./residents.schema";
import type { ResidentRecord, ResidentSource } from "./residents.types";

/** A value a resident list column sorts by. Null sorts last either way. */
export type SortValue = string | number | null;

export type InMemoryResidentSourceOptions<
  TSortKey extends string,
  TSummary extends ResidentRecord,
  TDetail extends ResidentRecord,
> = {
  /** Every resident in the state. */
  residents: TDetail[];
  /** The date the state's sentence data was last synced, as YYYY-MM-DD. */
  lastSyncedDate: string;
  /** The row the list shows for a resident. */
  toSummary: (resident: TDetail) => TSummary;
  /** The fields a query is matched against, such as the name and state IDs. */
  searchableFields: (resident: TDetail) => string[];
  /**
   * The value the sortKey column sorts by, or null when the resident has
   * none. The NAME key also breaks ties under every other key.
   */
  sortValue: (resident: TDetail, sortKey: TSortKey | "NAME") => SortValue;
};

/**
 * Lowercases text and drops accents and everything but letters and digits, so
 * "C-23-381" matches "c23381" and "José" matches "jose". NFD splits an
 * accented letter into its base letter and a combining mark, and the mark is
 * neither a letter nor a digit.
 */
function normalized(text: string): string {
  return text
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

/**
 * Returns whether every space-separated word of query appears in one of
 * fields, in any order and ignoring case, accents, and punctuation. An empty
 * query matches everyone.
 */
export function matchesQuery(fields: string[], query: string): boolean {
  const words = query.split(/\s+/).map(normalized).filter(Boolean);
  const haystacks = fields.map(normalized);
  return words.every((word) => haystacks.some((h) => h.includes(word)));
}

/** Orders two non-null sort values ascending. */
function compareValues(a: string | number, b: string | number): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b));
}

/**
 * Returns a source that searches, sorts, and pages residents held in memory.
 * A state uses one to serve synthetic residents until its calculated dates
 * are stored in its database.
 */
export function createInMemoryResidentSource<
  TSortKey extends string,
  TSummary extends ResidentRecord,
  TDetail extends ResidentRecord,
>({
  residents,
  lastSyncedDate,
  toSummary,
  searchableFields,
  sortValue,
}: InMemoryResidentSourceOptions<TSortKey, TSummary, TDetail>): ResidentSource<
  TSortKey,
  TSummary,
  TDetail
> {
  return {
    async searchResidents({
      query,
      sortKey,
      sortDirection,
      page,
    }: ResidentSearchRequest<TSortKey>): Promise<
      ResidentSearchResponse<TSummary>
    > {
      const direction = sortDirection === "DESC" ? -1 : 1;
      const ordered = residents
        .filter((r) => matchesQuery(searchableFields(r), query))
        .map((resident) => ({
          resident,
          value: sortValue(resident, sortKey),
          name: sortValue(resident, "NAME") ?? "",
        }))
        .sort((a, b) => {
          if (a.value === null || b.value === null) {
            if (a.value !== b.value) return a.value === null ? 1 : -1;
          } else {
            const byValue = compareValues(a.value, b.value);
            if (byValue !== 0) return byValue * direction;
          }
          return compareValues(a.name, b.name);
        });
      const start = (page - 1) * RESIDENTS_PAGE_SIZE;
      return {
        residents: ordered
          .slice(start, start + RESIDENTS_PAGE_SIZE)
          .map(({ resident }) => toSummary(resident)),
        totalCount: ordered.length,
        page,
        pageSize: RESIDENTS_PAGE_SIZE,
        lastSyncedDate,
      };
    },

    async getResident(pseudonymizedId: string) {
      const resident = residents.find(
        (r) => r.pseudonymizedId === pseudonymizedId,
      );
      return resident && { resident, lastSyncedDate };
    },
  };
}
