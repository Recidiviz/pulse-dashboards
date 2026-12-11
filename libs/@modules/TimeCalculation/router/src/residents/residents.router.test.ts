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
import { z } from "zod";

import { getPrismaClient } from "~@modules/TimeCalculation/prisma";
import type { ModuleUserInfo } from "~module-registry";

import { createResidentRouter } from "./residents.router";
import type { ResidentSource } from "./residents.types";

vi.mock("~@modules/TimeCalculation/prisma", () => ({
  getPrismaClient: vi.fn(),
}));

// The vitest config resets mocks before each test, which would turn a throwing
// implementation into a no-op, so every test checks the call count instead.
afterEach(() => {
  expect(getPrismaClient).not.toHaveBeenCalled();
});

// All people here are synthetic.

const nvStaff: ModuleUserInfo = {
  email: "NV.Officer@example.com",
  isRecidivizUser: false,
  featureVariants: {},
  stateCode: "US_NV",
  allowedTenants: ["US_NV"],
  routes: { timeCalculation: true },
};

const recidivizStaff: ModuleUserInfo = {
  email: "staff@recidiviz.org",
  isRecidivizUser: true,
  featureVariants: {},
  stateCode: "RECIDIVIZ",
  allowedTenants: ["US_AZ", "US_NV"],
  routes: {},
};

const summarySchema = z.object({
  pseudonymizedId: z.string(),
  name: z.string(),
});
const detailSchema = summarySchema.extend({ releaseDate: z.string() });

type Summary = z.infer<typeof summarySchema>;
type Detail = z.infer<typeof detailSchema>;

const detail: Detail = {
  pseudonymizedId: "p-1",
  name: "Ada Okafor",
  releaseDate: "2031-02-01",
};

const source: ResidentSource<"NAME", Summary, Detail> = {
  searchResidents: vi.fn(),
  getResident: vi.fn(),
};

const testRouter = createResidentRouter({
  stateCode: "US_NV",
  sortKeys: ["NAME"],
  summarySchema,
  detailSchema,
  source,
});

const log = { info: vi.fn(), warn: vi.fn() };

function callerFor(user: ModuleUserInfo, stateCode: string) {
  return testRouter.createCaller({
    req: {
      headers: { tenantid: stateCode },
      log,
    } as unknown as FastifyRequest,
    res: {} as FastifyReply,
    tenantId: stateCode,
    isAuth0Authorized: true,
    user,
  });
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

const searchInput = {
  query: "okafor",
  sortKey: "NAME",
  sortDirection: "ASC",
  page: 1,
} as const;

beforeEach(() => {
  vi.mocked(source.searchResidents).mockResolvedValue({
    residents: [{ pseudonymizedId: "p-1", name: "Ada Okafor" }],
    totalCount: 1,
    page: 1,
    pageSize: 10,
    lastSyncedDate: "2026-11-12",
  });
  vi.mocked(source.getResident).mockResolvedValue({
    resident: detail,
    lastSyncedDate: "2026-11-12",
  });
});

describe("createResidentRouter", () => {
  it("serves a page of residents and logs only their pseudonymized IDs", async () => {
    const response = await callerFor(nvStaff, "US_NV").searchResidents(
      searchInput,
    );

    expect(response.residents).toEqual([
      { pseudonymizedId: "p-1", name: "Ada Okafor" },
    ]);
    expect(source.searchResidents).toHaveBeenCalledWith(searchInput);
    expect(log.info).toHaveBeenCalledTimes(1);
    const [entry] = log.info.mock.calls[0];
    expect(entry).toMatchObject({
      action: "search",
      outcome: "served",
      stateCode: "US_NV",
      requestedStateCode: "US_NV",
      pseudonymizedIds: ["p-1"],
    });
    expect(JSON.stringify(log.info.mock.calls)).not.toMatch(/okafor|officer/i);
  });

  it("drops fields the summary schema doesn't name", async () => {
    vi.mocked(source.searchResidents).mockResolvedValue({
      residents: [detail],
      totalCount: 1,
      page: 1,
      pageSize: 10,
      lastSyncedDate: "2026-11-12",
    });

    const response = await callerFor(nvStaff, "US_NV").searchResidents(
      searchInput,
    );

    expect(response.residents[0]).not.toHaveProperty("releaseDate");
  });

  it("serves one resident with the sync date", async () => {
    expect(
      await callerFor(nvStaff, "US_NV").getResident({ pseudonymizedId: "p-1" }),
    ).toEqual({ resident: detail, lastSyncedDate: "2026-11-12" });
    expect(log.info.mock.calls[0][0]).toMatchObject({
      action: "get",
      outcome: "served",
      pseudonymizedIds: ["p-1"],
    });
  });

  it("fails a search whose rows don't match the summary schema without logging it served", async () => {
    vi.mocked(source.searchResidents).mockResolvedValue({
      residents: [{ pseudonymizedId: "p-1" } as Summary],
      totalCount: 1,
      page: 1,
      pageSize: 10,
      lastSyncedDate: "2026-11-12",
    });

    const error = await errorOf(
      callerFor(nvStaff, "US_NV").searchResidents(searchInput),
    );

    expect(error).toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
      message: "Output validation failed at residents.0.name",
    });
    expect(log.info).not.toHaveBeenCalled();
  });

  it("fails a resident who doesn't match the detail schema without logging it served", async () => {
    vi.mocked(source.getResident).mockResolvedValue({
      resident: { ...detail, releaseDate: 20310201 as unknown as string },
      lastSyncedDate: "2026-11-12",
    });

    const error = await errorOf(
      callerFor(nvStaff, "US_NV").getResident({ pseudonymizedId: "p-1" }),
    );

    expect(error).toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
    expect(error.message).not.toMatch(/20310201/);
    expect(log.info).not.toHaveBeenCalled();
  });

  it("answers NOT_FOUND for a resident the state doesn't have and logs the miss", async () => {
    vi.mocked(source.getResident).mockResolvedValue(undefined);

    expect(
      await errorOf(
        callerFor(nvStaff, "US_NV").getResident({ pseudonymizedId: "p-404" }),
      ),
    ).toMatchObject({ code: "NOT_FOUND" });
    expect(log.info).toHaveBeenCalledTimes(1);
    expect(log.info.mock.calls[0][0]).toMatchObject({
      action: "get",
      outcome: "not_found",
      pseudonymizedIds: ["p-404"],
    });
  });

  it.each([
    [
      "search",
      () => callerFor(recidivizStaff, "US_AZ").searchResidents(searchInput),
    ],
    [
      "get",
      () =>
        callerFor(recidivizStaff, "US_AZ").getResident({
          pseudonymizedId: "p-1",
        }),
    ],
  ])(
    "refuses and logs a Recidiviz user's %s in another state at warn",
    async (action, call) => {
      expect(await errorOf(call())).toMatchObject({ code: "FORBIDDEN" });
      expect(source.searchResidents).not.toHaveBeenCalled();
      expect(source.getResident).not.toHaveBeenCalled();
      expect(log.info).not.toHaveBeenCalled();
      expect(log.warn).toHaveBeenCalledTimes(1);
      expect(log.warn.mock.calls[0][0]).toMatchObject({
        action,
        outcome: "denied",
        stateCode: "US_NV",
        requestedStateCode: "US_AZ",
        actorHash: expect.stringMatching(/^[0-9a-f]{64}$/),
        pseudonymizedIds: [],
      });
    },
  );

  it.each([
    ["an unknown sort key", { ...searchInput, sortKey: "SECRET" }],
    ["a page below one", { ...searchInput, page: 0 }],
    ["an overlong query", { ...searchInput, query: "x".repeat(101) }],
    ["an extra field", { ...searchInput, stateCode: "US_AZ" }],
  ])("refuses a search with %s", async (_label, input) => {
    expect(
      await errorOf(
        callerFor(nvStaff, "US_NV").searchResidents(
          input as unknown as typeof searchInput,
        ),
      ),
    ).toMatchObject({ code: "BAD_REQUEST" });
  });

  it("refuses an ID that isn't a pseudonymized ID", async () => {
    expect(
      await errorOf(
        callerFor(nvStaff, "US_NV").getResident({
          pseudonymizedId: "../other-state",
        }),
      ),
    ).toMatchObject({ code: "BAD_REQUEST" });
  });
});
