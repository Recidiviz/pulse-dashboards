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

import { getPrismaClient } from "~@modules/TimeCalculation/prisma";
import type { AuthUser } from "~@modules-server/trpc-base";
import { router } from "~@modules-server/trpc-base";

import {
  timeCalculationAccessProcedure,
  timeCalculationProcedure,
} from "./procedures";

vi.mock("~@modules/TimeCalculation/prisma", () => ({
  getPrismaClient: vi.fn(),
}));

// The vitest config resets mocks before each test, so the stand-in client is
// set here rather than in the mock factory.
beforeEach(() => {
  vi.mocked(getPrismaClient).mockImplementation(
    (stateCode) =>
      ({ stateCode }) as unknown as ReturnType<typeof getPrismaClient>,
  );
});

// All staff here are synthetic.

const azStaff: AuthUser = {
  email: "az.officer@example.com",
  isRecidivizUser: false,
  featureVariants: {},
  stateCode: "US_AZ",
  allowedTenants: ["US_AZ"],
  routes: { timeCalculation: true },
};

const nvStaff: AuthUser = {
  ...azStaff,
  email: "nv.officer@example.com",
  stateCode: "US_NV",
  allowedTenants: ["US_NV"],
};

const coStaff: AuthUser = {
  ...azStaff,
  email: "co.officer@example.com",
  stateCode: "US_CO",
  allowedTenants: ["US_CO"],
};

const recidivizStaff: AuthUser = {
  email: "staff@recidiviz.org",
  isRecidivizUser: true,
  featureVariants: {},
  stateCode: "RECIDIVIZ",
  allowedTenants: ["US_AZ", "US_NV"],
  routes: {},
};

/** A router with one procedure, so the base procedure can be called on its own. */
const testRouter = router({
  whoAmI: timeCalculationProcedure.query(({ ctx }) => ({
    tenantId: ctx.tenantId,
    email: ctx.user.email,
    requiredRoute: ctx.config.requiredRoute,
    prisma: ctx.prisma,
  })),
  accessOnly: timeCalculationAccessProcedure.query(({ ctx }) => ctx.tenantId),
});

/** A tRPC context for a request with the given token and TenantId header. */
function contextFor(user: AuthUser | undefined, stateCode?: string) {
  const headers: Record<string, string> = {};
  if (stateCode !== undefined) headers["tenantid"] = stateCode;
  return {
    req: { headers } as unknown as FastifyRequest,
    res: {} as FastifyReply,
    isAuth0Authorized: user !== undefined,
    user,
  };
}

function callerFor(user: AuthUser | undefined, stateCode?: string) {
  return testRouter.createCaller(contextFor(user, stateCode));
}

async function errorOf(call: Promise<unknown>): Promise<TRPCError> {
  try {
    await call;
  } catch (e) {
    if (e instanceof TRPCError) return e;
    throw e;
  }
  throw new Error("Expected the call to fail");
}

describe("timeCalculationProcedure", () => {
  it.each([
    ["an Arizona user", azStaff, "US_AZ"],
    ["a Nevada user", nvStaff, "US_NV"],
  ])(
    "lets %s with the route act in their state",
    async (_label, user, state) => {
      expect(await callerFor(user, state).whoAmI()).toEqual({
        tenantId: state,
        email: user.email,
        requiredRoute: "timeCalculation",
        prisma: { stateCode: state },
      });
    },
  );

  it("lets a Recidiviz user act in any served state without the route", async () => {
    expect(await callerFor(recidivizStaff, "US_NV").whoAmI()).toMatchObject({
      tenantId: "US_NV",
      prisma: { stateCode: "US_NV" },
    });
  });

  it.each([
    ["no routes", {}],
    ["the route set to false", { timeCalculation: false }],
    ["only another route", { workflowsFacilities: true }],
  ])("refuses a state user with %s", async (_label, routes) => {
    expect(
      await errorOf(callerFor({ ...azStaff, routes }, "US_AZ").whoAmI()),
    ).toMatchObject({
      code: "FORBIDDEN",
      message: "Time Calculation access required",
    });
  });

  it("refuses a state the registry does not enable, even for a Recidiviz user", async () => {
    expect(
      await errorOf(callerFor(recidivizStaff, "US_CO").whoAmI()),
    ).toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("refuses a state user acting in another state before any module check", async () => {
    expect(await errorOf(callerFor(coStaff, "US_AZ").whoAmI())).toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("refuses a request without a TenantId header", async () => {
    expect(await errorOf(callerFor(azStaff).whoAmI())).toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("refuses a request without a token", async () => {
    expect(await errorOf(callerFor(undefined, "US_AZ").whoAmI())).toMatchObject(
      {
        code: "UNAUTHORIZED",
      },
    );
  });

  it("checks access without opening the database for the access-only procedure", async () => {
    expect(await callerFor(nvStaff, "US_NV").accessOnly()).toBe("US_NV");
    expect(getPrismaClient).not.toHaveBeenCalled();
  });

  it("refuses the access-only procedure without the route", async () => {
    expect(
      await errorOf(
        callerFor({ ...nvStaff, routes: {} }, "US_NV").accessOnly(),
      ),
    ).toMatchObject({ code: "FORBIDDEN" });
  });
});
