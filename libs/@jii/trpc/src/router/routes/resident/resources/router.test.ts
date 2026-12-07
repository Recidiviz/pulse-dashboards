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

import { StateCode } from "~@jii/configs";

import { segment } from "../../../../analytics/segment";
import { caller, mockCtx } from "../../../../test/mockResidentProcedure";
import { resourceApiClient } from "./resourceApiClient";

vi.mock("./resourceApiClient", () => ({
  resourceApiClient: {
    getOrganizations: vi.fn(),
    getCityOnlyLocations: vi.fn(),
    getOrganization: vi.fn(),
    getFactSheet: vi.fn(),
  },
}));

vi.mock("../../../../analytics/segment", () => ({
  segment: {
    trackAnonymousEvent: vi.fn(),
  },
}));

afterEach(() => {
  vi.resetAllMocks();
});

describe("getResources", () => {
  test("passes ctx.stateCode to resourceApiClient", async () => {
    mockCtx.stateCode = "US_NYC";

    await caller.resources.getResources({ stateCode: "US_NYC" });

    expect(resourceApiClient.getOrganizations).toHaveBeenCalledWith("US_NYC");
  });

  test("rejects a stateCode input that doesn't match the request's state", async () => {
    mockCtx.stateCode = "US_NYC";

    await expect(
      caller.resources.getResources({ stateCode: "US_MA" }),
    ).rejects.toThrow("stateCode input does not match");
    expect(resourceApiClient.getOrganizations).not.toHaveBeenCalled();
  });
});

describe("getCityOnlyResources", () => {
  test("passes ctx.stateCode to resourceApiClient", async () => {
    mockCtx.stateCode = "US_ID";

    await caller.resources.getCityOnlyResources({ stateCode: "US_ID" });

    expect(resourceApiClient.getCityOnlyLocations).toHaveBeenCalledWith(
      "US_ID",
    );
  });

  test("rejects a stateCode input that doesn't match the request's state", async () => {
    mockCtx.stateCode = "US_ID";

    await expect(
      caller.resources.getCityOnlyResources({ stateCode: "US_MA" }),
    ).rejects.toThrow("stateCode input does not match");
    expect(resourceApiClient.getCityOnlyLocations).not.toHaveBeenCalled();
  });
});

describe("getResource", () => {
  test("passes ctx.stateCode and organizationId to resourceApiClient", async () => {
    mockCtx.stateCode = "US_NYC";

    await caller.resources.getResource({ organizationId: 42 });

    expect(resourceApiClient.getOrganization).toHaveBeenCalledWith(
      "US_NYC",
      42,
    );
  });
});

describe("getFactSheet", () => {
  test("passes organizationId to resourceApiClient for a US_MA resident", async () => {
    mockCtx.stateCode = "US_MA";
    vi.mocked(resourceApiClient.getFactSheet).mockResolvedValue("JVBERi0=");

    const result = await caller.resources.getFactSheet({ organizationId: 42 });

    expect(resourceApiClient.getFactSheet).toHaveBeenCalledWith(42);
    expect(result).toBe("JVBERi0=");
  });

  test("rejects a resident from another state without calling the API", async () => {
    mockCtx.stateCode = "US_NYC";

    await expect(
      caller.resources.getFactSheet({ organizationId: 42 }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(resourceApiClient.getFactSheet).not.toHaveBeenCalled();
  });
});

describe("logSearchQueryAnonymously", () => {
  test("tracks exactly the query, resultCount, and searchSessionId - never the caller's identity", async () => {
    await caller.resources.logSearchQueryAnonymously({
      query: "housing",
      resultCount: 3,
      searchSessionId: "11111111-1111-1111-1111-111111111111",
    });

    expect(segment.trackAnonymousEvent).toHaveBeenCalledExactlyOnceWith(
      "backend_cre_search_query",
      "11111111-1111-1111-1111-111111111111",
      { query: "housing", resultCount: 3, stateCode: "US_XX" },
      { isRecidivizUser: false },
    );

    // mockCtx.pseudonymizedId is populated on every test's ctx (see
    // mockResidentProcedure.ts) precisely so this assertion is meaningful: it
    // fails if this procedure ever starts reading identity off ctx and leaking
    // it into the tracked event.
    const call = vi.mocked(segment.trackAnonymousEvent).mock.calls[0];
    expect(JSON.stringify(call)).not.toContain(mockCtx.pseudonymizedId);
  });

  test("flags the event as Recidiviz-internal when the caller's stateCode is RECIDIVIZ", async () => {
    mockCtx.stateCode = "RECIDIVIZ" as StateCode;

    await caller.resources.logSearchQueryAnonymously({
      query: "housing",
      resultCount: 3,
      searchSessionId: "11111111-1111-1111-1111-111111111111",
    });

    expect(segment.trackAnonymousEvent).toHaveBeenCalledExactlyOnceWith(
      "backend_cre_search_query",
      "11111111-1111-1111-1111-111111111111",
      { query: "housing", resultCount: 3, stateCode: "RECIDIVIZ" },
      { isRecidivizUser: true },
    );
  });

  test("truncates a query longer than 500 characters", async () => {
    await caller.resources.logSearchQueryAnonymously({
      query: "a".repeat(600),
      resultCount: 0,
      searchSessionId: "11111111-1111-1111-1111-111111111111",
    });

    const properties = vi.mocked(segment.trackAnonymousEvent).mock
      .calls[0][2] as { query: string };
    expect(properties.query).toHaveLength(500);
    expect(properties.query).toBe("a".repeat(500));
  });

  test("rejects a searchSessionId that isn't a UUID", async () => {
    await expect(
      caller.resources.logSearchQueryAnonymously({
        query: "housing",
        resultCount: 0,
        searchSessionId: "not-a-uuid",
      }),
    ).rejects.toThrow();
  });
});
