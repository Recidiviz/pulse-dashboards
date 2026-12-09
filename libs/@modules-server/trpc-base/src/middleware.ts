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

// middleware to check that header is an allowed tenant and that user matches header or is allowed to access it
const enforceTenantIdGatingMiddleware = enforceAuth0Middleware.unstable_pipe(
  (opts) => {
    const {
      meta,
      next,
      ctx: { user, tenantId },
    } = opts;
    if (meta === undefined) throw new Error("Fix this procedure definition");

    // Recidiviz is never an active tenant, so special-case its check against enabledTenants
    // @ts-expect-error checking for inclusion
    if (user.isRecidivizUser && meta.enabledTenants.includes("RECIDIVIZ")) {
      return next({
        ctx: {
          tenantId: "RECIDIVIZ",
        },
      });
    }

    // Block access if the module does not support this tenant
    // @ts-expect-error checking for inclusion
    if (!meta.enabledTenants.includes(tenantId)) {
      throw new TRPCError({ code: "FORBIDDEN" });
    }

    // Block access if the requesting user does not have access to the requested tenant
    // @ts-expect-error checking for inclusion
    if (!user.allowedTenants.includes(tenantId)) {
      throw new TRPCError({ code: "FORBIDDEN" });
    }

    return next();
  },
);

const enforceGatingFeatureVariantMiddleware =
  enforceTenantIdGatingMiddleware.unstable_pipe((opts) => {
    const {
      meta,
      next,
      ctx: { user },
    } = opts;
    if (meta === undefined) throw new Error("Fix this procedure definition");

    const { gatingFeatureVariant } = meta;

    if (gatingFeatureVariant && !user.featureVariants[gatingFeatureVariant]) {
      throw new TRPCError({ code: "FORBIDDEN" });
    }

    return next();
  });

export const protectedModuleRouteMiddleware =
  enforceGatingFeatureVariantMiddleware.unstable_pipe((opts) => {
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
