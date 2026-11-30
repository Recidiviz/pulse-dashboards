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

import { renderHook } from "@testing-library/react";
import { TRPCClientError } from "@trpc/client";
import toast from "react-hot-toast";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NETWORK_ERROR_MESSAGE } from "../../utils/errors/common.errors";
import { MARK_READ_ERROR_MESSAGE } from "../../utils/errors/messages.errors";
import {
  useFetchStaffInbox,
  useMarkProviderThreadRead,
  useMarkStaffThreadRead,
  usePostProviderMessage,
  usePostStaffBroadcast,
  usePostStaffMessage,
} from "../messages";
import { createTrpcDouble, type TrpcDouble } from "./trpcHookDouble";

const trpcDouble: { current: TrpcDouble | undefined } = vi.hoisted(() => ({
  current: undefined,
}));

vi.mock("../../trpc/client", () => ({
  get trpc() {
    return trpcDouble.current?.trpc;
  },
}));

vi.mock("react-hot-toast", () => ({ default: { error: vi.fn() } }));

let double: TrpcDouble;

beforeEach(() => {
  double = createTrpcDouble();
  trpcDouble.current = double;
  vi.mocked(toast.error).mockClear();
});

const STAFF_KEY = {
  applicationId: "app-1",
  providerApplicationId: "provider-app-1",
};

function invalidationsOnSuccess(
  hook: () => unknown,
  path: string,
  variables: Record<string, unknown>,
  data?: unknown,
): string[] {
  renderHook(hook);
  const onSuccess = double.mutation(path).options["onSuccess"] as (
    ...args: unknown[]
  ) => void;
  onSuccess(data, variables);
  return double.invalidatedPaths().sort();
}

const SEEN_AT = new Date("2026-11-13T12:00:00.000Z");

describe("messaging hooks", () => {
  it("reads the inbox fresh, bypassing a cached copy, and handles its own errors", async () => {
    const { result } = renderHook(useFetchStaffInbox);

    await result.current("app-1");

    expect(double.fetches).toEqual([
      {
        path: "messages.staff.getInbox",
        input: { applicationId: "app-1" },
        options: { staleTime: 0, meta: { suppressGlobalError: true } },
      },
    ]);
  });

  it("a staff send refreshes that thread, the inbox and the provider list", () => {
    expect(
      invalidationsOnSuccess(
        usePostStaffMessage,
        "messages.staff.postMessage",
        {
          ...STAFF_KEY,
          body: "Hi",
        },
      ),
    ).toEqual([
      "housingApplication.getStaffApplicationProviders",
      "messages.staff.getInbox",
      "messages.staff.getThread",
    ]);
  });

  it("a staff broadcast refreshes the threads and the inbox", () => {
    expect(
      invalidationsOnSuccess(
        usePostStaffBroadcast,
        "messages.staff.postBroadcast",
        { applicationId: "app-1", body: "Hi" },
      ),
    ).toEqual(["messages.staff.getInbox", "messages.staff.getThread"]);
  });

  it("a provider send refreshes its thread, unread count and application detail", () => {
    expect(
      invalidationsOnSuccess(
        usePostProviderMessage,
        "messages.provider.postMessage",
        { applicationId: "app-1", body: "Hi" },
      ),
    ).toEqual([
      "housingApplication.getProviderApplicationById",
      "messages.provider.getThread",
      "messages.provider.getUnreadCount",
    ]);
  });

  it("a staff read clears the thread, inbox badge, sidebar alert and dashboard flag", () => {
    expect(
      invalidationsOnSuccess(
        useMarkStaffThreadRead,
        "messages.staff.markThreadRead",
        { ...STAFF_KEY, seenAt: SEEN_AT },
        { markedReadCount: 1 },
      ),
    ).toEqual([
      "housingApplication.getByStaff",
      "housingApplication.getStaffApplicationProviders",
      "messages.staff.getInbox",
      "messages.staff.getThread",
    ]);
  });

  it("a provider read clears its thread, unread count and dashboard flag", () => {
    expect(
      invalidationsOnSuccess(
        useMarkProviderThreadRead,
        "messages.provider.markThreadRead",
        { applicationId: "app-1", seenAt: SEEN_AT },
        { markedReadCount: 1 },
      ),
    ).toEqual([
      "housingApplication.getProviderApplicationById",
      "housingApplication.getProviderApplications",
      "messages.provider.getThread",
      "messages.provider.getUnreadCount",
    ]);
  });

  // Refetching the thread after a no-op read would re-run its mark-read effect.
  it.each([
    [
      "useMarkStaffThreadRead",
      useMarkStaffThreadRead,
      "messages.staff.markThreadRead",
    ],
    [
      "useMarkProviderThreadRead",
      useMarkProviderThreadRead,
      "messages.provider.markThreadRead",
    ],
  ])("%s refetches nothing when nothing was marked", (_name, hook, path) => {
    expect(
      invalidationsOnSuccess(
        hook,
        path,
        { ...STAFF_KEY, seenAt: SEEN_AT },
        { markedReadCount: 0 },
      ),
    ).toEqual([]);
  });

  it.each([
    ["usePostStaffMessage", usePostStaffMessage, "messages.staff.postMessage"],
    [
      "usePostStaffBroadcast",
      usePostStaffBroadcast,
      "messages.staff.postBroadcast",
    ],
    [
      "useMarkProviderThreadRead",
      useMarkProviderThreadRead,
      "messages.provider.markThreadRead",
    ],
  ])("%s handles its own errors", (_name, hook, path) => {
    renderHook(() => hook());

    expect(double.mutation(path).options["meta"]).toEqual({
      suppressGlobalError: true,
    });
  });

  const runOnError = (hook: () => unknown, path: string, error: unknown) => {
    renderHook(hook);
    const onError = double.mutation(path).options["onError"] as (
      error: unknown,
    ) => void;
    onError(error);
  };

  it.each([
    ["usePostStaffMessage", usePostStaffMessage, "messages.staff.postMessage"],
    [
      "usePostStaffBroadcast",
      usePostStaffBroadcast,
      "messages.staff.postBroadcast",
    ],
    [
      "usePostProviderMessage",
      usePostProviderMessage,
      "messages.provider.postMessage",
    ],
  ])("%s toasts the mapped send error", (_name, hook, path) => {
    runOnError(hook, path, new TRPCClientError("offline"));

    expect(toast.error).toHaveBeenCalledWith(NETWORK_ERROR_MESSAGE, {
      id: NETWORK_ERROR_MESSAGE,
    });
  });

  it.each([
    [
      "useMarkStaffThreadRead",
      useMarkStaffThreadRead,
      "messages.staff.markThreadRead",
    ],
    [
      "useMarkProviderThreadRead",
      useMarkProviderThreadRead,
      "messages.provider.markThreadRead",
    ],
  ])(
    "%s says the messages stay unread when marking fails",
    (_name, hook, path) => {
      runOnError(hook, path, new Error("boom"));

      expect(toast.error).toHaveBeenCalledWith(MARK_READ_ERROR_MESSAGE, {
        id: MARK_READ_ERROR_MESSAGE,
      });
    },
  );
});
