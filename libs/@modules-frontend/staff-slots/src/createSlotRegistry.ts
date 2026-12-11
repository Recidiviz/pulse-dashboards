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

import { mapValues } from "lodash-es";
import React from "react";

import {
  getModuleRegistryRecord,
  isModuleEnabledForUser,
  type ModuleName,
} from "~module-registry";
import { getModuleTrpcQuerier } from "~trpc-client-utils";

import type {
  ModuleComponentContext,
  ModuleHostContext,
  SlotName,
  StaffSlotRegistry,
  StaffSlotSpecs,
} from "./types";

type SlotRegistration<S extends SlotName, M extends ModuleName> = {
  module: M;
} & StaffSlotSpecs[S];

type SlotRegistryOptions = {
  /** Returns the current user and tenant. Called during render, so it may be a hook. */
  useHostContext: () => ModuleHostContext;
  /**
   * Wraps each bound component, for example with observer so that it re-renders
   * when the observables read by useHostContext change.
   */
  wrapComponent?: <P extends object>(
    component: React.FunctionComponent<P>,
  ) => React.ComponentType<P>;
};

/**
 * Returns whether a slot entry holds a component, judged by its key as IsComponentKey in
 * types.ts does. ModuleSlot types every capitalized key as a component, so the key test
 * alone justifies narrowing the value.
 */
function isComponentEntry(
  key: string,
  value: unknown,
): value is React.ComponentType<object> {
  return value != null && key !== key.charAt(0).toLowerCase() + key.slice(1);
}

/** Returns the value of a slot field, calling it with context when the module gave a function. */
function resolveField<M extends ModuleName>(
  field: unknown,
  context: ModuleComponentContext<M>,
): unknown {
  return typeof field === "function" ? field(context) : field;
}

/**
 * Binds slot lookups to a host app's registry, which maps each module plugged into the
 * host to its frontend manifest.
 */
export function createSlotRegistry<R extends StaffSlotRegistry>(
  registry: R,
  { useHostContext, wrapComponent }: SlotRegistryOptions,
) {
  type RegisteredModule = Extract<keyof R, ModuleName>;
  const modules = Object.keys(registry) as RegisteredModule[];
  // Bound components are cached so they keep one identity across renders; a new
  // identity would make React remount the module's subtree and lose its state.
  const boundComponents = new Map<string, React.ComponentType<object>>();

  function buildContext<M extends ModuleName>(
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

  function getBoundComponent(
    module: RegisteredModule,
    slot: SlotName,
    key: string,
    Component: React.ComponentType<object>,
  ): React.ComponentType<object> {
    const cacheKey = `${module}.${slot}.${key}`;
    const cached = boundComponents.get(cacheKey);
    if (cached) return cached;

    function BoundComponent(props: object) {
      const context = buildContext(useHostContext(), module);
      // Context goes last so that host props cannot replace the module's user, querier or tenantId
      return context
        ? React.createElement(Component, { ...props, ...context })
        : null;
    }
    BoundComponent.displayName = `${module}.${slot}.${key}`;
    const bound = wrapComponent
      ? wrapComponent(BoundComponent)
      : BoundComponent;
    boundComponents.set(cacheKey, bound);
    return bound;
  }

  /**
   * Returns one registration per module that is enabled for the current user and
   * fills the slot, with fields resolved and components bound to the module's context.
   */
  function useSlotRegistrations<S extends SlotName>(
    slot: S,
  ): SlotRegistration<S, RegisteredModule>[] {
    const hostContext = useHostContext();
    return modules.flatMap((module) => {
      const context = buildContext(hostContext, module);
      const definition = registry[module]?.[slot];
      if (!context || !definition) return [];
      const bound = mapValues(definition, (value, key) =>
        isComponentEntry(key, value)
          ? getBoundComponent(module, slot, key, value)
          : resolveField(value, context),
      ) as StaffSlotSpecs[S];
      return [{ module, ...bound }];
    });
  }

  return { useSlotRegistrations };
}
