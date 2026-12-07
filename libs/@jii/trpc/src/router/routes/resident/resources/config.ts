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

export type ResourceApiParams = {
  origin: string;
  // The Resource API's two-letter state code, e.g. "NY" for US_NYC
  apiStateCode: string;
  // The state's residents see no addresses, phone numbers, or websites, only city-level locations
  hideContactDetails?: boolean;
};

// Maps state codes to Resource API params.
export const RESOURCES_CONFIG: Record<string, ResourceApiParams> = {
  US_NYC: { origin: "NYC_CONNECTIONS", apiStateCode: "NY" },
  US_MA: { origin: "CURATED", apiStateCode: "MA" },
  US_ID: { origin: "CURATED", apiStateCode: "ID", hideContactDetails: true },
};
