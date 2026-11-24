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

import type { ModuleNames, ModuleRegistryRecord } from "./types";

const moduleRegistry = [
  {
    moduleName: "UserSettings",
    description:
      "Manages user setting and preferences to persist across sessions",
    enabledTenants: ["RECIDIVIZ"],
    featureVariants: [],
  },
  {
    moduleName: "UsTnReclassification",
    description: "US_TN-specific module for tracking reclassification reports",
    enabledTenants: ["US_TN"],
    featureVariants: [],
  },
  {
    moduleName: "Calendar",
    description:
      "A general-purpose module for displaying and editing calendar entries",
    enabledTenants: ["US_CO"],
    featureVariants: [],
  },
  {
    moduleName: "TimeCalculation",
    description:
      "Serves each state's sentence time calculations to its Time Calc pages",
    enabledTenants: ["US_AZ", "US_NV"],
    featureVariants: [],
  },
  {
    moduleName: "Classification",
    description:
      "A general-purpose module for tracking classification outcomes",
    enabledTenants: ["US_MI"],
    featureVariants: [],
  },
] as const satisfies ModuleRegistryRecord[];

export type ModuleName = ModuleNames<typeof moduleRegistry>;

const registryByName = Object.fromEntries(
  moduleRegistry.map((r) => [r.moduleName, r]),
);

export function getModuleRegistryRecord(
  module: ModuleName,
): ModuleRegistryRecord {
  return registryByName[module];
}
