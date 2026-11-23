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

import { TRPCError } from "@trpc/server";

import { getPrismaClient } from "~@modules/Classification/prisma";
import {
  getModuleProcedures,
  resolveHasRouteAccess,
} from "~@modules-server/trpc-base";

import { getStateConfig } from "./states";

const { protectedProcedure } = getModuleProcedures("Classification");
/**
 * Whether Recidiviz users may save forms. Saved forms are exported to ingest,
 * so only staging and local servers set CLASSIFICATION_ALLOW_RECIDIVIZ_WRITES.
 */
function allowsRecidivizWrites(): boolean {
  return process.env["CLASSIFICATION_ALLOW_RECIDIVIZ_WRITES"] === "true";
}

/**
 * A user acting in a state the module serves, with the state's required route
 * unless they're a Recidiviz user, who may only write where the server allows
 * it. Every check runs before ctx.prisma, that state's database, is opened.
 */
export const classificationProcedure = protectedProcedure.use(
  async ({ ctx, type, next }) => {
    const config = getStateConfig(ctx.tenantId);
    if (!config) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Classification is not available in this state",
      });
    }
    if (
      !ctx.user.isRecidivizUser &&
      !resolveHasRouteAccess(ctx.user.routes, config.requiredRoute)
    ) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Classification access required",
      });
    }
    if (
      type === "mutation" &&
      ctx.user.isRecidivizUser &&
      !allowsRecidivizWrites()
    ) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Recidiviz users can't save classifications here",
      });
    }
    return next({
      ctx: { config, prisma: getPrismaClient(ctx.tenantId) },
    });
  },
);
