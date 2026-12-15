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
import { AudioStudioModule, RecordingConfig } from "@siteed/audio-studio";
import { act, renderHook } from "@testing-library/react-native";
import * as FileSystem from "expo-file-system/legacy";
import { Alert, Platform } from "react-native";

import { MAX_RECORDING_MS } from "../../config";
import { configureAudioMode } from "../../lib/audioMode";
import { useRecorder } from "../useRecorder.native";

const mockRecorder = {
  startRecording: jest.fn(),
  stopRecording: jest.fn(),
  pauseRecording: jest.fn(),
  resumeRecording: jest.fn(),
  isRecording: false,
  isPaused: false,
  durationMs: 0,
};

jest.mock("@siteed/audio-studio", () => ({
  AudioStudioModule: {
    requestPermissionsAsync: jest.fn(),
    getPermissionsAsync: jest.fn(),
  },
  useAudioRecorder: () => mockRecorder,
}));

jest.mock("@sentry/react-native", () => ({
  logger: { warn: jest.fn() },
}));

jest.mock("expo-file-system/legacy", () => ({
  deleteAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("../../lib/audioMode", () => ({
  configureAudioMode: jest.fn(),
}));

const mockShowSnackbar = jest.fn();
jest.mock("~@meetings/app/shared/ui/Snackbar", () => ({
  useSnackbar: () => ({ showSnackbar: mockShowSnackbar }),
}));

const requestPermissions = jest.mocked(
  AudioStudioModule.requestPermissionsAsync,
);
const getPermissions = jest.mocked(AudioStudioModule.getPermissionsAsync);

// The hook reads recording state from useAudioRecorder on each render, so
// tests simulate native updates by changing it and rerendering.
function setRecorderState(
  hook: { rerender: (props: unknown) => void },
  state: Partial<
    Pick<typeof mockRecorder, "isRecording" | "isPaused" | "durationMs">
  >,
) {
  Object.assign(mockRecorder, state);
  hook.rerender({});
}

function startConfig(): RecordingConfig {
  return mockRecorder.startRecording.mock.calls[0][0];
}

describe("useRecorder (native)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.assign(mockRecorder, {
      isRecording: false,
      isPaused: false,
      durationMs: 0,
    });
    mockRecorder.startRecording.mockResolvedValue({});
    mockRecorder.pauseRecording.mockResolvedValue(undefined);
    mockRecorder.resumeRecording.mockResolvedValue(undefined);
    mockRecorder.stopRecording.mockResolvedValue({
      fileUri: "file://recording.wav",
      compression: { compressedFileUri: "file://recording.m4a" },
    });
    requestPermissions.mockResolvedValue({ granted: true, canAskAgain: true });
    jest.mocked(configureAudioMode).mockResolvedValue({
      allowsBackgroundRecording: true,
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("starts idle with no audio level or duration", () => {
    const { result } = renderHook(() => useRecorder());

    expect(result.current.state).toBe("idle");
    expect(result.current.audioLevel).toBe(0);
    expect(result.current.durationMs).toBe(0);
  });

  describe("start", () => {
    it("records compressed AAC only, capped at the max duration", async () => {
      const { result } = renderHook(() => useRecorder());

      await act(() => result.current.start());

      expect(startConfig()).toMatchObject({
        channels: 1,
        output: {
          primary: { enabled: false },
          compressed: { enabled: true, format: "aac" },
        },
        maxDurationMs: MAX_RECORDING_MS,
      });
    });

    it("streams raw audio only for live-transcription recordings", async () => {
      const { result } = renderHook(() => useRecorder());

      await act(() => result.current.start());
      expect(startConfig().onAudioStream).toBeUndefined();

      mockRecorder.startRecording.mockClear();
      await act(() => result.current.start({ liveTranscription: true }));
      expect(startConfig().onAudioStream).toBeDefined();
    });

    it("hands listeners each streamed chunk as decoded PCM", async () => {
      const { result } = renderHook(() => useRecorder());
      const onPcmAudio = jest.fn();
      result.current.events.subscribe({ onPcmAudio });
      await act(() => result.current.start({ liveTranscription: true }));

      await act(async () => {
        await startConfig().onAudioStream?.({
          data: "AAH/gA==",
        } as Parameters<NonNullable<RecordingConfig["onAudioStream"]>>[0]);
      });

      const pcm: ArrayBuffer = onPcmAudio.mock.calls[0][0];
      expect(Array.from(new Uint8Array(pcm))).toEqual([0x00, 0x01, 0xff, 0x80]);
    });

    it("keeps recording in the background only when it's allowed", async () => {
      jest.replaceProperty(Platform, "OS", "android");
      jest.mocked(configureAudioMode).mockResolvedValue({
        allowsBackgroundRecording: false,
      });
      const { result } = renderHook(() => useRecorder());

      await act(() => result.current.start());

      expect(startConfig().keepAwake).toBe(false);
      expect(startConfig().showNotification).toBe(false);
    });

    it("shows a recording notification on Android only", async () => {
      jest.replaceProperty(Platform, "OS", "android");
      const android = renderHook(() => useRecorder());
      await act(() => android.result.current.start());
      expect(startConfig().showNotification).toBe(true);

      mockRecorder.startRecording.mockClear();
      jest.replaceProperty(Platform, "OS", "ios");
      const ios = renderHook(() => useRecorder());
      await act(() => ios.result.current.start());
      expect(startConfig().showNotification).toBe(false);
    });

    it("throws without recording when permission is denied", async () => {
      requestPermissions.mockResolvedValue({
        granted: false,
        canAskAgain: true,
      });
      getPermissions.mockResolvedValue({ granted: false, canAskAgain: true });
      const alertSpy = jest.spyOn(Alert, "alert");
      const { result } = renderHook(() => useRecorder());

      await expect(result.current.start()).rejects.toMatchObject({
        code: "PERMISSION_DENIED",
        message: "Microphone permission not granted",
      });
      expect(mockRecorder.startRecording).not.toHaveBeenCalled();
      expect(alertSpy).not.toHaveBeenCalled();
    });

    it("points the user to Settings when permission is permanently denied", async () => {
      requestPermissions.mockResolvedValue({
        granted: false,
        canAskAgain: false,
      });
      getPermissions.mockResolvedValue({ granted: false, canAskAgain: false });
      const alertSpy = jest.spyOn(Alert, "alert");
      const { result } = renderHook(() => useRecorder());

      await expect(result.current.start()).rejects.toThrow();
      expect(alertSpy).toHaveBeenCalledWith(
        "Permission to access microphone was denied",
        expect.any(String),
        expect.any(Array),
      );
    });

    it("points the user to Settings on iOS, where the request always says it can ask again", async () => {
      requestPermissions.mockResolvedValue({
        granted: false,
        canAskAgain: true,
      });
      getPermissions.mockResolvedValue({ granted: false, canAskAgain: false });
      const alertSpy = jest.spyOn(Alert, "alert");
      const { result } = renderHook(() => useRecorder());

      await expect(result.current.start()).rejects.toThrow();
      expect(alertSpy).toHaveBeenCalledWith(
        "Permission to access microphone was denied",
        expect.any(String),
        expect.any(Array),
      );
    });

    it("warns once on Android when background recording is unavailable", async () => {
      jest.replaceProperty(Platform, "OS", "android");
      jest.mocked(configureAudioMode).mockResolvedValue({
        allowsBackgroundRecording: false,
      });
      const { result } = renderHook(() => useRecorder());

      await act(() => result.current.start());
      await act(() => result.current.start());

      expect(mockShowSnackbar).toHaveBeenCalledTimes(1);
    });

    it("configures the audio mode once on iOS", async () => {
      jest.replaceProperty(Platform, "OS", "ios");
      const { result } = renderHook(() => useRecorder());

      await act(() => result.current.start());
      await act(() => result.current.start());

      expect(configureAudioMode).toHaveBeenCalledTimes(1);
      expect(mockShowSnackbar).not.toHaveBeenCalled();
    });
  });

  describe("state from the recorder", () => {
    it("maps isRecording and isPaused to recording, paused, and idle", () => {
      const hook = renderHook(() => useRecorder());

      setRecorderState(hook, { isRecording: true });
      expect(hook.result.current.state).toBe("recording");

      // The native recorder keeps isRecording true while paused.
      setRecorderState(hook, { isRecording: true, isPaused: true });
      expect(hook.result.current.state).toBe("paused");

      setRecorderState(hook, { isRecording: false, isPaused: false });
      expect(hook.result.current.state).toBe("idle");
    });

    it("reports audio level from the analysis, only while recording", async () => {
      const hook = renderHook(() => useRecorder());
      await act(() => hook.result.current.start());
      setRecorderState(hook, { isRecording: true });

      await act(() =>
        startConfig().onAudioAnalysis?.({
          dataPoints: [{ dB: -50 }, { dB: -25 }],
        } as Parameters<NonNullable<RecordingConfig["onAudioAnalysis"]>>[0]),
      );
      expect(hook.result.current.audioLevel).toBe(1);

      setRecorderState(hook, { isRecording: false, isPaused: true });
      expect(hook.result.current.audioLevel).toBe(0);
    });

    it("reports durationMs from the recorder", () => {
      const hook = renderHook(() => useRecorder());

      setRecorderState(hook, { isRecording: true, durationMs: 1500 });
      expect(hook.result.current.durationMs).toBe(1500);
    });
  });

  it("pauses and reports the limit when the max duration is reached", async () => {
    const onDurationLimitReached = jest.fn();
    const { result } = renderHook(() =>
      useRecorder({ config: { onDurationLimitReached } }),
    );
    await act(() => result.current.start());

    act(() =>
      startConfig().onMaxDurationReached?.({
        durationMs: MAX_RECORDING_MS,
        maxDurationMs: MAX_RECORDING_MS,
        overrunMs: 0,
        autoStopped: false,
      }),
    );

    expect(mockRecorder.pauseRecording).toHaveBeenCalledTimes(1);
    expect(onDurationLimitReached).toHaveBeenCalledTimes(1);
  });

  it("pause and resume pause and resume the recorder", () => {
    const { result } = renderHook(() => useRecorder());

    act(() => result.current.pause());
    act(() => result.current.resume());

    expect(mockRecorder.pauseRecording).toHaveBeenCalledTimes(1);
    expect(mockRecorder.resumeRecording).toHaveBeenCalledTimes(1);
  });

  it("tells listeners when the recording pauses and resumes", () => {
    const { result } = renderHook(() => useRecorder());
    const listener = { onPause: jest.fn(), onResume: jest.fn() };
    result.current.events.subscribe(listener);

    act(() => result.current.pause());
    expect(listener.onPause).toHaveBeenCalledTimes(1);

    act(() => result.current.resume());
    expect(listener.onResume).toHaveBeenCalledTimes(1);
  });

  it("logs instead of throwing when the recorder refuses to pause", async () => {
    mockRecorder.pauseRecording.mockRejectedValue(
      new Error("Recording is either not active or already paused"),
    );
    const { result } = renderHook(() => useRecorder());

    await act(async () => result.current.pause());

    expect(Sentry.logger.warn).toHaveBeenCalledWith("recording.pause.failed", {
      error: "Error: Recording is either not active or already paused",
    });
  });

  describe("stop and getUrl", () => {
    it("has no URL before the recording stops", () => {
      const { result } = renderHook(() => useRecorder());

      expect(result.current.getUrl()).toBeNull();
    });

    it("returns the compressed file once stopped", async () => {
      const { result } = renderHook(() => useRecorder());

      await act(() => result.current.stop());

      expect(mockRecorder.stopRecording).toHaveBeenCalled();
      expect(result.current.getUrl()).toBe("file://recording.m4a");
    });
  });

  describe("discard", () => {
    it("stops the recorder and deletes the recorded file", async () => {
      const hook = renderHook(() => useRecorder());
      setRecorderState(hook, { isRecording: true });

      await act(() => hook.result.current.discard());

      expect(mockRecorder.stopRecording).toHaveBeenCalled();
      expect(FileSystem.deleteAsync).toHaveBeenCalledWith(
        "file://recording.m4a",
        { idempotent: true },
      );
      expect(hook.result.current.getUrl()).toBeNull();
    });

    it("does nothing when there's no recording", async () => {
      const { result } = renderHook(() => useRecorder());

      await act(() => result.current.discard());

      expect(mockRecorder.stopRecording).not.toHaveBeenCalled();
      expect(FileSystem.deleteAsync).not.toHaveBeenCalled();
    });
  });
});
