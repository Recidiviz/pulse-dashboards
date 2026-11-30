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
import { beforeEach, describe, expect, it, vi } from "vitest";

import { USER_ROLE } from "~@idaho-th/shared";

import { useIntercomMessenger } from "../useIntercomMessenger";

const intercomMock = vi.hoisted(() => vi.fn());
const shutdownMock = vi.hoisted(() => vi.fn());
const staffMutate = vi.hoisted(() => vi.fn());
const providerMutate = vi.hoisted(() => vi.fn());
const staffState = vi.hoisted(() => ({
  current: {} as {
    isSuccess?: boolean;
    isError?: boolean;
    data?: { userId: string | null; userHash: string | null };
  },
}));

vi.mock("@intercom/messenger-js-sdk", () => ({
  default: intercomMock,
  shutdown: shutdownMock,
}));

vi.mock("../../runtimeConfig", () => ({
  getIdahoThRuntimeConfig: () => ({ intercomAppId: "app-1" }),
}));

vi.mock("../../trpc/client", () => ({
  trpc: {
    intercom: {
      resolveMessengerIdentityForStaff: {
        useMutation: () => ({ mutate: staffMutate, ...staffState.current }),
      },
      resolveMessengerIdentityForProvider: {
        useMutation: () => ({ mutate: providerMutate }),
      },
    },
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  staffState.current = {};
});

describe("useIntercomMessenger", () => {
  it("resolves the identity once, through the caller's own role", () => {
    const { rerender } = renderHook(() =>
      useIntercomMessenger(USER_ROLE.STAFF),
    );
    rerender();

    expect(staffMutate).toHaveBeenCalledTimes(1);
    expect(providerMutate).not.toHaveBeenCalled();
  });

  it("waits for the identity before booting the Messenger", () => {
    renderHook(() => useIntercomMessenger(USER_ROLE.STAFF));

    expect(intercomMock).not.toHaveBeenCalled();
  });

  it("boots with the id the backend resolved", () => {
    staffState.current = {
      isSuccess: true,
      data: { userId: "shared-id=", userHash: "hmac" },
    };

    renderHook(() => useIntercomMessenger(USER_ROLE.STAFF));

    expect(intercomMock).toHaveBeenCalledWith({
      app_id: "app-1",
      user_id: "shared-id=",
      user_hash: "hmac",
    });
  });

  it("boots anonymous when no contact could be resolved", () => {
    // An unknown user_id would make Intercom create a duplicate contact.
    staffState.current = {
      isSuccess: true,
      data: { userId: null, userHash: null },
    };

    renderHook(() => useIntercomMessenger(USER_ROLE.STAFF));

    expect(intercomMock).toHaveBeenCalledWith({ app_id: "app-1" });
  });

  it("boots anonymous when the call fails", () => {
    staffState.current = { isError: true };

    renderHook(() => useIntercomMessenger(USER_ROLE.STAFF));

    expect(intercomMock).toHaveBeenCalledWith({ app_id: "app-1" });
  });

  it("shuts the Messenger down on unmount", () => {
    staffState.current = { isError: true };

    const { unmount } = renderHook(() => useIntercomMessenger(USER_ROLE.STAFF));
    unmount();

    expect(shutdownMock).toHaveBeenCalled();
  });
});
