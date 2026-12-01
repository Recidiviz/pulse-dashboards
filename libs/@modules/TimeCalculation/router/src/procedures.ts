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

import { getPrismaClient } from "~@modules/TimeCalculation/prisma";
import {
  getModuleProcedures,
  resolveHasRouteAccess,
} from "~@modules-server/trpc-base";

import { getStateConfig } from "./states";

const { protectedProcedure } = getModuleProcedures("TimeCalculation");

/**
 * A user acting in a state the module serves, with the state's required route
 * unless they're a Recidiviz user. Procedures that don't read the state's
 * database build on this one, so they work before that database exists.
 */
export const timeCalculationAccessProcedure = protectedProcedure.use(
  async ({ ctx, next }) => {
    const config = getStateConfig(ctx.tenantId);
    if (!config) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Time Calculation is not available in this state",
      });
    }
    if (
      !ctx.user.isRecidivizUser &&
      !resolveHasRouteAccess(ctx.user.routes, config.requiredRoute)
    ) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Time Calculation access required",
      });
    }
    return next({ ctx: { config } });
  },
);

/**
 * timeCalculationAccessProcedure with the state's database open as
 * ctx.prisma. Every access check runs before the database is opened.
 */
export const timeCalculationProcedure = timeCalculationAccessProcedure.use(
  async ({ ctx, next }) =>
    next({ ctx: { prisma: getPrismaClient(ctx.tenantId) } }),
);
