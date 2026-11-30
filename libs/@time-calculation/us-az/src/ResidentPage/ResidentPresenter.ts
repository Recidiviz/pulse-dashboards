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
import { UsAzResidentDetail } from "../types";

/** The one client method the resident page needs, so tests can pass a stub. */
export type ResidentDetailClient = Pick<UsAzApiClient, "getResident">;

/** Loads the one resident the page shows. */
export class ResidentPresenter implements Hydratable {
  resident?: UsAzResidentDetail;

  error?: Error;

  isLoading = false;

  /**
   * @param apiClient Where the resident is read from.
   * @param pseudonymizedId The resident to load, from the page's URL.
   */
  constructor(
    private readonly apiClient: ResidentDetailClient,
    readonly pseudonymizedId: string,
  ) {
    makeAutoObservable<this, "apiClient">(
      this,
      { apiClient: false },
      { autoBind: true },
    );
  }

  get hydrationState(): HydrationState {
    if (this.error) return { status: "failed", error: this.error };
    if (this.resident) return { status: "hydrated" };
    if (this.isLoading) return { status: "loading" };
    return { status: "needs hydration" };
  }

  async hydrate(): Promise<void> {
    this.isLoading = true;
    this.error = undefined;
    try {
      const resident = await this.apiClient.getResident(this.pseudonymizedId);
      runInAction(() => {
        this.resident = resident;
        this.isLoading = false;
      });
    } catch (e) {
      runInAction(() => {
        this.error = castToError(e);
        this.isLoading = false;
      });
      Sentry.captureException(e);
    }
  }
}
