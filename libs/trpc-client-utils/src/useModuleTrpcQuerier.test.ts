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

import { QueryClient } from "@tanstack/react-query";
import type { Mock } from "vitest";

import {
  initModuleTrpcClients,
  moduleQueryKey,
  useModuleTrpcQuerier,
} from "./useModuleTrpcQuerier";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, gcTime: 0 } },
});

describe("useModuleTrpcQuerier", () => {
  it("throws if settings are not initialized", () => {
    expect(() => useModuleTrpcQuerier("UserSettings")).toThrowError(
      "Settings uninitialized. Call initModuleTrpcClients() first.",
    );
  });

  describe("singleton properties", () => {
    beforeEach(() => {
      initModuleTrpcClients({
        url: "fake_url",
        queryClient,
        tokenStore: {
          async getToken() {
            return "fake_token";
          },
        },
      });
    });

    it("creates a singleton client for a module", () => {
      const clientA = useModuleTrpcQuerier("UserSettings");
      const clientB = useModuleTrpcQuerier("UserSettings");

      expect(clientA).toBe(clientB);
    });

    it("creates a different clients for each module", () => {
      const clientA = useModuleTrpcQuerier("UserSettings");
      const clientB = useModuleTrpcQuerier("Calendar");

      expect(clientA).not.toBe(clientB);
    });

    it("creates different singletons for local and remote servers", () => {
      const localA = useModuleTrpcQuerier("UserSettings", true);
      const localB = useModuleTrpcQuerier("UserSettings", true);

      const remoteA = useModuleTrpcQuerier("UserSettings", false);
      const remoteB = useModuleTrpcQuerier("UserSettings", false);

      expect(localA).toBe(localB);
      expect(remoteA).toBe(remoteB);
      expect(localA).not.toBe(remoteA);
    });
  });

  describe("requests", () => {
    let fetchMock: Mock<
      (url: unknown, init?: RequestInit) => Promise<Response>
    >;
    let stateCode: string | undefined;
    let querier: ReturnType<typeof useModuleTrpcQuerier<"Classification">>;

    beforeEach(async () => {
      fetchMock = vi.fn(async () =>
        Response.json([{ result: { data: { json: [] } } }]),
      );
      vi.stubGlobal("fetch", fetchMock);
      queryClient.clear();
      stateCode = "US_MI";

      // Fresh module state, so no client cached by an earlier test is reused
      vi.resetModules();
      const fresh = await import("./useModuleTrpcQuerier");
      fresh.initModuleTrpcClients({
        url: "https://modules.example.test",
        queryClient,
        tokenStore: {
          async getToken() {
            return "fake_token";
          },
        },
        getCurrentTenantId: () => stateCode,
      });
      querier = fresh.useModuleTrpcQuerier("Classification");
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    function requestAt(index: number) {
      const [url, init] = fetchMock.mock.calls[index];
      return { url: String(url), init, headers: new Headers(init?.headers) };
    }

    it("sends the token and the TenantId header", async () => {
      await queryClient.fetchQuery(
        querier.listForResident.queryOptions({ personExternalId: "000001" }),
      );

      const { url, headers } = requestAt(0);
      expect(headers.get("Authorization")).toBe("Bearer fake_token");
      expect(headers.get("TenantId")).toBe("US_MI");
      expect(url).toContain("Classification.listForResident");
    });

    it("reads the StateCode again for each request", async () => {
      await queryClient.fetchQuery(
        querier.listForResident.queryOptions({ personExternalId: "000001" }),
      );
      stateCode = undefined;
      await queryClient.fetchQuery(
        querier.listForResident.queryOptions({ personExternalId: "000002" }),
      );

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(requestAt(0).headers.get("TenantId")).toBe("US_MI");
      expect(requestAt(1).headers.get("TenantId")).toBeNull();
    });

    it("matches moduleQueryKey to the querier's own key prefix", () => {
      expect(querier.pathKey()).toEqual(moduleQueryKey("Classification"));
      expect(
        querier.listForResident.queryKey({ personExternalId: "000001" }),
      ).toEqual([
        ...moduleQueryKey("Classification"),
        ["listForResident"],
        { input: { personExternalId: "000001" }, type: "query" },
      ]);
    });

    it("sends queries as POST with the input in the body", async () => {
      await queryClient.fetchQuery(
        querier.listForResident.queryOptions({ personExternalId: "000001" }),
      );

      const { url, init } = requestAt(0);
      expect(init?.method).toBe("POST");
      expect(url).not.toContain("000001");
      expect(String(init?.body)).toContain("000001");
    });
  });
});
