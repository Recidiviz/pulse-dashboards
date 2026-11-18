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
import type { FastifyRequest } from "fastify";

import { auth0Procedure } from "./init";

// Matches the StateCode header the staff app sends, such as "US_MI" or "US_DEMO".
const STATE_CODE_PATTERN = /^US_([A-Z]{2}|DEMO)$/;

/**
 * Returns the StateCode request header, or throws BAD_REQUEST when it is
 * missing or not an uppercase state code. The error never echoes the header,
 * since the caller controls it.
 */
function requireStateCodeHeader(req: FastifyRequest): string {
  // Fastify lowercases header names.
  const header = req.headers["statecode"];
  if (typeof header !== "string" || !STATE_CODE_PATTERN.test(header)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Missing or unsupported StateCode header",
    });
  }
  return header;
}

/**
 * A signed-in user acting in the state named by the StateCode header. A state
 * user's token must be for that state; a Recidiviz user may act in any state.
 * Handlers get ctx.stateCode and a ctx.user whose email is lowercased for audit
 * columns.
 */
export const stateScopedProcedure = auth0Procedure.use(
  async ({ ctx, next }) => {
    const { user } = ctx;
    if (!user) {
      // auth0Procedure already rejects this; the check narrows the type.
      throw new TRPCError({ code: "UNAUTHORIZED" });
    }
    const stateCode = requireStateCodeHeader(ctx.req);

    if (!user.isRecidivizUser && user.stateCode !== stateCode) {
      throw new TRPCError({ code: "FORBIDDEN" });
    }

    return next({
      ctx: {
        stateCode,
        user: {
          email: user.email.toLowerCase(),
          isRecidivizUser: user.isRecidivizUser,
          routes: user.routes,
        },
      },
    });
  },
);
