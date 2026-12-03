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

import * as Sentry from "@sentry/react-native";
import { renderHook } from "@testing-library/react-native";

import { useEndMeeting } from "~@meetings/app/entities/meeting";
import { useSignOutStore } from "~@meetings/app/shared/lib/auth";

import { useActiveMeetingStore } from "../activeMeetingStore";
import type { RecorderState } from "../recorderStates";
import { useSaveMeetingBeforeSignOut } from "../useSaveMeetingBeforeSignOut";

jest.mock("@sentry/react-native", () => ({
  logger: { info: jest.fn(), error: jest.fn() },
  captureException: jest.fn(),
  setTag: jest.fn(),
}));

const mockFlushEventQueue = jest.fn();
jest.mock("~@meetings/app/entities/meeting", () => ({
  useMeetingEventQueue: () => ({ flush: mockFlushEventQueue }),
  useEndMeeting: jest.fn(),
}));

jest.mock("~@meetings/app/entities/person", () => ({
  getPersonType: () => "client",
}));

const MEETING_ID = "meeting-1";
const RECORDING_URL = "file:///documents/recording-abc.m4a";
const mockPerson = { personId: BigInt(42), fullName: "Jordan Lee" } as never;

// Native reports durations with a fraction of a millisecond.
const DURATION_MS = 1_234_567.4;
const RECORDING_STOPPED_AT = new Date("2026-11-05T22:30:00Z");

const mockFinalizeRecording = jest.fn();
const mockClear = jest.fn().mockResolvedValue(undefined);
const mockEndMeeting = jest.fn();
const mockCleanup = jest.fn();

function renderSaver(recorderState: RecorderState = "paused") {
  return renderHook(
    ({ state }) =>
      useSaveMeetingBeforeSignOut(mockFinalizeRecording, state, DURATION_MS),
    { initialProps: { state: recorderState } },
  );
}

// Fakes only Date, so the test can set the clock without stalling the
// promises the save waits on.
function fakeOnlyDate() {
  jest.useFakeTimers({
    doNotFake: [
      "hrtime",
      "nextTick",
      "performance",
      "queueMicrotask",
      "requestAnimationFrame",
      "cancelAnimationFrame",
      "requestIdleCallback",
      "cancelIdleCallback",
      "setImmediate",
      "clearImmediate",
      "setInterval",
      "clearInterval",
      "setTimeout",
      "clearTimeout",
    ],
  });
}

describe("useSaveMeetingBeforeSignOut", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useEndMeeting as jest.Mock).mockReturnValue({
      mutateAsync: mockEndMeeting,
    });
    mockFlushEventQueue.mockResolvedValue(undefined);
    mockFinalizeRecording.mockResolvedValue(RECORDING_URL);
    mockEndMeeting.mockResolvedValue(undefined);

    useActiveMeetingStore.setState({
      meetingId: MEETING_ID,
      person: mockPerson,
      personType: "client",
      note: "Discussed job search at the warehouse",
      cleanup: mockCleanup,
      isClosing: false,
    });
  });

  afterEach(() => {
    useSignOutStore.getState().endSignOut();
  });

  it("queues the open meeting as ended with its recording and notes", async () => {
    const { unmount } = renderSaver();

    await useSignOutStore.getState().saveMeetingAndSignOut(mockClear);

    expect(mockFinalizeRecording).toHaveBeenCalled();
    expect(mockEndMeeting).toHaveBeenCalledWith(
      expect.objectContaining({
        meetingId: MEETING_ID,
        personId: BigInt(42),
        personType: "client",
        userNotepadNotes: "Discussed job search at the warehouse",
        audioUri: RECORDING_URL,
        durationMs: 1_234_567,
        person: mockPerson,
        queueForRetry: true,
      }),
    );
    expect(mockFlushEventQueue).toHaveBeenCalled();
    expect(mockCleanup).toHaveBeenCalled();
    unmount();
  });

  it("ends the meeting when recording last stopped, not at sign-out", async () => {
    fakeOnlyDate();
    try {
      jest.setSystemTime(new Date("2026-11-05T21:00:00Z"));
      const { rerender, unmount } = renderSaver("recording");
      jest.setSystemTime(RECORDING_STOPPED_AT);
      rerender({ state: "paused" });
      jest.setSystemTime(new Date("2026-11-06T08:00:00Z"));
      rerender({ state: "paused" });

      await useSignOutStore.getState().saveMeetingAndSignOut(mockClear);

      expect(mockEndMeeting).toHaveBeenCalledWith(
        expect.objectContaining({ endTime: RECORDING_STOPPED_AT }),
      );
      unmount();
    } finally {
      jest.useRealTimers();
    }
  });

  it("ends a meeting still recording at the sign-out time", async () => {
    fakeOnlyDate();
    try {
      jest.setSystemTime(new Date("2026-11-05T21:00:00Z"));
      const { unmount } = renderSaver("recording");
      jest.setSystemTime(new Date("2026-11-05T21:45:00Z"));

      await useSignOutStore.getState().saveMeetingAndSignOut(mockClear);

      expect(mockEndMeeting).toHaveBeenCalledWith(
        expect.objectContaining({
          endTime: new Date("2026-11-05T21:45:00Z"),
        }),
      );
      unmount();
    } finally {
      jest.useRealTimers();
    }
  });

  it("leaves a meeting that End or Discard is already handling", async () => {
    useActiveMeetingStore.setState({ isClosing: true });
    const { unmount } = renderSaver();

    await useSignOutStore.getState().saveMeetingAndSignOut(mockClear);

    expect(mockFinalizeRecording).not.toHaveBeenCalled();
    expect(mockEndMeeting).not.toHaveBeenCalled();
    expect(mockCleanup).not.toHaveBeenCalled();
    unmount();
  });

  it("does nothing when no meeting is open", async () => {
    useActiveMeetingStore.setState({ meetingId: null });
    const { unmount } = renderSaver();

    await useSignOutStore.getState().saveMeetingAndSignOut(mockClear);

    expect(mockFinalizeRecording).not.toHaveBeenCalled();
    expect(mockEndMeeting).not.toHaveBeenCalled();
    unmount();
  });

  it("reports a failed save without blocking sign-out", async () => {
    const error = new Error("recorder error");
    mockFinalizeRecording.mockRejectedValueOnce(error);
    const { unmount } = renderSaver();

    await expect(
      useSignOutStore.getState().saveMeetingAndSignOut(mockClear),
    ).resolves.toBeUndefined();

    expect(mockEndMeeting).not.toHaveBeenCalled();
    expect(mockCleanup).not.toHaveBeenCalled();
    expect(Sentry.captureException).toHaveBeenCalledWith(error, { tags: {} });
    unmount();
  });
});
