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

import type {
  ResidentDetailResponse,
  ResidentSearchRequest,
  ResidentSearchResponse,
} from "./residents.schema";

/** Anything the resident list or a resident's page shows. */
export type ResidentRecord = { pseudonymizedId: string };

/**
 * Where one state's residents come from: the rows its list shows, and
 * everything its resident page shows for one resident.
 */
export interface ResidentSource<
  TSortKey extends string,
  TSummary extends ResidentRecord,
  TDetail extends ResidentRecord,
> {
  /** The page of residents matching request, sorted. */
  searchResidents(
    request: ResidentSearchRequest<TSortKey>,
  ): Promise<ResidentSearchResponse<TSummary>>;

  /** The resident with pseudonymizedId, or undefined when there is none. */
  getResident(
    pseudonymizedId: string,
  ): Promise<ResidentDetailResponse<TDetail> | undefined>;
}
