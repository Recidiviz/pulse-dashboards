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

import { AdminPanelSlot } from "./slots/adminPanel";

// Add new slots here to allow modules to register for them
export type StaffSlotsForModule<Module extends ModuleName> = {
  adminPanel?: AdminPanelSlot<Module>;
};

export type SlotName = keyof StaffSlotsForModule<ModuleName>;

export type StaffSlotRegistry = {
  [M in ModuleName]?: StaffSlotsForModule<M>;
};

export type SlotDefinition<
  S extends SlotName,
  M extends ModuleName,
> = NonNullable<StaffSlotsForModule<M>[S]>;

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

export type ModuleComponent<
  Module extends ModuleName,
  ExtraProps = object,
> = React.ComponentType<ModuleComponentContext<Module> & ExtraProps>;
