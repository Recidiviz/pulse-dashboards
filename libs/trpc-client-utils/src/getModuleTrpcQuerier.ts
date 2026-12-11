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

import type {
  AppRouter,
  ModuleWithRouter,
  RouterByModule,
} from "~@modules-server/trpc-types";
import type { ModuleName } from "~module-registry";

import { subrouteScopedLink } from "./subrouteScopedLink";

const LOCAL_URL = "http://localhost:3022";

type ModuleTrpcSettings = {
  url: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tokenStore: { getToken?: () => Promise<any> | undefined };
  queryClient: QueryClient;
  getCurrentTenantId?: () => string | undefined;
};

type ModuleRouter = TRPCBuiltRouter<
  AppRouter["_def"]["_config"]["$types"], // router config should be common
  Record<never, never> // but the procedures can be anything
>;

type RouterForModule = RouterByModule &
  Record<Exclude<ModuleName, ModuleWithRouter>, ModuleRouter>; // Modules without routers get empty clients

type BackendLocation = "local" | "deployed";
/**
 * Tags a querier with the module it was created for. Routers with the same shape would
 * otherwise produce interchangeable querier types, even though each querier sends its
 * requests to its own module's routes. Type-only; no such property exists at runtime.
 */
declare const moduleBrand: unique symbol;

export type ModuleTrpcClient<Module extends ModuleName> = TRPCOptionsProxy<
  RouterForModule[Module],
  { keyPrefix: true }
> & { readonly [moduleBrand]?: Module };

// Store settings and previously generated clients
// This factory is a singleton per app, so we only need once global instance of these as well
let SETTINGS: ModuleTrpcSettings;
const MODULE_CLIENTS: {
  [Module in ModuleName]?: Partial<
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
export function moduleQueryKey(moduleName: ModuleName): [[ModuleName]] {
  return [[moduleName]];
}

export function getModuleTrpcQuerier<Module extends ModuleName>(
  moduleName: Module,
  useLocalInstance = false,
): ModuleTrpcClient<Module> {
  if (SETTINGS === undefined) {
    throw new Error(
      "Settings uninitialized. Call initModuleTrpcClients() first.",
    );
  }

  const { url, tokenStore, queryClient, getCurrentTenantId } = SETTINGS;
  const location = useLocalInstance ? "local" : "deployed";

  if (MODULE_CLIENTS[moduleName]?.[location])
    return MODULE_CLIENTS[moduleName][location];

  const baseClient = createTRPCClient<RouterForModule[Module]>({
    links: [
      subrouteScopedLink(moduleName),
      httpBatchLink<ModuleRouter>({
        url: useLocalInstance ? LOCAL_URL : url,
        transformer: superjson,
        // POST keeps query input, such as resident ids, out of URLs and logs
        methodOverride: "POST",
        async headers() {
          const currentTenantId = getCurrentTenantId?.();
          return {
            Authorization: `Bearer ${await tokenStore.getToken?.()}`,
            ...(currentTenantId ? { TenantId: currentTenantId } : {}),
          };
        },
      }),
    ],
  });

  const proxyClient: ModuleTrpcClient<Module> = createTRPCOptionsProxy<
    RouterForModule[Module],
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
