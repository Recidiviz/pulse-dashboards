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

import { makeAutoObservable, runInAction } from "mobx";

import { Hydratable, HydratesFromSource } from "~hydration-utils";

/** One resident as a state's router serves them, with when the data was synced. */
export type ResidentDetailResponse<TDetail> = {
  resident: TDetail;
  /** The date the state's sentence data was last synced, as YYYY-MM-DD. */
  lastSyncedDate: string;
};

/** Where the resident page reads its resident from. Rejects when there is none. */
export type ResidentDetailClient<TDetail> = {
  getResident(
    pseudonymizedId: string,
  ): Promise<ResidentDetailResponse<TDetail>>;
};

/** Loads the one resident a resident page shows. */
export class ResidentPresenter<TDetail> implements Hydratable {
  response?: ResidentDetailResponse<TDetail>;

  private readonly hydrator: HydratesFromSource;

  /**
   * @param apiClient Where the resident is read from.
   * @param pseudonymizedId The resident to load, from the page's URL.
   */
  constructor(
    private readonly apiClient: ResidentDetailClient<TDetail>,
    readonly pseudonymizedId: string,
  ) {
    makeAutoObservable<this, "apiClient" | "hydrator">(
      this,
      { apiClient: false, hydrator: false },
      { autoBind: true },
    );
    this.hydrator = new HydratesFromSource({
      expectPopulated: [
        () => {
          if (!this.response) throw new Error("Resident has not been fetched");
        },
      ],
      populate: async () => {
        const response = await this.apiClient.getResident(pseudonymizedId);
        runInAction(() => {
          this.response = response;
        });
      },
    });
  }

  get hydrationState() {
    return this.hydrator.hydrationState;
  }

  async hydrate(): Promise<void> {
    await this.hydrator.hydrate();
  }
}
