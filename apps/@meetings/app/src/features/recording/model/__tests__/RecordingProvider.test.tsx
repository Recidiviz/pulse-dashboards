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
import { act, renderHook } from "@testing-library/react-native";
import React from "react";

import { MicErrorType } from "../../lib/micError";
import { RecordingProvider, useAudioRecording } from "../RecordingProvider";

const mockStart = jest.fn().mockResolvedValue(undefined);
const mockStop = jest.fn().mockResolvedValue(undefined);
const mockGetUrl = jest.fn().mockResolvedValue("file://recording.m4a");
const mockDiscard = jest.fn().mockResolvedValue(undefined);
const mockPause = jest.fn();
const mockResume = jest.fn();
const mockTogglePauseResume = jest.fn();
let mockOnDurationLimitReached: () => void = jest.fn();

jest.mock("../useRecorder", () => ({
  useRecorder: (props: { config: { onDurationLimitReached: () => void } }) => {
    mockOnDurationLimitReached = props.config.onDurationLimitReached;
    return {
      start: mockStart,
      stop: mockStop,
      getUrl: mockGetUrl,
      discard: mockDiscard,
      pause: mockPause,
      resume: mockResume,
      togglePauseResume: mockTogglePauseResume,
      state: "idle",
      audioLevel: 0,
      durationMs: 0,
    };
  },
}));

jest.mock("../useSaveMeetingBeforeSignOut", () => ({
  useSaveMeetingBeforeSignOut: jest.fn(),
}));

jest.mock("expo-audio", () => ({
  useAudioPlayer: () => ({ play: jest.fn() }),
}));

jest.mock("../live-transcription/useLiveTranscription", () => ({
  useLiveTranscription: () => ({
    transcript: { turns: [], status: "idle" },
  }),
}));

jest.mock("@sentry/react-native", () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
  },
  captureException: jest.fn(),
}));

const mockShowSnackbar = jest.fn();
jest.mock("~@meetings/app/shared/ui/Snackbar", () => ({
  useSnackbar: () => ({ showSnackbar: mockShowSnackbar, isShowing: false }),
}));

const mockTrack = jest.fn();
jest.mock("~@meetings/app/shared/analytics", () => ({
  useAnalytics: () => ({ track: mockTrack }),
}));

function wrapper({ children }: { children: React.ReactNode }) {
  return <RecordingProvider>{children}</RecordingProvider>;
}

describe("RecordingProvider", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("provides correct initial values", () => {
    const { result } = renderHook(() => useAudioRecording(), { wrapper });

    expect(result.current.state).toBe("idle");
    expect(result.current.audioLevel).toBe(0);
    expect(result.current.durationMs).toBe(0);
  });

  it("throws when used outside provider", () => {
    expect(() => {
      renderHook(() => useAudioRecording());
    }).toThrow("useAudioRecording must be used within <RecordingProvider>");
  });

  describe("tryStartRecording", () => {
    it("calls recorder.start, logs to Sentry, and returns no error", async () => {
      const { result } = renderHook(() => useAudioRecording(), { wrapper });

      let micError: MicErrorType | null | undefined;
      await act(async () => {
        micError = await result.current.tryStartRecording();
      });

      expect(mockStart).toHaveBeenCalled();
      expect(Sentry.logger.info).toHaveBeenCalledWith("recording.start");
      expect(micError).toBeNull();
    });

    it("returns the mic error when recorder.start fails", async () => {
      mockStart.mockRejectedValueOnce(
        new DOMException("Permission dismissed", "NotAllowedError"),
      );

      const { result } = renderHook(() => useAudioRecording(), { wrapper });

      let micError: MicErrorType | null | undefined;
      await act(async () => {
        micError = await result.current.tryStartRecording();
      });

      expect(micError).toBe("permission-denied");
      // Each recorder cleans up its own failed start. A discard here would
      // delete the previous recording's file on native.
      expect(mockDiscard).not.toHaveBeenCalled();
    });

    it("shows specific mic error message when start fails with NotAllowedError", async () => {
      const err = new DOMException("Permission denied", "NotAllowedError");
      mockStart.mockRejectedValueOnce(err);

      const { result } = renderHook(() => useAudioRecording(), { wrapper });

      await act(async () => {
        await result.current.tryStartRecording();
      });

      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.stringContaining("Microphone access required"),
        6000,
      );
      expect(Sentry.logger.error).toHaveBeenCalledWith(
        "recording.start.error",
        expect.objectContaining({ micError: "permission-denied" }),
      );
      expect(Sentry.captureException).toHaveBeenCalledWith(err);
    });

    it("shows in-use message for NotReadableError", async () => {
      const err = new Error("Device in use");
      err.name = "NotReadableError";
      mockStart.mockRejectedValueOnce(err);

      const { result } = renderHook(() => useAudioRecording(), { wrapper });

      await act(async () => {
        await result.current.tryStartRecording();
      });

      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.stringContaining("Microphone is unavailable"),
        6000,
      );
      expect(Sentry.logger.error).toHaveBeenCalledWith(
        "recording.start.error",
        expect.objectContaining({ micError: "in-use" }),
      );
    });

    it("shows not-found message for NotFoundError", async () => {
      const err = new Error("No mic");
      err.name = "NotFoundError";
      mockStart.mockRejectedValueOnce(err);

      const { result } = renderHook(() => useAudioRecording(), { wrapper });

      await act(async () => {
        await result.current.tryStartRecording();
      });

      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.stringContaining("Microphone not detected"),
        6000,
      );
      expect(Sentry.logger.error).toHaveBeenCalledWith(
        "recording.start.error",
        expect.objectContaining({ micError: "not-found" }),
      );
    });

    it("treats non-DOMException errors as permission-denied", async () => {
      mockStart.mockRejectedValueOnce(new Error("generic failure"));

      const { result } = renderHook(() => useAudioRecording(), { wrapper });

      await act(async () => {
        await result.current.tryStartRecording();
      });

      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.stringContaining("Microphone access required"),
        6000,
      );
    });

    // Hermes on native has no DOMException global.
    it("successfully reports errors when DOMException is not defined", async () => {
      const originalDOMException = globalThis.DOMException;
      // @ts-expect-error simulating a runtime without DOMException
      delete globalThis.DOMException;

      const err = new Error("Microphone permission not granted");
      mockStart.mockRejectedValueOnce(err);

      const { result } = renderHook(() => useAudioRecording(), { wrapper });

      await act(async () => {
        await result.current.tryStartRecording();
      });

      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.stringContaining("Microphone access required"),
        6000,
      );
      expect(Sentry.captureException).toHaveBeenCalledWith(err);

      // reset environment
      globalThis.DOMException = originalDOMException;
    });
  });

  describe("pauseRecording", () => {
    it("calls recorder.pause and logs to Sentry", () => {
      const { result } = renderHook(() => useAudioRecording(), { wrapper });

      act(() => {
        result.current.pauseRecording();
      });

      expect(mockPause).toHaveBeenCalled();
      expect(Sentry.logger.info).toHaveBeenCalledWith("recording.pause");
    });

    it("tracks the pause only when a source is passed", () => {
      const { result } = renderHook(() => useAudioRecording(), { wrapper });

      act(() => {
        result.current.pauseRecording();
      });
      expect(mockTrack).not.toHaveBeenCalled();

      act(() => {
        result.current.pauseRecording({ source: "mobile_controls" });
      });
      expect(mockTrack).toHaveBeenCalledWith(
        "recording_paused",
        expect.objectContaining({ source: "mobile_controls" }),
      );
    });
  });

  describe("resumeRecording", () => {
    it("calls recorder.resume and logs to Sentry", () => {
      const { result } = renderHook(() => useAudioRecording(), { wrapper });

      act(() => {
        result.current.resumeRecording();
      });

      expect(mockResume).toHaveBeenCalled();
      expect(Sentry.logger.info).toHaveBeenCalledWith("recording.resume");
    });

    it("tracks the resume when a source is passed", () => {
      const { result } = renderHook(() => useAudioRecording(), { wrapper });

      act(() => {
        result.current.resumeRecording({ source: "full_size_modal" });
      });

      expect(mockTrack).toHaveBeenCalledWith(
        "recording_resumed",
        expect.objectContaining({ source: "full_size_modal" }),
      );
    });

    it("does not track a resume blocked by the duration limit", () => {
      const { result } = renderHook(() => useAudioRecording(), { wrapper });

      act(() => {
        mockOnDurationLimitReached();
      });
      act(() => {
        result.current.resumeRecording({ source: "full_size_modal" });
      });

      expect(mockResume).not.toHaveBeenCalled();
      expect(mockTrack).not.toHaveBeenCalled();
    });
  });

  describe("finalizeRecording", () => {
    it("stops the recorder, returns its URL, and logs", async () => {
      const { result } = renderHook(() => useAudioRecording(), { wrapper });

      let url: string | null = null;
      await act(async () => {
        url = await result.current.finalizeRecording();
      });

      expect(mockStop).toHaveBeenCalled();
      expect(url).toBe("file://recording.m4a");
      expect(Sentry.logger.info).toHaveBeenCalledWith("recording.finalized");
    });

    it("throws and shows a snackbar when the recorder has no URL", async () => {
      mockGetUrl.mockResolvedValueOnce(null);

      const { result } = renderHook(() => useAudioRecording(), { wrapper });

      await act(async () => {
        await expect(result.current.finalizeRecording()).rejects.toThrow(
          "No URL provided when finalizing recording",
        );
      });

      expect(Sentry.logger.error).toHaveBeenCalledWith(
        "recording.finalized.exception",
      );
      expect(Sentry.captureException).toHaveBeenCalled();
      expect(mockShowSnackbar).toHaveBeenCalledWith("A fatal error occured.");
    });
  });

  describe("discardRecording", () => {
    it("calls recorder.discard", async () => {
      const { result } = renderHook(() => useAudioRecording(), { wrapper });

      await act(async () => {
        await result.current.finalizeRecording();
      });

      await act(async () => {
        await result.current.discardRecording();
      });

      expect(mockDiscard).toHaveBeenCalled();
    });
  });

  describe("when the duration limit is reached", () => {
    it("blocks resuming and explains why", () => {
      const { result } = renderHook(() => useAudioRecording(), { wrapper });

      act(() => mockOnDurationLimitReached());
      mockShowSnackbar.mockClear();
      act(() => result.current.resumeRecording());

      expect(mockResume).not.toHaveBeenCalled();
      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.stringContaining("maximum"),
      );
    });

    it("allows resuming again after a new recording starts", async () => {
      const { result } = renderHook(() => useAudioRecording(), { wrapper });

      act(() => mockOnDurationLimitReached());
      await act(() => result.current.tryStartRecording());
      act(() => result.current.resumeRecording());

      expect(mockResume).toHaveBeenCalled();
    });
  });
});
