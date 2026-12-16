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
import { CodedError } from "expo";
import React from "react";

import { MicErrorType } from "../../lib/micError";
import type { RecorderState } from "../recorderStates";
import { RecordingProvider, useAudioRecording } from "../RecordingProvider";

const mockStart = jest.fn().mockResolvedValue(undefined);
const mockStop = jest.fn().mockResolvedValue(undefined);
const mockGetUrl = jest.fn().mockResolvedValue("file://recording.m4a");
const mockDiscard = jest.fn().mockResolvedValue(undefined);
const mockPause = jest.fn();
const mockResume = jest.fn();
const mockTogglePauseResume = jest.fn();
let mockOnDurationLimitReached: () => void = jest.fn();
let mockOnRecoverableError: () => void = jest.fn();
let mockRecorderState: RecorderState = "idle";

jest.mock("../useRecorder", () => ({
  useRecorder: (props: {
    config: {
      onDurationLimitReached: () => void;
      onRecoverableError: () => void;
    };
  }) => {
    mockOnDurationLimitReached = props.config.onDurationLimitReached;
    mockOnRecoverableError = props.config.onRecoverableError;
    return {
      start: mockStart,
      stop: mockStop,
      getUrl: mockGetUrl,
      discard: mockDiscard,
      pause: mockPause,
      resume: mockResume,
      togglePauseResume: mockTogglePauseResume,
      state: mockRecorderState,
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
    warn: jest.fn(),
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
    mockRecorderState = "idle";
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

    it.each<RecorderState>(["recording", "paused"])(
      "refuses to start while the recorder is %s",
      async (state) => {
        mockRecorderState = state;
        const { result } = renderHook(() => useAudioRecording(), { wrapper });

        let micError: MicErrorType | null | undefined;
        await act(async () => {
          micError = await result.current.tryStartRecording();
        });

        expect(micError).toBe("in-use");
        expect(mockStart).not.toHaveBeenCalled();
        expect(mockShowSnackbar).toHaveBeenCalledWith(
          "Please end your current recording before starting a new one!",
        );
        expect(Sentry.logger.warn).toHaveBeenCalledWith(
          "recording.start.already_recording",
        );
        expect(Sentry.captureException).not.toHaveBeenCalled();
      },
    );

    it("ignores a second start while the first is still starting", async () => {
      let finishStart: () => void = () => undefined;
      mockStart.mockReturnValueOnce(
        new Promise<void>((resolve) => {
          finishStart = resolve;
        }),
      );
      const { result } = renderHook(() => useAudioRecording(), { wrapper });

      await act(async () => {
        const first = result.current.tryStartRecording();
        const second = result.current.tryStartRecording();
        finishStart();
        await Promise.all([first, second]);
      });

      expect(mockStart).toHaveBeenCalledTimes(1);
    });

    it("refuses a start from an earlier render after the first start finishes", async () => {
      const { result } = renderHook(() => useAudioRecording(), { wrapper });
      const startFromFirstRender = result.current.tryStartRecording;

      await act(async () => {
        await startFromFirstRender();
      });
      let micError: MicErrorType | null | undefined;
      await act(async () => {
        micError = await startFromFirstRender();
      });

      expect(micError).toBe("in-use");
      expect(mockStart).toHaveBeenCalledTimes(1);
    });

    it("allows a new start once the recording has ended", async () => {
      const { result, rerender } = renderHook(() => useAudioRecording(), {
        wrapper,
      });

      await act(async () => {
        await result.current.tryStartRecording();
      });
      mockRecorderState = "recording";
      rerender({});
      mockRecorderState = "idle";
      rerender({});
      await act(async () => {
        await result.current.tryStartRecording();
      });

      expect(mockStart).toHaveBeenCalledTimes(2);
    });

    it("allows a new start after the previous start failed", async () => {
      mockStart.mockRejectedValueOnce(new Error("Failed to start recording."));
      const { result } = renderHook(() => useAudioRecording(), { wrapper });

      await act(async () => {
        await result.current.tryStartRecording();
      });
      let micError: MicErrorType | null | undefined;
      await act(async () => {
        micError = await result.current.tryStartRecording();
      });

      expect(mockStart).toHaveBeenCalledTimes(2);
      expect(micError).toBeNull();
    });

    it("returns the mic error when recorder.start fails", async () => {
      mockStart.mockRejectedValueOnce(
        new CodedError("PERMISSION_DENIED", "Recording permission denied"),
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

    it("shows the permission message and logs the code when permission is denied", async () => {
      const err = new CodedError(
        "PERMISSION_DENIED",
        "Recording permission has not been granted",
      );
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
        expect.objectContaining({
          micError: "permission-denied",
          errorCode: "PERMISSION_DENIED",
          errorMessage: "Recording permission has not been granted",
        }),
      );
      expect(Sentry.captureException).toHaveBeenCalledWith(err, {
        tags: { mic_error: "permission-denied" },
      });
    });

    it("shows in-use message when the native recorder can't initialize", async () => {
      const err = new CodedError(
        "INITIALIZATION_FAILED",
        "Failed to initialize the audio recorder",
      );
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

    it("shows the generic message for errors without a known code", async () => {
      mockStart.mockRejectedValueOnce(new Error("generic failure"));

      const { result } = renderHook(() => useAudioRecording(), { wrapper });

      await act(async () => {
        await result.current.tryStartRecording();
      });

      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.stringContaining("Couldn't start recording"),
        6000,
      );
      expect(Sentry.logger.error).toHaveBeenCalledWith(
        "recording.start.error",
        expect.objectContaining({ micError: "unknown" }),
      );
    });

    // Hermes on native has no DOMException global.
    it("successfully reports errors when DOMException is not defined", async () => {
      const originalDOMException = globalThis.DOMException;
      // @ts-expect-error simulating a runtime without DOMException
      delete globalThis.DOMException;

      const err = new CodedError(
        "PERMISSION_DENIED",
        "Microphone permission not granted",
      );
      mockStart.mockRejectedValueOnce(err);

      const { result } = renderHook(() => useAudioRecording(), { wrapper });

      await act(async () => {
        await result.current.tryStartRecording();
      });

      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.stringContaining("Microphone access required"),
        6000,
      );
      expect(Sentry.captureException).toHaveBeenCalledWith(
        err,
        expect.anything(),
      );

      // reset environment
      globalThis.DOMException = originalDOMException;
    });
  });

  describe("pauseRecording", () => {
    beforeEach(() => {
      mockRecorderState = "recording";
    });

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
    beforeEach(() => {
      mockRecorderState = "paused";
    });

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

  describe("after a recoverable error", () => {
    beforeEach(() => {
      mockRecorderState = "recoverable_error";
    });

    it("tells the user to save the meeting", () => {
      renderHook(() => useAudioRecording(), { wrapper });

      act(() => mockOnRecoverableError());

      expect(mockShowSnackbar).toHaveBeenCalledTimes(1);
      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.stringContaining("Save Meeting"),
        10_000,
      );
    });

    it("can neither pause nor resume", () => {
      const { result } = renderHook(() => useAudioRecording(), { wrapper });

      expect(result.current.pausable).toBe(false);
      expect(result.current.resumable).toBe(false);
    });

    it("ignores pause and resume calls", () => {
      const { result } = renderHook(() => useAudioRecording(), { wrapper });

      act(() => {
        result.current.pauseRecording({ source: "full_size_modal" });
        result.current.resumeRecording({ source: "full_size_modal" });
      });

      expect(mockPause).not.toHaveBeenCalled();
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
    beforeEach(() => {
      mockRecorderState = "paused";
    });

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
  });
});
