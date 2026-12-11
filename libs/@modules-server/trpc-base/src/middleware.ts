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

import * as Sentry from "@sentry/node";
import { TRPCError } from "@trpc/server";
import { cloneDeep, pick } from "lodash-es";

import { isModuleEnabledForUser, TenantId } from "~module-registry";

import { t } from "./init";

export const addSentryProcedureMetricsMiddleware = t.middleware((opts) => {
  const { meta, next } = opts;

  if (meta !== undefined) {
    Sentry.setAttribute("module", meta.moduleName);
    Sentry.setTag("module", meta.moduleName);
  }

  Sentry.setAttribute("procedure", opts.path);
  Sentry.metrics.count("procedure_called", 1);

  const start = Date.now();

  const result = next();

  const latencyMs = Date.now() - start;
  Sentry.metrics.distribution("latency", latencyMs, { unit: "millisecond" });

  return result;
});

export const enforceAuth0Middleware = t.middleware(async (opts) => {
  const { isAuth0Authorized, user } = opts.ctx;

  if (!isAuth0Authorized || !user) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }

  return opts.next({
    ctx: {
      user,
    },
  });
});

// Blocks users who cannot use the module in the tenant named by the request header
const enforceModuleAccessMiddleware = enforceAuth0Middleware.unstable_pipe(
  (opts) => {
    const {
      meta,
      next,
      ctx: { user, tenantId },
    } = opts;
    if (meta === undefined) throw new Error("Fix this procedure definition");

    // TODO: chase the tenantId type back to where it's set
    if (!isModuleEnabledForUser(meta.moduleName, user, tenantId as TenantId)) {
      throw new TRPCError({ code: "FORBIDDEN" });
    }

    // Recidiviz-only modules run as the RECIDIVIZ tenant, whatever state the header names
    // @ts-expect-error checking for inclusion
    if (user.isRecidivizUser && meta.enabledTenants.includes("RECIDIVIZ")) {
      return next({
        ctx: {
          tenantId: "RECIDIVIZ",
        },
      });
    }

    return next();
  },
);

export const protectedModuleRouteMiddleware =
  enforceModuleAccessMiddleware.unstable_pipe((opts) => {
    // Only pass along feature variants declared in the ModuleRegistry
    const {
      next,
      meta,
      ctx: { user },
    } = opts;

    if (meta === undefined) throw new Error("Fix this procedure definition");

    const filteredFeatureVariants = pick(
      user.featureVariants,
      meta.featureVariants,
    );

    const updatedUser = cloneDeep(user);
    updatedUser.featureVariants = filteredFeatureVariants;

    return next({
      ctx: {
        user: updatedUser,
      },
    });
  });
