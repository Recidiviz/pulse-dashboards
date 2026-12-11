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

import type { FastifyReply, FastifyRequest } from "fastify";

import type { ModuleUserInfo } from "~module-registry";

import { usNvFixtureResidents } from "./fixtures/residents";
import {
  toUsNvResidentSummary,
  usNvResidentRouter,
  usNvResidentSource,
} from "./residents";
import {
  type UsNvResidentDetail,
  usNvResidentDetailSchema,
} from "./residents.schema";

const getMetadata = vi.fn();
vi.mock("@google-cloud/storage", () => ({
  Storage: class {
    bucket() {
      return { file: () => ({ getMetadata, download: vi.fn() }) };
    }
  },
}));

// The staff member is synthetic.
const nvStaff: ModuleUserInfo = {
  email: "nv.officer@example.com",
  isRecidivizUser: false,
  featureVariants: {},
  stateCode: "US_NV",
  allowedTenants: ["US_NV"],
  routes: { timeCalculation: true },
};

const caller = usNvResidentRouter.createCaller({
  req: {
    headers: { tenantid: "US_NV" },
    log: { info: vi.fn() },
  } as unknown as FastifyRequest,
  res: {} as FastifyReply,
  tenantId: "US_NV",
  isAuth0Authorized: true,
  user: nvStaff,
});

function residentWith(
  calculationStatus: UsNvResidentDetail["calculationStatus"],
) {
  const resident = usNvFixtureResidents.find(
    (r) => r.calculationStatus === calculationStatus,
  );
  if (!resident) throw new Error(`No ${calculationStatus} fixture resident`);
  return resident;
}

describe("usNvFixtureResidents", () => {
  it("match the resident page's schema", () => {
    for (const resident of usNvFixtureResidents) {
      expect(usNvResidentDetailSchema.parse(resident)).toEqual(resident);
    }
  });

  it("have unique pseudonymized IDs", () => {
    const ids = usNvFixtureResidents.map((r) => r.pseudonymizedId);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("toUsNvResidentSummary", () => {
  it("lists a calculated resident's OSM dates under the classical regime", () => {
    const resident = residentWith("CALCULATED");

    expect(toUsNvResidentSummary(resident)).toMatchObject({
      sentencingRegime: "CLASSICAL",
      paroleEligibilityDate: {
        date: resident.preSb413Dates?.paroleEligibilityDate.date,
        isNotApplicable: false,
      },
      maxDischargeDate: {
        date: resident.preSb413Dates?.maxDischargeDate.date,
        isNotApplicable: false,
      },
    });
  });

  it("passes on a date that a LIFE sentence rules out, without its derivation", () => {
    const resident = residentWith("CALCULATED");
    const preSb413Dates = resident.preSb413Dates;
    if (!preSb413Dates) throw new Error("Expected pre-SB 413 dates");

    const summary = toUsNvResidentSummary({
      ...resident,
      preSb413Dates: {
        ...preSb413Dates,
        maxDischargeDate: {
          date: null,
          isNotApplicable: true,
          derivation: null,
        },
      },
    });

    expect(summary.maxDischargeDate).toEqual({
      date: null,
      isNotApplicable: true,
    });
  });

  it("gives a resident without sentence data no regime or dates", () => {
    const noDate = { date: null, isNotApplicable: false };
    expect(toUsNvResidentSummary(residentWith("NOT_APPLICABLE"))).toMatchObject(
      {
        sentencingRegime: null,
        paroleEligibilityDate: noDate,
        maxDischargeDate: noDate,
      },
    );
  });
});

describe("usNvResidentRouter", () => {
  it("finds a resident by NDOC ID", async () => {
    const resident = residentWith("CALCULATED");

    const response = await caller.searchResidents({
      query: resident.ndocId,
      sortKey: "NAME",
      sortDirection: "ASC",
      page: 1,
    });

    expect(response.residents.map((r) => r.pseudonymizedId)).toEqual([
      resident.pseudonymizedId,
    ]);
  });

  it("sorts residents without a parole eligibility date last", async () => {
    const response = await caller.searchResidents({
      query: "",
      sortKey: "PAROLE_ELIGIBILITY_DATE",
      sortDirection: "DESC",
      page: 1,
    });
    const dates = response.residents.map((r) => r.paroleEligibilityDate.date);

    expect(dates.at(-1)).toBeNull();
    expect(dates[0]).not.toBeNull();
  });

  it("serves a resident's page with the sync date", async () => {
    const resident = residentWith("CALCULATED");

    expect(
      await caller.getResident({ pseudonymizedId: resident.pseudonymizedId }),
    ).toEqual({ resident, lastSyncedDate: "2026-10-06" });
  });
});

describe("usNvResidentSource", () => {
  const search = {
    query: "",
    sortKey: "NAME",
    sortDirection: "ASC",
    page: 1,
  } as const;

  it.each([undefined, "development"])(
    "serves the fixtures when no residents file is configured and DEPLOY_ENV is %s",
    async (deployEnv) => {
      const response = await usNvResidentSource(
        undefined,
        deployEnv,
      ).searchResidents(search);

      expect(response.totalCount).toBe(usNvFixtureResidents.length);
    },
  );

  it.each([
    [undefined, "staging"],
    ["", "production"],
  ])(
    "fails rather than serving the fixtures when the URI is %j in %s",
    async (residentsGcsUri, deployEnv) => {
      const source = usNvResidentSource(residentsGcsUri, deployEnv);

      await expect(source.searchResidents(search)).rejects.toThrow(
        `TIME_CALCULATION__US_NV_RESIDENTS_GCS_URI must name Nevada's residents file in ${deployEnv}`,
      );
      await expect(source.getResident("p-1")).rejects.toThrow(
        "TIME_CALCULATION__US_NV_RESIDENTS_GCS_URI",
      );
    },
  );

  it("fails rather than serving the fixtures when the residents file is missing", async () => {
    getMetadata.mockRejectedValue(new Error("No such object"));

    await expect(
      usNvResidentSource(
        "gs://a-bucket/us_nv/residents.json",
        "production",
      ).searchResidents(search),
    ).rejects.toThrow("No such object");
  });
});
