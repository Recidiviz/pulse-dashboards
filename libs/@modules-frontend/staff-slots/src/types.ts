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

import React from "react";

import type {
  ModuleName,
  ModuleRegistryRecordFor,
  ModuleUserInfo,
  TenantId,
} from "~module-registry";
import type { ModuleTrpcClient } from "~trpc-client-utils";

import { AdminPanelSlotSpec } from "./slots/adminPanel";

// Add new slots here to allow modules to register for them
export type StaffSlotSpecs = {
  adminPanel: AdminPanelSlotSpec;
};

export type SlotName = keyof StaffSlotSpecs;

export type StaffSlotsForModule<Module extends ModuleName> = {
  [S in SlotName]?: ModuleSlot<Module, StaffSlotSpecs[S]>;
};

export type StaffSlotRegistry = {
  [M in ModuleName]?: StaffSlotsForModule<M>;
};

export type ModuleHostContext = {
  tenantId?: TenantId;
  user: ModuleUserInfo;
};

export type ModuleComponentContext<Module extends ModuleName> = {
  querier: ModuleTrpcClient<Module>;
  tenantId?: TenantId;
  user: Omit<ModuleUserInfo, "featureVariants"> & {
    featureVariants: Partial<
      Record<
        ModuleRegistryRecordFor<Module>["featureVariants"][number],
        boolean
      >
    >;
  };
};

/** A component that receives its module's context along with the host's props. */
type ModuleComponent<
  Module extends ModuleName,
  ExtraProps = object,
> = React.ComponentType<ModuleComponentContext<Module> & ExtraProps>;

/**
 * A slot field that a module can give as a fixed value or compute from its context.
 * The registry calls any function it finds with the module context, so when T includes
 * a function type the module must always give a function that returns the value, even
 * one that ignores the context. For T = (count: number) => string, a module writes
 * ({ user }) => (count) => `${count} for ${user.email}` and the host receives the inner
 * function. The registry calls the outer function while the host renders, so it must
 * not call hooks; use a component key for anything that needs them.
 */
export type ModuleField<Module extends ModuleName, T> =
  Extract<T, (...args: never[]) => unknown> extends never
    ? T | ((context: ModuleComponentContext<Module>) => T)
    : (context: ModuleComponentContext<Module>) => T;

/**
 * Whether a slot key holds a component, which is true when its name starts with a
 * capital letter. isComponentEntry in createSlotRegistry applies the same test at runtime.
 */
type IsComponentKey<K> = K extends string
  ? K extends Uncapitalize<K>
    ? false
    : true
  : false;

/**
 * Returns the shape a module fills in for a slot. A spec is the shape the host receives:
 * each capitalized key holds a component type, and the module supplies a component that
 * also takes its module context; any other key holds a field's value type, which may be a
 * function the host calls with its own arguments. For example, the spec
 * { title: string; countLabel: (count: number) => string;
 * Component: React.ComponentType<{ tabId: string }> } asks the module for
 * { title: ModuleField<Module, string>;
 * countLabel: ModuleField<Module, (count: number) => string>;
 * Component: ModuleComponent<Module, { tabId: string }> }. A capitalized key whose spec
 * type is not a component resolves to an error message.
 */
export type ModuleSlot<Module extends ModuleName, Spec> = {
  [K in keyof Spec]: IsComponentKey<K> extends true
    ? NonNullable<Spec[K]> extends React.ComponentType<infer Props>
      ? ModuleComponent<Module, Props>
      : "A capitalized slot key's spec type must be a React.ComponentType"
    : ModuleField<Module, Spec[K]>;
};

/** Returns the keys of a slot spec that hold components. */
type ComponentKeyOf<Spec> = {
  [K in keyof Spec]: IsComponentKey<K> extends true ? K : never;
}[keyof Spec];

/**
 * Returns the type a module gives for a component key of a slot, which takes the props
 * the slot's spec declares for that key plus the module context. For example,
 * SlotComponent<"UserSettings", "adminPanel", "Component"> types the component that
 * UserSettings registers as its admin panel.
 */
export type SlotComponent<
  Module extends ModuleName,
  Slot extends SlotName,
  Key extends ComponentKeyOf<StaffSlotSpecs[Slot]>,
> = ModuleSlot<Module, StaffSlotSpecs[Slot]>[Key];
