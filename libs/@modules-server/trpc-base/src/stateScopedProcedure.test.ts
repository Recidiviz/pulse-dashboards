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
import type { FastifyReply, FastifyRequest } from "fastify";

import { router } from "./init";
import { stateScopedProcedure } from "./stateScopedProcedure";
import type { AuthUser, Context } from "./types";

const testRouter = router({
  scoped: stateScopedProcedure.query(({ ctx }) => ({
    stateCode: ctx.stateCode,
    user: ctx.user,
  })),
});

const miUser: AuthUser = {
  email: "MI.Staff@example.com",
  isRecidivizUser: false,
  featureVariants: {},
  stateCode: "US_MI",
  routes: { workflowsFacilities: true },
};

const recidivizUser: AuthUser = {
  email: "recidiviz-user@example.com",
  isRecidivizUser: true,
  featureVariants: {},
  stateCode: "RECIDIVIZ",
  routes: {},
};

function callerFor(user: AuthUser | undefined, stateCodeHeader?: string) {
  const headers: Record<string, string> = {};
  if (stateCodeHeader !== undefined) headers["statecode"] = stateCodeHeader;
  const ctx: Context = {
    req: { headers } as unknown as FastifyRequest,
    res: {} as FastifyReply,
    isAuth0Authorized: user !== undefined,
    user,
  };
  return testRouter.createCaller(ctx);
}

async function errorOf(call: Promise<unknown>): Promise<TRPCError> {
  try {
    await call;
  } catch (e) {
    if (e instanceof TRPCError) return e;
  }
  throw new Error("Expected the call to fail with a TRPCError");
}

describe("stateScopedProcedure", () => {
  it("passes a state user acting in their own state", async () => {
    expect(await callerFor(miUser, "US_MI").scoped()).toEqual({
      stateCode: "US_MI",
      user: {
        email: "mi.staff@example.com",
        isRecidivizUser: false,
        routes: { workflowsFacilities: true },
      },
    });
  });

  it("refuses a state user acting in another state", async () => {
    const error = await errorOf(callerFor(miUser, "US_TN").scoped());

    expect(error.code).toBe("FORBIDDEN");
  });

  it.each(["US_MI", "US_TN", "US_DEMO"])(
    "passes a Recidiviz user acting in %s",
    async (stateCode) => {
      expect(
        (await callerFor(recidivizUser, stateCode).scoped()).stateCode,
      ).toBe(stateCode);
    },
  );

  it.each([
    ["state", "missing", miUser, undefined],
    ["state", "lowercase", miUser, "us_mi"],
    ["state", "malformed", miUser, "US_MI<script>"],
    ["Recidiviz", "missing", recidivizUser, undefined],
    ["Recidiviz", "lowercase", recidivizUser, "us_mi"],
    ["Recidiviz", "malformed", recidivizUser, "US_MI<script>"],
  ])(
    "rejects a %s user with a %s StateCode header without repeating it",
    async (_userLabel, _headerLabel, user, header) => {
      const error = await errorOf(callerFor(user, header).scoped());

      expect({ code: error.code, message: error.message }).toEqual({
        code: "BAD_REQUEST",
        message: "Missing or unsupported StateCode header",
      });
    },
  );

  it("rejects a caller with no verified token", async () => {
    const error = await errorOf(callerFor(undefined, "US_MI").scoped());

    expect(error.code).toBe("UNAUTHORIZED");
  });
});
