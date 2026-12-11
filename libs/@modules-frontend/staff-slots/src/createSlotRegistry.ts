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
  getModuleRegistryRecord,
  isModuleEnabledForUser,
  type ModuleName,
} from "~module-registry";
import { getModuleTrpcQuerier } from "~trpc-client-utils";

import type {
  ModuleComponentContext,
  ModuleHostContext,
  SlotDefinition,
  SlotName,
  StaffSlotRegistry,
  StaffSlotsForModule,
} from "./types";

type SlotRegistration<S extends SlotName, M extends ModuleName> = {
  [K in M]: {
    module: K;
    definition: SlotDefinition<S, K>;
    context: ModuleComponentContext<K>;
  };
}[M];

/**
 * Binds slot lookups to a host app's registry, which maps each module plugged into the
 * host to its frontend manifest.
 */
export function createSlotRegistry<R extends StaffSlotRegistry>(registry: R) {
  type RegisteredModule = Extract<keyof R, ModuleName>;
  // Indexing the mapped type keeps each module's manifest tied to its name, which R[M] does not
  const typedRegistry: StaffSlotRegistry = registry;

  function buildContext<M extends RegisteredModule>(
    { user, tenantId }: ModuleHostContext,
    module: M,
  ): ModuleComponentContext<M> | undefined {
    if (!isModuleEnabledForUser(module, user, tenantId)) return undefined;
    const record = getModuleRegistryRecord(module);
    const featureVariants = Object.fromEntries(
      record.featureVariants
        .filter((fv) => fv in user.featureVariants)
        .map((fv) => [fv, !!user.featureVariants[fv]]),
    ) as ModuleComponentContext<M>["user"]["featureVariants"];
    return {
      user: { ...user, featureVariants },
      tenantId,
      querier: getModuleTrpcQuerier(module),
    };
  }

  function getSlotRegistrations<S extends SlotName, OutShape>(
    slot: S,
    info: ModuleHostContext,
    mapper: <M extends RegisteredModule>(
      registration: SlotRegistration<S, M>,
    ) => OutShape,
  ): OutShape[] {
    const registrations = (Object.keys(registry) as RegisteredModule[]).flatMap(
      <M extends RegisteredModule>(module: M): SlotRegistration<S, M>[] => {
        const context = buildContext(info, module);
        if (!context) return [];
        const manifest: StaffSlotsForModule<M> | undefined =
          typedRegistry[module];
        const definition = manifest?.[slot];
        return definition ? [{ module, definition, context }] : [];
      },
    );
    return registrations.map(mapper);
  }

  return { getSlotRegistrations };
}
