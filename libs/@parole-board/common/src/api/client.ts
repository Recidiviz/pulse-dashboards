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

import type { QueryClient } from "@tanstack/react-query";
import { TRPCClientError, TRPCLink } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import type {
  DecorateRouterKeyable,
  TRPCOptionsProxy,
} from "@trpc/tanstack-react-query";

import type { RouterByModule } from "~@modules-server/trpc-types";

type CalendarRouter = RouterByModule["Calendar"];

type CalendarModuleQuerier = TRPCOptionsProxy<
  CalendarRouter,
  { keyPrefix: true }
>;

/** A proxy level's branches, without the pathKey and pathFilter every level has. */
type Branches<Level> = Exclude<
  keyof Level,
  keyof DecorateRouterKeyable<{ keyPrefix: true }>
>;
type CalendarState = Exclude<Branches<CalendarModuleQuerier>, "stub">;

/**
 * The React Query options proxy for any calendar the Calendar module serves,
 * in any state: a <state>.<calendar> branch of the module's querier, such as
 * usCo.paroleBoard, whose query keys start with the "Calendar" prefix. The
 * host passes the branch for its calendar; createFakeCalendarTrpc builds the
 * same shape.
 */
type CalendarQuerier = {
  [State in CalendarState]: CalendarModuleQuerier[State][Branches<
    CalendarModuleQuerier[State]
  >];
}[CalendarState];

/** The calendar API's React Query options proxy and cache. */
export interface CalendarTrpc {
  querier: CalendarQuerier;
  /**
   * The QueryClient the options proxy was built on. The hooks read the
   * ambient QueryClientProvider, which should hold this same client.
   */
  queryClient: QueryClient;
}

/**
 * A link that fails every request with message and never reaches the
 * network.
 */
export function failingLink(message: string): TRPCLink<CalendarRouter> {
  return () => () =>
    observable((observer) => {
      observer.error(new TRPCClientError(message));
    });
}
