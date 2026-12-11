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

import type { CreateFastifyContextOptions } from "@trpc/server/adapters/fastify";

import { ModuleUserInfo, TenantId } from "~module-registry";
import { verifyAuth0Token } from "~server-setup-plugin";

import { activeFeatureVariants } from "./featureVariants";
import { requireStateCodeHeader } from "./requireTenantIdHeader";
import type { Auth0User, ModuleProcedureContext } from "./types";

export function formatAndVerifyUser(
  user: Auth0User,
  tenantId: string,
): ModuleUserInfo | undefined {
  const {
    stateCode: userStateLower,
    allowedStates = [],
    featureVariants,
    routes = {},
  } = user["https://dashboard.recidiviz.org/app_metadata"];
  const email = user["https://dashboard.recidiviz.org/email_address"];
  const userState = userStateLower.toUpperCase() as Uppercase<TenantId>;
  const isRecidivizUser = userState === "RECIDIVIZ";

  if (!email) return;

  return {
    email,
    isRecidivizUser,
    allowedTenants: isRecidivizUser
      ? ["RECIDIVIZ", ...allowedStates]
      : [userState],
    featureVariants: activeFeatureVariants(featureVariants, tenantId),
    stateCode: userState,
    routes,
  };
}

export async function createContext(
  opts: CreateFastifyContextOptions,
): Promise<ModuleProcedureContext> {
  const { req, res } = opts;

  // Every call, public ones included, is for one tenant
  const tenantId = requireStateCodeHeader(req);

  const auth0User = (await verifyAuth0Token(opts)) as Auth0User | undefined;
  const authUser = auth0User && formatAndVerifyUser(auth0User, tenantId);

  if (!authUser)
    return {
      req,
      res,
      tenantId,
      isAuth0Authorized: false,
    };

  return { req, res, tenantId, isAuth0Authorized: true, user: authUser };
}
