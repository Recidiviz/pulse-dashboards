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

import { getModuleRegistryRecord, ModuleName } from "~module-registry";
import { procedurePlugin } from "~server-setup-plugin";

import { t } from "./init";
import {
  addSentryProcedureMetricsMiddleware,
  enforceAuth0Middleware,
  protectedModuleRouteMiddleware,
} from "./middleware";
import { ModuleProcedureMetadata } from "./types";

const plugin = procedurePlugin();

export const baseProcedure = t.procedure
  .concat(plugin)
  .use(addSentryProcedureMetricsMiddleware);

export const auth0Procedure = baseProcedure.use(enforceAuth0Middleware);

export function getModuleProcedures(moduleName: ModuleName) {
  const moduleRecord = getModuleRegistryRecord(moduleName);
  const moduleMeta: ModuleProcedureMetadata = {
    moduleName,
    enabledTenants: moduleRecord.enabledTenants,
    featureVariants: moduleRecord.featureVariants,
    gatingFeatureVariant: moduleRecord.gatingFeatureVariant,
  };

  const publicProcedure = baseProcedure.meta(moduleMeta);

  return {
    publicProcedure,
    protectedProcedure: publicProcedure.use(protectedModuleRouteMiddleware),
  };
}
