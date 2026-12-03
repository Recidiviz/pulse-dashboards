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

import { act, renderHook } from "@testing-library/react-native";

import { useSignOutStore } from "~@meetings/app/shared/lib/auth";

import { useOfflineQueueDrainer } from "./useOfflineQueueDrainer";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

const mockEvent = { type: "v1.client.createMeeting" };
const mockQueue: {
  events: (typeof mockEvent)[];
  head: jest.Mock<typeof mockEvent | null>;
  dequeue: jest.Mock;
} = {
  events: [mockEvent],
  head: jest.fn(() => mockQueue.events[0] ?? null),
  dequeue: jest.fn(() => mockQueue.events.shift()),
};
const mockProcessEvent = jest.fn();
const mockShowSnackbarCalls = jest.fn();

jest.mock("~@meetings/app/entities/meeting", () => ({
  useMeetingEventQueue: () => mockQueue,
  useProcessOfflineEvent: () => ({ processEvent: mockProcessEvent }),
}));

jest.mock("react-native-auth0", () => {
  const clearSession = jest.fn();
  return { useAuth0: () => ({ clearSession }) };
});

// Like the real SnackbarProvider, showSnackbar gets a new identity whenever
// the snackbar shows or hides.
jest.mock("~@meetings/app/shared/ui/Snackbar", () => {
  const { useCallback, useState } = require("react");
  return {
    useSnackbar: () => {
      const [isShowing, setIsShowing] = useState(false);
      const showSnackbar = useCallback(
        (text: string) => {
          mockShowSnackbarCalls(text);
          if (!isShowing) setIsShowing(true);
          setTimeout(() => setIsShowing(false), 3000);
        },
        [isShowing],
      );
      return { showSnackbar };
    },
  };
});

describe("useOfflineQueueDrainer", () => {
  beforeEach(() => {
    mockQueue.events = [mockEvent];
    jest.useFakeTimers();
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    mockProcessEvent.mockResolvedValue({
      status: "error",
      error: new Error("Record to update not found."),
    });
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  // Regression test for MM-624: an event that kept failing was drained again
  // each time the failure snackbar showed or hid, so it retried forever.
  it("stops after RETRY_MAX + 1 attempts on an event that always fails", async () => {
    renderHook(() => useOfflineQueueDrainer({ isOnline: true }));

    // Advance in steps so React re-renders between them, as it would in the
    // app; a single act() holds every render until it finishes.
    for (let i = 0; i < 40; i++) {
      // eslint-disable-next-line no-await-in-loop
      await act(async () => {
        await jest.advanceTimersByTimeAsync(500);
      });
    }

    expect(mockProcessEvent).toHaveBeenCalledTimes(4);
    expect(mockShowSnackbarCalls).toHaveBeenCalledTimes(1);
    expect(mockQueue.dequeue).not.toHaveBeenCalled();
  });

  // Regression test: a meeting saved during sign-out was queued while online,
  // and draining it right away uploaded the audio, failed to end the meeting
  // once credentials were cleared, and uploaded it again after sign-in.
  it("leaves an event queued during sign-out for the next session", async () => {
    mockProcessEvent.mockResolvedValue({ status: "success" });
    mockQueue.events = [];
    const signedIn = renderHook(() =>
      useOfflineQueueDrainer({ isOnline: true }),
    );

    await act(async () => {
      await useSignOutStore
        .getState()
        .saveMeetingAndSignOut(() => Promise.resolve());
    });
    mockQueue.events = [mockEvent];
    signedIn.rerender({});
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1000);
    });

    expect(mockProcessEvent).not.toHaveBeenCalled();
    signedIn.unmount();

    useSignOutStore.getState().endSignOut();
    renderHook(() => useOfflineQueueDrainer({ isOnline: true }));
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1000);
    });

    expect(mockProcessEvent).toHaveBeenCalledTimes(1);
    expect(mockQueue.events).toHaveLength(0);
  });
});
