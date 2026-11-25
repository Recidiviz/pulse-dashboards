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

import { groupBy } from "lodash";
import { makeAutoObservable, runInAction } from "mobx";

import { isDemoMode, isOfflineMode } from "~client-env-utils";
import {
  ParoleCase,
  ParoleFacility,
  ParoleHearing,
  ParoleResident,
} from "~datatypes";

import { ParoleConfig } from "../core/models/types";
import { RootStore } from "../RootStore";
import { resetOnTenantOrUserChange } from "../RootStore/resetOnTenantOrUserChange";
import { ParoleAPI } from "./api/interface";
import { isSupportedTenantId, ParoleAPIClient } from "./api/ParoleAPIClient";
import { ParoleOfflineAPIClient } from "./api/ParoleOfflineAPIClient";

export class ParoleStore {
  hearings?: Array<ParoleHearing>;
  caseDetailsByPseudonymizedId = new Map<string, ParoleCase>();
  facilities?: Array<ParoleFacility>;
  residentsByFacilityId = new Map<string, Array<ParoleResident>>();

  /**
   * The facilities picked on the residents list. Kept here, not on the
   * page's presenter, so the selection is still there when the user comes
   * back from a case profile.
   */
  selectedFacilityIds: Array<string> = [];

  /**
   * Whether the residents list has "All facilities" picked. While it is,
   * selectedFacilityIds is empty. Kept here for the same reason as
   * selectedFacilityIds.
   */
  allFacilitiesSelected = false;

  constructor(public rootStore: RootStore) {
    makeAutoObservable(this);
    resetOnTenantOrUserChange(this.rootStore, () => this.clearCaches());
  }

  /**
   * Bumped every time the caches are cleared. A fetch captures this before it
   * awaits and re-checks it after, so a response for the previous tenant or
   * user is never written into the caches the current one reads from.
   */
  private cacheGeneration = 0;

  private clearCaches(): void {
    this.hearings = undefined;
    this.caseDetailsByPseudonymizedId.clear();
    this.facilities = undefined;
    this.residentsByFacilityId.clear();
    this.selectedFacilityIds = [];
    this.allFacilitiesSelected = false;
    this.cacheGeneration += 1;
  }

  setSelectedFacilityIds(facilityIds: Array<string>): void {
    this.selectedFacilityIds = facilityIds;
    this.allFacilitiesSelected = false;
  }

  selectAllFacilities(): void {
    this.selectedFacilityIds = [];
    this.allFacilitiesSelected = true;
  }

  /**
   * Fetches the docket hearings for the current tenant, unless an earlier
   * fetch already cached them. A cached empty docket still counts as cached.
   */
  async populateHearings(): Promise<void> {
    if (this.hearings !== undefined) return;

    const generation = this.cacheGeneration;
    const hearings = await this.apiClient.hearings();
    if (generation !== this.cacheGeneration) {
      return this.populateHearings();
    }

    runInAction(() => {
      this.hearings = hearings;
    });
  }

  /**
   * Fetches one case profile by pseudonymized id, unless an earlier fetch
   * already cached it.
   *
   * @param pseudonymizedId - The pseudonymized id of the case to fetch.
   */
  async populateCaseDetail(pseudonymizedId: string): Promise<void> {
    if (this.caseDetailsByPseudonymizedId.has(pseudonymizedId)) return;

    const generation = this.cacheGeneration;
    const caseDetail = await this.apiClient.caseDetail(pseudonymizedId);
    if (generation !== this.cacheGeneration) {
      // See populateHearings. A stale write here would put the previous
      // tenant's case profile in the current tenant's cache.
      return this.populateCaseDetail(pseudonymizedId);
    }

    runInAction(() => {
      this.caseDetailsByPseudonymizedId.set(pseudonymizedId, caseDetail);
    });
  }

  /**
   * Fetches the facilities the residents list can filter to, unless an
   * earlier fetch already cached them.
   */
  async populateFacilities(): Promise<void> {
    if (this.facilities !== undefined) return;

    const generation = this.cacheGeneration;
    const facilities = await this.apiClient.facilities();
    if (generation !== this.cacheGeneration) {
      return this.populateFacilities();
    }

    runInAction(() => {
      this.facilities = facilities;
    });
  }

  /**
   * Fetches the residents of each of these facilities that an earlier fetch
   * has not already cached. A facility with no residents is cached as empty.
   *
   * @param facilityIds - The facilities whose residents to fetch.
   */
  async populateResidentsForFacilities(
    facilityIds: Array<string>,
  ): Promise<void> {
    const uncachedFacilityIds = facilityIds.filter(
      (facilityId) => !this.residentsByFacilityId.has(facilityId),
    );
    if (uncachedFacilityIds.length === 0) return;

    const generation = this.cacheGeneration;
    const residents =
      await this.apiClient.residentsInFacilities(uncachedFacilityIds);
    // Unlike populateHearings, this does not retry: the facility ids belong
    // to the previous tenant, and the cleared selection starts the new
    // tenant's fetches over.
    if (generation !== this.cacheGeneration) return;

    const residentsByFacilityId = groupBy(residents, "facilityId");
    runInAction(() => {
      uncachedFacilityIds.forEach((facilityId) => {
        this.residentsByFacilityId.set(
          facilityId,
          residentsByFacilityId[facilityId] ?? [],
        );
      });
    });
  }

  get apiClient(): ParoleAPI {
    const { currentTenantId } = this.rootStore.tenantStore;
    const hasRealData =
      isSupportedTenantId(currentTenantId) && !isOfflineMode() && !isDemoMode();
    return hasRealData
      ? new ParoleAPIClient(this)
      : new ParoleOfflineAPIClient(this);
  }

  get config(): ParoleConfig {
    const { currentTenantId, currentTenantConfig } = this.rootStore.tenantStore;
    if (!currentTenantConfig) {
      throw new Error(
        "ParoleStore.config accessed with no current tenant configured",
      );
    }
    if (!currentTenantConfig.paroleConfig) {
      throw new Error(
        `Tenant [${currentTenantId}] has no paroleConfig set. Add one in ` +
          `tenants/<STATE>.ts to enable the Parole board for this tenant.`,
      );
    }
    return currentTenantConfig.paroleConfig;
  }
}
