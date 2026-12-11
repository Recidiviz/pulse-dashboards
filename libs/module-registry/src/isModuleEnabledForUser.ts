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

import { getModuleRegistryRecord, type ModuleName } from "./registry";
import type { ModuleUserInfo, TenantId } from "./types";

/**
 * Returns whether user can use a module: the module must be enabled for the user's tenant,
 * and the user must have its gating feature variant.
 */
export function isModuleEnabledForUser(
  module: ModuleName,
  user: ModuleUserInfo,
  tenantId?: TenantId,
): boolean {
  const record = getModuleRegistryRecord(module);
  const enabledTenants: readonly string[] = record.enabledTenants;

  // RECIDIVIZ is never the current tenant, so Recidiviz-only modules match on the user
  const tenantAllowed =
    (user.isRecidivizUser && enabledTenants.includes("RECIDIVIZ")) ||
    (tenantId !== undefined &&
      enabledTenants.includes(tenantId) &&
      user.allowedTenants.includes(tenantId));

  const { gatingFeatureVariant } = record;
  const featureVariantAllowed =
    !gatingFeatureVariant || !!user.featureVariants[gatingFeatureVariant];

  return tenantAllowed && featureVariantAllowed;
}
