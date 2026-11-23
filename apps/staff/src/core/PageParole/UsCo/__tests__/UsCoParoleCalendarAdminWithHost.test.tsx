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

import { render, screen } from "@testing-library/react";
import { Mock } from "vitest";

import type { ParoleBoardHost } from "~@parole-board/common";
import {
  initModuleTrpcClients,
  useModuleTrpcQuerier,
} from "~trpc-client-utils";

import { useRootStore } from "../../../../components/StoreProvider";
import { queryClient } from "../../../../reactQuery/client";
import UsCoParoleCalendarAdminWithHost from "../UsCoParoleCalendarAdminWithHost";

const { adminProps } = vi.hoisted(() => ({
  adminProps: [] as { host: ParoleBoardHost }[],
}));

vi.mock("~@parole-board/us-co", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~@parole-board/us-co")>()),
  UsCoParoleCalendarAdmin: (props: { host: ParoleBoardHost }) => {
    adminProps.push(props);
    return <div data-testid="admin" />;
  },
}));
vi.mock("~trpc-client-utils", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~trpc-client-utils")>()),
  useModuleTrpcQuerier: vi.fn(),
}));
vi.mock("../../../../components/StoreProvider", () => ({
  useRootStore: vi.fn(),
}));

const OFFLINE_MESSAGE =
  "The Public Calendar needs the calendar server, which doesn't run in offline or demo mode.";
const NOT_CONFIGURED_MESSAGE =
  "The Public Calendar isn't set up in this environment.";

// RootStore's constructor sets up the module clients; this test mocks
// RootStore. The Calendar querier is built once and kept, so it reads this
// token store and tenant throughout.
const tokenStore = { getToken: vi.fn() };

beforeAll(() => {
  initModuleTrpcClients({
    url: "https://modules.example.test",
    tokenStore,
    queryClient,
    getCurrentTenantId: () => "US_CO",
  });
});

beforeEach(async () => {
  adminProps.length = 0;
  (useRootStore as Mock).mockReturnValue({});
  const actual =
    await vi.importActual<typeof import("~trpc-client-utils")>(
      "~trpc-client-utils",
    );
  vi.mocked(useModuleTrpcQuerier).mockImplementation(
    actual.useModuleTrpcQuerier,
  );
  vi.stubEnv("VITE_IS_OFFLINE", "false");
  vi.stubEnv("VITE_AUTH_ENV", "staging");
  vi.stubEnv("VITE_MODULE_BACKEND_URL", "https://modules.example.test");
});

describe("UsCoParoleCalendarAdminWithHost", () => {
  it("shows the offline message without building the Calendar querier when the backend URL is unset in offline mode", () => {
    vi.stubEnv("VITE_MODULE_BACKEND_URL", "");
    vi.stubEnv("VITE_IS_OFFLINE", "true");

    render(<UsCoParoleCalendarAdminWithHost />);

    expect(screen.getByText(OFFLINE_MESSAGE)).toBeInTheDocument();
    expect(useModuleTrpcQuerier).not.toHaveBeenCalled();
    expect(adminProps).toHaveLength(0);
  });

  it("shows the not-configured message without building the Calendar querier when the backend URL is unset", () => {
    vi.stubEnv("VITE_MODULE_BACKEND_URL", "");

    render(<UsCoParoleCalendarAdminWithHost />);

    expect(screen.getByText(NOT_CONFIGURED_MESSAGE)).toBeInTheDocument();
    expect(useModuleTrpcQuerier).not.toHaveBeenCalled();
    expect(adminProps).toHaveLength(0);
  });

  it("gives the admin tool a host whose calendar client is the Calendar module's querier for Colorado's Parole Board", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("stop after the request is built"));
    tokenStore.getToken.mockResolvedValue("token-b");

    render(<UsCoParoleCalendarAdminWithHost />);

    expect(screen.getByTestId("admin")).toBeInTheDocument();
    const { querier, queryClient: hostQueryClient } =
      adminProps[0].host.calendarTrpc;
    await queryClient
      .fetchQuery(
        querier.admin.config.get.queryOptions(undefined, { retry: false }),
      )
      .catch(() => undefined);

    expect(hostQueryClient).toBe(queryClient);
    expect(querier.admin.config.get.queryKey()[0]).toEqual(["Calendar"]);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(String(url)).toMatch(
      /^https:\/\/modules\.example\.test\/Calendar\.usCo\.paroleBoard\.admin\.config\.get/,
    );
    const headers = new Headers(init?.headers);
    expect(headers.get("Authorization")).toBe("Bearer token-b");
    expect(headers.get("TenantId")).toBe("US_CO");
    expect(headers.get("StateCode")).toBeNull();
  });
});
