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
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import type { TRPCBuiltRouter } from "@trpc/server";
import {
  createTRPCOptionsProxy,
  type TRPCOptionsProxy,
} from "@trpc/tanstack-react-query";
import superjson from "superjson";

import type { AppRouter, RouterByModule } from "~@modules-server/trpc-types";

import { subrouteScopedLink } from "./subrouteScopedLink";

const LOCAL_URL = "http://localhost:3022";

type ModuleTrpcSettings = {
  url: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tokenStore: { getToken?: () => Promise<any> | undefined };
  queryClient: QueryClient;
  // Read before each request; state-scoped modules reject requests without it
  getStateCode?: () => string | undefined;
};

type ModuleRouter = TRPCBuiltRouter<
  AppRouter["_def"]["_config"]["$types"], // router config should be common
  Record<never, never> // but the procedures can be anything
>;

type ModuleWithRouter = keyof RouterByModule;
type BackendLocation = "local" | "deployed";
type ModuleTrpcClient<Module extends ModuleWithRouter> = TRPCOptionsProxy<
  RouterByModule[Module],
  { keyPrefix: true }
>;

// Store settings and previously generated clients
// This factory is a singleton per app, so we only need once global instance of these as well
let SETTINGS: ModuleTrpcSettings;
const MODULE_CLIENTS: {
  [Module in ModuleWithRouter]?: Partial<
    Record<BackendLocation, ModuleTrpcClient<Module>>
  >;
} = {};

export function initModuleTrpcClients(settings: ModuleTrpcSettings) {
  SETTINGS = settings;
}

/**
 * Key prefix of every query in a module, equal to its querier's pathKey(),
 * available without creating a client.
 */
export function moduleQueryKey(
  moduleName: ModuleWithRouter,
): [[ModuleWithRouter]] {
  return [[moduleName]];
}

export function useModuleTrpcQuerier<Module extends ModuleWithRouter>(
  moduleName: Module,
  useLocalInstance = false,
): ModuleTrpcClient<Module> {
  if (SETTINGS === undefined) {
    throw new Error(
      "Settings uninitialized. Call initModuleTrpcClients() first.",
    );
  }

  const { url, tokenStore, queryClient, getStateCode } = SETTINGS;
  const location = useLocalInstance ? "local" : "deployed";

  if (MODULE_CLIENTS[moduleName]?.[location])
    return MODULE_CLIENTS[moduleName][location];

  const baseClient = createTRPCClient<RouterByModule[Module]>({
    links: [
      subrouteScopedLink(moduleName),
      httpBatchLink<ModuleRouter>({
        url: useLocalInstance ? LOCAL_URL : url,
        transformer: superjson,
        // POST keeps query input, such as resident ids, out of URLs and logs
        methodOverride: "POST",
        async headers() {
          const stateCode = getStateCode?.();
          return {
            Authorization: `Bearer ${await tokenStore.getToken?.()}`,
            ...(stateCode ? { StateCode: stateCode } : {}),
          };
        },
      }),
    ],
  });

  const proxyClient = createTRPCOptionsProxy<
    RouterByModule[Module],
    { keyPrefix: true }
  >({
    client: baseClient,
    queryClient,
    keyPrefix: moduleName,
  });

  if (MODULE_CLIENTS[moduleName] === undefined) MODULE_CLIENTS[moduleName] = {};

  MODULE_CLIENTS[moduleName][location] = proxyClient;

  return proxyClient;
}
