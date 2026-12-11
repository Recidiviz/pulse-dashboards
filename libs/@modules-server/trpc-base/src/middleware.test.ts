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
import { FastifyReply, FastifyRequest } from "fastify";
import sentryTestkit from "sentry-testkit";
import { beforeAll } from "vitest";

import { protectedModuleRouteMiddleware } from "~@modules-server/trpc-base/middleware";
import { baseProcedure } from "~@modules-server/trpc-base/procedures";
import type { ModuleProcedureContext } from "~@modules-server/trpc-base/types";
import type {
  ModuleName,
  ModuleRegistryRecord,
  ModuleUserInfo,
} from "~module-registry";

import { router } from "./init";

// The mocked registry serves these access rules for made-up module names
const accessRules = vi.hoisted(
  () =>
    ({
      TestModuleMi: { enabledTenants: ["US_MI"] },
      TestModuleTn: {
        enabledTenants: ["US_TN"],
        gatingFeatureVariant: "gatingFV_TN",
      },
      TestModuleCo: { enabledTenants: ["US_CO"] },
      TestModuleRecidiviz: { enabledTenants: ["RECIDIVIZ"] },
      SentryModuleName: { enabledTenants: ["RECIDIVIZ"] },
    }) satisfies Record<
      string,
      Pick<ModuleRegistryRecord, "enabledTenants" | "gatingFeatureVariant">
    >,
);

vi.mock("../../../module-registry/src/registry", () => ({
  getModuleRegistryRecord: (module: keyof typeof accessRules) =>
    accessRules[module],
}));

const { testkit, sentryTransport } = sentryTestkit();

const testRouter = router({
  miProtected: baseProcedure
    .use(protectedModuleRouteMiddleware)
    .meta({
      moduleName: "TestModuleMi" as ModuleName,
      ...accessRules.TestModuleMi,
      featureVariants: [],
    })
    .query(({ ctx }) => ctx.user),
  tnProtected: baseProcedure
    .use(protectedModuleRouteMiddleware)
    .meta({
      moduleName: "TestModuleTn" as ModuleName,
      ...accessRules.TestModuleTn,
      featureVariants: [],
    })
    .query(({ ctx }) => ctx.user),
  coProtected: baseProcedure
    .use(protectedModuleRouteMiddleware)
    .meta({
      moduleName: "TestModuleCo" as ModuleName,
      ...accessRules.TestModuleCo,
      featureVariants: [],
    })
    .query(({ ctx }) => ctx.user),
  recidivizProtected: baseProcedure
    .use(protectedModuleRouteMiddleware)
    .meta({
      moduleName: "TestModuleRecidiviz" as ModuleName,
      ...accessRules.TestModuleRecidiviz,
      featureVariants: [],
    })
    .query(({ ctx }) => ctx.user),
  recidivizProtectedWithFVs: baseProcedure
    .use(protectedModuleRouteMiddleware)
    .meta({
      moduleName: "TestModuleRecidiviz" as ModuleName,
      ...accessRules.TestModuleRecidiviz,
      featureVariants: ["FV1", "FV2"],
    })
    .query(({ ctx }) => ctx.user.featureVariants),
  sentryProcedure: baseProcedure.query(({ ctx }) => ctx.user),
  sentryModuleProcedure: baseProcedure
    .use(protectedModuleRouteMiddleware)
    .meta({
      moduleName: "SentryModuleName" as ModuleName,
      ...accessRules.SentryModuleName,
      featureVariants: [],
    })
    .query(({ ctx }) => ctx.user),
  sentryModuleErrorProcedure: baseProcedure
    .meta({
      moduleName: "SentryModuleName" as ModuleName,
      ...accessRules.SentryModuleName,
      featureVariants: [],
    })
    .query(() => {
      throw new Error("SOME ERROR");
    }),
});

const tnUser: ModuleUserInfo = {
  email: "TN.Staff@example.com",
  isRecidivizUser: false,
  featureVariants: {},
  stateCode: "US_TN",
  allowedTenants: ["US_TN"],
  routes: { workflowsFacilities: true },
};

const miUser: ModuleUserInfo = {
  email: "MI.Staff@example.com",
  isRecidivizUser: false,
  featureVariants: {},
  stateCode: "US_MI",
  allowedTenants: ["US_MI"],
  routes: { workflowsFacilities: true },
};

const recidivizUser: ModuleUserInfo = {
  email: "recidiviz-user@example.com",
  isRecidivizUser: true,
  featureVariants: {},
  stateCode: "RECIDIVIZ",
  allowedTenants: ["RECIDIVIZ", "US_MI", "US_TN"],
  routes: {},
};

function callerForCtx(
  ctx: Partial<ModuleProcedureContext> = {},
  tenantIdHeader?: string,
) {
  const headers: Record<string, string> = {};
  if (tenantIdHeader !== undefined) headers["tenantid"] = tenantIdHeader;
  const callerCtx: ModuleProcedureContext = {
    req: { headers } as unknown as FastifyRequest,
    res: {} as FastifyReply,
    tenantId: tenantIdHeader ?? "",
    isAuth0Authorized: false,
    ...ctx,
  };
  return testRouter.createCaller(callerCtx);
}

function callerForUser(user: ModuleUserInfo, tenantIdHeader?: string) {
  return callerForCtx({ isAuth0Authorized: true, user }, tenantIdHeader);
}

beforeAll(async () => {
  Sentry.init({
    dsn: "https://fake@o777777.ingest.us.sentry.io/9999999999",
    transport: sentryTransport,
    maxValueLength: 10000,
    tracesSampleRate: 1,
  });
});

beforeEach(async () => {
  await Sentry.flush(500);
  testkit.reset();
});

describe("enforceAuth0Middleware", () => {
  it("throws when isAuth0Authorized is not true", async () => {
    await expect(callerForCtx().miProtected()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });

  it("throws when the user is missing", async () => {
    await expect(
      callerForCtx({
        isAuth0Authorized: true,
      }).miProtected(),
    ).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });
});

describe("addSentryProcedureMetricsMiddleware", () => {
  it("sets the procedure attribute and logs a count", async () => {
    await expect(
      callerForUser(recidivizUser, "US_OZ").sentryProcedure(),
    ).resolves.toEqual(recidivizUser);

    await Sentry.flush();

    const [metric] = await testkit.waitForMetrics(1);
    expect(metric.name).toEqual("procedure_called");
    expect(metric.type).toEqual("counter");
    expect(metric.value).toEqual(1);
    expect(metric.attributes["procedure"]).toEqual("sentryProcedure");
  });

  it("sets the module attribute when metadata is set on procedure and logs a count", async () => {
    await expect(
      callerForUser(recidivizUser, "US_OZ").sentryModuleProcedure(),
    ).resolves.toEqual(recidivizUser);

    await Sentry.flush();

    const [metric] = await testkit.waitForMetrics(1);
    expect(metric.name).toEqual("procedure_called");
    expect(metric.type).toEqual("counter");
    expect(metric.value).toEqual(1);
    expect(metric.attributes["procedure"]).toEqual("sentryModuleProcedure");
    expect(metric.attributes["module"]).toEqual("SentryModuleName");
  });

  it("sets the module tag on errors", async () => {
    await expect(
      async () =>
        await callerForUser(
          recidivizUser,
          "US_OZ",
        ).sentryModuleErrorProcedure(),
    ).rejects.toThrowError();

    await Sentry.flush();

    const [report] = await testkit.waitForReports(1);
    expect(report.error?.message).toEqual("SOME ERROR");
    expect(report.tags["module"]).toEqual("SentryModuleName");
  });

  it("logs the latency of the call", async () => {
    const start = 1748342;
    const end = start + 77;

    vi.spyOn(Date, "now").mockReturnValueOnce(start).mockReturnValueOnce(end);

    await expect(
      callerForUser(recidivizUser, "US_OZ").sentryModuleProcedure(),
    ).resolves.toEqual(recidivizUser);

    await Sentry.flush();

    const [, metric] = await testkit.waitForMetrics(2);
    expect(metric.name).toEqual("latency");
    expect(metric.type).toEqual("distribution");
    expect(metric.value).toEqual(77);
    expect(metric.attributes["procedure"]).toEqual("sentryModuleProcedure");
    expect(metric.attributes["module"]).toEqual("SentryModuleName");
  });
});

describe("enforceModuleAccessMiddleware tenant checks", () => {
  it("throws when tenantId from header is not in meta.enabledTenants", async () => {
    await expect(
      callerForUser(miUser, "US_OZ").miProtected(),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("throws when tenantId from header is not in user.allowedTenants", async () => {
    await expect(
      callerForUser(tnUser, "US_MI").miProtected(),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("allows state uses to call their own routes", async () => {
    await expect(callerForUser(miUser, "US_MI").miProtected()).resolves.toEqual(
      miUser,
    );
  });

  it("allows recidiviz users to call modules for tenants in user.allowedTenants", async () => {
    await expect(
      callerForUser(recidivizUser, "US_MI").miProtected(),
    ).resolves.toEqual(recidivizUser);
  });

  it("throws when a recidiviz user tries to access a tenants not in user.allowedTenants", async () => {
    await expect(
      callerForUser(miUser, "US_CO").coProtected(),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("allows recidiviz users to call recidiviz modules irrespective of header", async () => {
    await expect(
      callerForUser(recidivizUser, "US_OZ").recidivizProtected(),
    ).resolves.toEqual(recidivizUser);
  });
});

describe("enforceModuleAccessMiddleware gating feature variant", () => {
  it("throws if gatingFeatureVariant is set and user does not have it", async () => {
    await expect(
      callerForUser(tnUser, "US_TN").tnProtected(),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("throws if gatingFeatureVariant is set and recidiviz user does not have it", async () => {
    await expect(
      callerForUser(recidivizUser, "US_TN").tnProtected(),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("allows users with the FV in gatingFeatureVariant", async () => {
    const allowedTnUser = { ...tnUser, featureVariants: { gatingFV_TN: true } };
    await expect(
      callerForUser(allowedTnUser, "US_TN").tnProtected(),
    ).resolves.toEqual(tnUser);
  });
});

describe("protectedModuleRouteMiddleware", () => {
  it("passes along no FVs if none registered", async () => {
    await expect(
      callerForUser(
        {
          ...recidivizUser,
          featureVariants: { FV1: true, FV2: true, FV3: true, FV4: true },
        },
        "US_TN",
      ).recidivizProtected(),
      // @ts-expect-error It's not never, I swear
    ).resolves.toContainEntry(["featureVariants", {}]);
  });

  it("only passes along FVs the module registered", async () => {
    await expect(
      callerForUser(recidivizUser, "US_TN").recidivizProtectedWithFVs(),
    ).resolves.toBeEmpty();

    await expect(
      callerForUser(
        {
          ...recidivizUser,
          featureVariants: { FV1: true, FV2: true, FV3: true },
        },
        "US_TN",
      ).recidivizProtectedWithFVs(),
    ).resolves.toEqual({ FV1: true, FV2: true });

    await expect(
      callerForUser(
        {
          ...recidivizUser,
          featureVariants: { FV1: true, FV6: true, FV7: true },
        },
        "US_TN",
      ).recidivizProtectedWithFVs(),
    ).resolves.toEqual({ FV1: true });
  });
});
