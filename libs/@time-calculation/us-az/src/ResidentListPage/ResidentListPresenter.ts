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

import { UsAzApiClient } from "../client";
import {
  UsAzResidentSearchRequest,
  UsAzResidentSearchResponse,
  UsAzResidentSortKey,
  UsAzSortDirection,
} from "../types";

/** The one client method the list needs, so tests can pass a stub. */
export type ResidentSearchClient = Pick<UsAzApiClient, "searchResidents">;

/**
 * The resident list's state:
 * - holds the search text, sort, and page
 * - fetches the matching residents when one of them changes
 * - drops an earlier request's result once a later one has started
 */
export class ResidentListPresenter implements Hydratable {
  query = "";

  sortKey: UsAzResidentSortKey = "NAME";

  sortDirection: UsAzSortDirection = "ASC";

  page = 1;

  response?: UsAzResidentSearchResponse;

  error?: Error;

  isLoading = false;

  private latestRequestId = 0;

  constructor(private readonly apiClient: ResidentSearchClient) {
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

  get request(): UsAzResidentSearchRequest {
    return {
      query: this.query.trim(),
      sortKey: this.sortKey,
      sortDirection: this.sortDirection,
      page: this.page,
    };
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
  sortBy(sortKey: UsAzResidentSortKey): void {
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
      const response = await this.apiClient.searchResidents(this.request);
      runInAction(() => {
        if (requestId !== this.latestRequestId) return;
        this.response = response;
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
