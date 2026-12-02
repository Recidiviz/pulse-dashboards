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

import { useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";

import type {
  ResidentDetailClient,
  ResidentSearchClient,
} from "~@time-calculation/common";
import { useModuleTrpcQuerier } from "~trpc-client-utils";

import type {
  UsNvResidentDetail,
  UsNvResidentSortKey,
  UsNvResidentSummary,
} from "./types";

/** What the Nevada pages read through. */
export type UsNvApiClient = ResidentSearchClient<
  UsNvResidentSortKey,
  UsNvResidentSummary
> &
  ResidentDetailClient<UsNvResidentDetail>;

/**
 * Returns the client the Nevada pages read from: the Time Calculation
 * module's usNv procedures, fetched through the app's query client so each
 * request goes out as a POST with the user's token and TenantId header.
 * The client stays the same across renders.
 */
export function useUsNvApiClient(): UsNvApiClient {
  const querier = useModuleTrpcQuerier("TimeCalculation");
  const queryClient = useQueryClient();
  return useMemo(
    () => ({
      searchResidents: (request) =>
        queryClient.fetchQuery(
          querier.usNv.searchResidents.queryOptions(request),
        ),
      getResident: (pseudonymizedId) =>
        queryClient.fetchQuery(
          querier.usNv.getResident.queryOptions({ pseudonymizedId }),
        ),
    }),
    [querier, queryClient],
  );
}
