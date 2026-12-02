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

import * as Sentry from "@sentry/react";
import { makeAutoObservable, runInAction } from "mobx";

import { castToError, Hydratable, HydrationState } from "~hydration-utils";

import {
  ResidentSearchClient,
  ResidentSearchRequest,
  ResidentSearchResponse,
  ResidentSummaryBase,
  SortDirection,
} from "./types";

/**
 * The resident list's state:
 * - holds the search text, sort, and page
 * - fetches the matching residents when one of them changes
 * - drops an earlier request's result once a later one has started
 */
export class ResidentListPresenter<
  TSortKey extends string,
  TSummary extends ResidentSummaryBase,
> implements Hydratable
{
  query = "";

  sortDirection: SortDirection = "ASC";

  page = 1;

  response?: ResidentSearchResponse<TSummary>;

  /**
   * The search text that produced response. It trails query while a new
   * search loads, so messages about the results name the search they came from.
   */
  responseQuery = "";

  error?: Error;

  isLoading = false;

  private latestRequestId = 0;

  /**
   * @param apiClient Where the pages of residents come from.
   * @param sortKey The column the list sorts by until the user picks another.
   */
  constructor(
    private readonly apiClient: ResidentSearchClient<TSortKey, TSummary>,
    public sortKey: TSortKey,
  ) {
    makeAutoObservable<this, "apiClient" | "latestRequestId">(
      this,
      { apiClient: false, latestRequestId: false },
      { autoBind: true },
    );
  }

  /**
   * Stays "hydrated" while a new page loads after the first one, so the
   * current results stay on screen instead of flashing a loading state.
   */
  get hydrationState(): HydrationState {
    if (this.error) return { status: "failed", error: this.error };
    if (this.response) return { status: "hydrated" };
    if (this.isLoading) return { status: "loading" };
    return { status: "needs hydration" };
  }

  get request(): ResidentSearchRequest<TSortKey> {
    return {
      query: this.query.trim(),
      sortKey: this.sortKey,
      sortDirection: this.sortDirection,
      page: this.page,
    };
  }

  /** True when the state has no residents at all, as opposed to none matching a search. */
  get hasNoResidents(): boolean {
    return this.response?.totalCount === 0 && this.responseQuery === "";
  }

  get pageCount(): number {
    if (!this.response) return 0;
    return Math.ceil(this.response.totalCount / this.response.pageSize);
  }

  async hydrate(): Promise<void> {
    await this.fetchPage();
  }

  setQuery(query: string): void {
    this.query = query;
    this.page = 1;
    this.fetchPage();
  }

  /** Sorts by the key, flipping the direction if the list is already sorted by it. */
  sortBy(sortKey: TSortKey): void {
    if (this.sortKey === sortKey) {
      this.sortDirection = this.sortDirection === "ASC" ? "DESC" : "ASC";
    } else {
      this.sortKey = sortKey;
      this.sortDirection = "ASC";
    }
    this.page = 1;
    this.fetchPage();
  }

  setPage(page: number): void {
    this.page = page;
    this.fetchPage();
  }

  private async fetchPage(): Promise<void> {
    this.latestRequestId += 1;
    const requestId = this.latestRequestId;
    this.isLoading = true;
    this.error = undefined;
    try {
      const { request } = this;
      const response = await this.apiClient.searchResidents(request);
      runInAction(() => {
        if (requestId !== this.latestRequestId) return;
        this.response = response;
        this.responseQuery = request.query;
        this.isLoading = false;
      });
    } catch (e) {
      runInAction(() => {
        if (requestId !== this.latestRequestId) return;
        this.error = castToError(e);
        this.isLoading = false;
      });
      Sentry.captureException(e);
    }
  }
}
