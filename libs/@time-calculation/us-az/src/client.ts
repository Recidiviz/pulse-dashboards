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
import { isOfflineMode } from "~client-env-utils";

import { UsAzOfflineClient } from "./offline/UsAzOfflineClient";
import {
  UsAzResidentDetail,
  UsAzResidentSearchRequest,
  UsAzResidentSearchResponse,
} from "./types";

/** What the Arizona pages read through. */
export interface UsAzApiClient {
  /**
   * The page of residents matching request.
   *
   * @param request The query, sort, and page to serve.
   */
  searchResidents(
    request: UsAzResidentSearchRequest,
  ): Promise<UsAzResidentSearchResponse>;

  /**
   * The one resident with this pseudonymized ID, with when the data was
   * synced. Rejects when there is none.
   *
   * @param pseudonymizedId The resident's pseudonymized ID.
   */
  getResident(
    pseudonymizedId: string,
  ): Promise<ResidentDetailResponse<UsAzResidentDetail>>;
}

// TODO(OBT-57306): Replace with the Time Calculation module's client once its
// router has a resident search.
const noModuleData = () =>
  Promise.reject(
    new Error("The Time Calculation module has no resident data yet."),
  );

const noModuleClient: UsAzApiClient = {
  searchResidents: noModuleData,
  getResident: noModuleData,
};

/**
 * The client the Arizona pages read from: the bundled fixture in offline mode,
 * otherwise a client whose every request fails until the module serves
 * residents, so the pages show their error state rather than fixture data.
 */
export function createUsAzApiClient(): UsAzApiClient {
  return isOfflineMode() ? new UsAzOfflineClient() : noModuleClient;
}
