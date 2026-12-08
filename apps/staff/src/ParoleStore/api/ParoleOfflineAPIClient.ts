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
  ParoleCase,
  paroleCasesFixtureByState,
  paroleFacilitiesFixtureByState,
  ParoleFacility,
  ParoleFixtureStateCode,
  ParoleHearing,
  paroleHearingsFixtureByState,
  ParoleResident,
  paroleResidentsFixtureByState,
} from "~datatypes";

import { ParoleStore } from "../ParoleStore";
import { ParoleAPI } from "./interface";
import { ParoleCaseNotFoundError } from "./ParoleCaseNotFoundError";

export class ParoleOfflineAPIClient implements ParoleAPI {
  constructor(public readonly paroleStore: ParoleStore) {}

  // Docket varies by tenant, not just conduct classification scheme --
  // US_CO's carries anonymized records that US_ID's does not (see
  // CO_HEARINGS/CO_ANONYMIZED_CASE_PROFILES in fixture.ts).
  async hearings(): Promise<Array<ParoleHearing>> {
    return paroleHearingsFixtureByState[this.fixtureStateCode].map(
      (hearing) => ({
        ...hearing,
        recordId: this.recordIdFor(hearing.displayId),
      }),
    );
  }

  async facilities(): Promise<Array<ParoleFacility>> {
    return paroleFacilitiesFixtureByState[this.fixtureStateCode];
  }

  async residentsInFacilities(
    facilityIds: Array<string>,
  ): Promise<Array<ParoleResident>> {
    return paroleResidentsFixtureByState[this.fixtureStateCode].filter(
      (resident) => facilityIds.includes(resident.facilityId),
    );
  }

  async caseDetail(pseudonymizedId: string): Promise<ParoleCase> {
    const caseDetail = this.casesFixture[pseudonymizedId];
    if (!caseDetail) throw new ParoleCaseNotFoundError();
    return { ...caseDetail, recordId: this.recordIdFor(caseDetail.displayId) };
  }

  /**
   * Returns a resident's record id the way the residents collection keys a
   * record, which is also how the offline PHI report fixture is keyed.
   */
  private recordIdFor(displayId: string): string {
    return `${this.fixtureStateCode.toLowerCase()}_${displayId}`;
  }

  // Serves each Parole-enabled tenant its own conduct classification scheme
  // (see fixture.ts's ParoleFixtureStateCode) so `nx offline staff` can be
  // used to visually check both US_CO's and US_ID's config.
  private get casesFixture(): Record<string, ParoleCase> {
    return paroleCasesFixtureByState[this.fixtureStateCode];
  }

  /** The current tenant. Throws when it has no Parole fixture data. */
  private get fixtureStateCode(): ParoleFixtureStateCode {
    const { currentTenantId } = this.paroleStore.rootStore.tenantStore;
    if (!this.isParoleFixtureStateCode(currentTenantId)) {
      throw new Error(
        `No Parole fixture data for tenant [${currentTenantId}]. Add one ` +
          "in libs/datatypes/src/parole/fixture.ts.",
      );
    }
    return currentTenantId;
  }

  private isParoleFixtureStateCode(
    tenantId: string | undefined,
  ): tenantId is ParoleFixtureStateCode {
    return tenantId === "US_CO" || tenantId === "US_ID";
  }
}
