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

/**
 * The resident list's request and response, the same for every state. Each
 * state's router serves its own row type and sort keys inside them.
 */

export type SortDirection = "ASC" | "DESC";

export type ResidentSearchRequest<TSortKey extends string> = {
  query: string;
  sortKey: TSortKey;
  sortDirection: SortDirection;
  page: number;
};

/** Anything the resident list shows: every row links by pseudonymized ID. */
export type ResidentSummaryBase = { pseudonymizedId: string };

export type ResidentSearchResponse<TSummary extends ResidentSummaryBase> = {
  residents: TSummary[];
  totalCount: number;
  page: number;
  pageSize: number;
  /** The date the state's sentence data was last synced, as YYYY-MM-DD. */
  lastSyncedDate: string;
};

/** Where the resident list reads its pages from. */
export type ResidentSearchClient<
  TSortKey extends string,
  TSummary extends ResidentSummaryBase,
> = {
  searchResidents(
    request: ResidentSearchRequest<TSortKey>,
  ): Promise<ResidentSearchResponse<TSummary>>;
};

/** One column of the resident list. */
export type ResidentColumn<
  TSortKey extends string,
  TSummary extends ResidentSummaryBase,
> = {
  header: string;
  /** The key the column sorts by, or undefined when it doesn't sort. */
  sortKey?: TSortKey;
  /** The text the column shows for a resident. */
  value: (resident: TSummary) => string;
};
