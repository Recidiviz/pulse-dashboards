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

import type { ResidentDetailResponse } from "~@time-calculation/common";

import type { UsAzApiClient } from "../client";
import {
  UsAzResidentDetail,
  UsAzResidentSearchRequest,
  UsAzResidentSearchResponse,
  UsAzResidentSummary,
} from "../types";

const PAGE_SIZE = 10;

/**
 * Lowercases value and drops everything but letters and digits, so a name or
 * ADC number matches however the user spaces or punctuates it.
 *
 * @param value The text to normalize.
 */
function normalized(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Whether every word of query appears in resident's name or ADC number, in
 * any order. An empty query matches everyone.
 *
 * @param resident The resident to test.
 * @param query The search text as the user typed it.
 */
function matchesQuery(resident: UsAzResidentSummary, query: string): boolean {
  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = normalized(
    `${resident.fullName.givenNames} ${resident.fullName.surname} ${resident.adcNumber}`,
  );
  return tokens.every((token) => haystack.includes(token));
}

/**
 * Orders a before b, ascending, by sortKey: surname then given names, the
 * ADC number as a number, or the earliest release date as text.
 *
 * @param a The first resident.
 * @param b The second resident.
 * @param sortKey The column to order by.
 */
function compare(
  a: UsAzResidentSummary,
  b: UsAzResidentSummary,
  sortKey: UsAzResidentSearchRequest["sortKey"],
): number {
  switch (sortKey) {
    case "NAME":
      return (
        a.fullName.surname.localeCompare(b.fullName.surname) ||
        a.fullName.givenNames.localeCompare(b.fullName.givenNames)
      );
    case "ADC_NUMBER":
      return Number(a.adcNumber) - Number(b.adcNumber);
    case "EARLIEST_RELEASE_DATE":
      return (a.earliestRelease.date ?? "").localeCompare(
        b.earliestRelease.date ?? "",
      );
  }
}

/**
 * Serves the bundled Arizona fixture in offline mode, with the search, sort,
 * and paging the module will apply. Residents without a release date sort
 * last whichever way the date sort runs.
 */
export class UsAzOfflineClient implements UsAzApiClient {
  /** The bundled residents, loaded on first use to keep them out of the main bundle. */
  private async fixture() {
    return import("./offlineFixtures/usAzResidents");
  }

  /**
   * The page of fixture residents matching request, sorted and paged the same
   * way as the module.
   *
   * @param request The query, sort, and page to serve.
   */
  async searchResidents(
    request: UsAzResidentSearchRequest,
  ): Promise<UsAzResidentSearchResponse> {
    const { query, sortKey, sortDirection, page } = request;
    const { usAzOfflineResidents, usAzOfflineLastSyncedDate } =
      await this.fixture();
    const matches = usAzOfflineResidents
      .filter((r) => matchesQuery(r, query))
      .sort(
        (a, b) => compare(a, b, sortKey) * (sortDirection === "DESC" ? -1 : 1),
      );
    const dated = matches.filter((r) => r.earliestRelease.date !== null);
    const undated = matches.filter((r) => r.earliestRelease.date === null);
    const ordered =
      sortKey === "EARLIEST_RELEASE_DATE" ? [...dated, ...undated] : matches;
    const start = (page - 1) * PAGE_SIZE;
    return {
      residents: ordered.slice(start, start + PAGE_SIZE),
      totalCount: ordered.length,
      page,
      pageSize: PAGE_SIZE,
      lastSyncedDate: usAzOfflineLastSyncedDate,
    };
  }

  /**
   * The fixture resident with this pseudonymized ID.
   *
   * @param pseudonymizedId The resident's pseudonymized ID.
   */
  async getResident(
    pseudonymizedId: string,
  ): Promise<ResidentDetailResponse<UsAzResidentDetail>> {
    const { usAzOfflineResidents, usAzOfflineLastSyncedDate } =
      await this.fixture();
    const resident = usAzOfflineResidents.find(
      (r) => r.pseudonymizedId === pseudonymizedId,
    );
    if (!resident) {
      throw new Error(
        `No offline resident has the pseudonymized ID [${pseudonymizedId}]`,
      );
    }
    return { resident, lastSyncedDate: usAzOfflineLastSyncedDate };
  }
}
