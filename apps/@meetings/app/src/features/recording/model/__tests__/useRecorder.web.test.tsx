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

import { FINALIZE_TIMEOUT_MS, MAX_RECORDING_SEC } from "../../config";
import { useRecorder } from "../useRecorder.web";

type MockOutput = {
  state: "pending" | "started" | "finalized" | "canceled";
  addAudioTrack: jest.Mock;
  start: jest.Mock;
  finalize: jest.Mock;
  cancel: jest.Mock;
};

const mockOutputs: MockOutput[] = [];
type MockAudioSource = {
  paused: boolean;
  pause: jest.Mock;
  resume: jest.Mock;
  onEncodedPacket: (packet: { timestamp: number; duration: number }) => void;
  errorPromise: Promise<void>;
  rejectError: (error: Error) => void;
};

const mockAudioSources: MockAudioSource[] = [];
const mockTargets: { buffer: ArrayBuffer | null }[] = [];
let mockOutputStartError: Error | null = null;

jest.mock("@sentry/react-native", () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
  },
  captureException: jest.fn(),
}));

jest.mock("@mediabunny/aac-encoder", () => ({
  registerAacEncoder: jest.fn(),
}));

jest.mock("mediabunny", () => ({
  canEncodeAudio: jest.fn().mockResolvedValue(true),
  BufferTarget: jest.fn().mockImplementation(() => {
    const target = { buffer: null };
    mockTargets.push(target);
    return target;
  }),
  Mp4OutputFormat: jest.fn(),
  Quality: jest.fn(),
  MediaStreamAudioTrackSource: jest
    .fn()
    .mockImplementation((_track, config) => {
      let rejectError: (error: Error) => void = () => undefined;
      const errorPromise = new Promise<void>((_, reject) => {
        rejectError = reject;
      });
      const source: MockAudioSource = {
        paused: false,
        pause: jest.fn(() => {
          source.paused = true;
        }),
        resume: jest.fn(() => {
          source.paused = false;
        }),
        onEncodedPacket: config.onEncodedPacket,
        errorPromise,
        rejectError,
      };
      mockAudioSources.push(source);
      return source;
    }),
  Output: jest.fn().mockImplementation(() => {
    const output: MockOutput = {
      state: "pending",
      addAudioTrack: jest.fn(),
      start: jest.fn(async () => {
        if (mockOutputStartError) throw mockOutputStartError;
        output.state = "started";
      }),
      finalize: jest.fn(async () => {
        output.state = "finalized";
        mockTargets[mockTargets.length - 1].buffer = new ArrayBuffer(8);
      }),
      cancel: jest.fn(async () => {
        output.state = "canceled";
      }),
    };
    mockOutputs.push(output);
    return output;
  }),
}));

const mockTrackStop = jest.fn();
const mockAudioCtxClose = jest.fn();

function stubBrowserApis() {
  const track = { stop: mockTrackStop };
  const stream = {
    getTracks: () => [track],
    getAudioTracks: () => [track],
  };
  Object.defineProperty(global.navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: jest.fn().mockResolvedValue(stream) },
  });

  global.AudioContext = jest.fn().mockImplementation(() => ({
    createMediaStreamSource: () => ({ connect: jest.fn() }),
    createAnalyser: () => ({
      fftSize: 0,
      getFloatTimeDomainData: jest.fn(),
    }),
    close: mockAudioCtxClose,
  })) as unknown as typeof AudioContext;

  global.URL.createObjectURL = jest.fn().mockReturnValue("blob:recording");
  global.URL.revokeObjectURL = jest.fn();
}

const latestOutput = () => mockOutputs[mockOutputs.length - 1];
const latestAudioSource = () => mockAudioSources[mockAudioSources.length - 1];

async function renderStartedRecorder() {
  const hook = renderHook(() => useRecorder());
  await act(() => hook.result.current.start());
  return hook;
}

function advance(ms: number) {
  act(() => {
    jest.advanceTimersByTime(ms);
  });
}

// Simulates the encoder emitting audio up to endSec, then lets the
// recorder's duration poll pick it up.
function encodeThrough(endSec: number) {
  act(() => {
    latestAudioSource().onEncodedPacket({ timestamp: 0, duration: endSec });
  });
  advance(500);
}

describe("useRecorder (web)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockOutputs.length = 0;
    mockAudioSources.length = 0;
    mockTargets.length = 0;
    mockOutputStartError = null;
    stubBrowserApis();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("starts idle with no audio level or duration", () => {
    const { result } = renderHook(() => useRecorder());

    expect(result.current.state).toBe("idle");
    expect(result.current.audioLevel).toBe(0);
    expect(result.current.durationMs).toBe(0);
  });

  it("start grabs the mic, starts the output, and begins timing", async () => {
    const { result } = await renderStartedRecorder();

    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith({
      audio: expect.objectContaining({ channelCount: 1 }),
    });
    expect(latestOutput().addAudioTrack).toHaveBeenCalledWith(
      latestAudioSource(),
    );
    expect(latestOutput().start).toHaveBeenCalled();
    expect(result.current.state).toBe("recording");

    encodeThrough(1);
    expect(result.current.durationMs).toBe(1000);
  });

  it("does not count paused time toward durationMs", async () => {
    const { result } = await renderStartedRecorder();

    encodeThrough(1);
    act(() => result.current.pause());

    expect(result.current.state).toBe("paused");
    expect(latestAudioSource().pause).toHaveBeenCalled();

    advance(5000);
    expect(result.current.durationMs).toBe(1000);

    act(() => result.current.resume());

    expect(result.current.state).toBe("recording");
    expect(latestAudioSource().resume).toHaveBeenCalled();

    encodeThrough(2);
    expect(result.current.durationMs).toBe(2000);
  });

  it("tells listeners when the recording pauses and resumes", async () => {
    const { result } = await renderStartedRecorder();
    const listener = { onPause: jest.fn(), onResume: jest.fn() };
    result.current.events.subscribe(listener);

    act(() => result.current.pause());
    expect(listener.onPause).toHaveBeenCalledTimes(1);

    act(() => result.current.resume());
    expect(listener.onResume).toHaveBeenCalledTimes(1);
  });

  it("pause and resume are no-ops before start", () => {
    const { result } = renderHook(() => useRecorder());

    act(() => result.current.pause());
    expect(result.current.state).toBe("idle");

    act(() => result.current.resume());
    expect(result.current.state).toBe("idle");
  });

  it("stop finalizes the output, releases the mic, and resets the duration", async () => {
    const { result } = await renderStartedRecorder();
    encodeThrough(2);

    await act(() => result.current.stop());

    expect(latestOutput().finalize).toHaveBeenCalled();
    expect(mockTrackStop).toHaveBeenCalled();
    expect(mockAudioCtxClose).toHaveBeenCalled();
    expect(result.current.state).toBe("idle");
    expect(result.current.audioLevel).toBe(0);

    expect(result.current.durationMs).toBe(0);
  });

  it("getUrl returns a blob URL only after the output is finalized", async () => {
    const { result } = await renderStartedRecorder();
    expect(result.current.getUrl()).toBeNull();

    await act(() => result.current.stop());

    expect(result.current.getUrl()).toBe("blob:recording");
    expect(URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
  });

  it("start → pause → resume → discard cancels the output and releases resources", async () => {
    const { result } = await renderStartedRecorder();
    encodeThrough(1);
    act(() => result.current.pause());
    advance(1000);
    act(() => result.current.resume());
    encodeThrough(2);

    await act(() => result.current.discard());

    expect(latestOutput().cancel).toHaveBeenCalled();
    expect(latestOutput().finalize).not.toHaveBeenCalled();
    expect(mockTrackStop).toHaveBeenCalled();
    expect(mockAudioCtxClose).toHaveBeenCalled();
    expect(result.current.state).toBe("idle");
    expect(result.current.audioLevel).toBe(0);
    expect(result.current.getUrl()).toBeNull();

    expect(result.current.durationMs).toBe(0);
  });

  it("restarting resets the duration and uses a fresh output", async () => {
    const { result } = await renderStartedRecorder();
    encodeThrough(3);
    await act(() => result.current.stop());

    await act(() => result.current.start());

    expect(mockOutputs).toHaveLength(2);
    expect(result.current.durationMs).toBe(0);
    encodeThrough(1);
    expect(result.current.durationMs).toBe(1000);
  });

  it("pauses and reports the limit once the max duration is recorded", async () => {
    const onDurationLimitReached = jest.fn();
    const { result } = renderHook(() =>
      useRecorder({ config: { onDurationLimitReached } }),
    );
    await act(() => result.current.start());

    encodeThrough(MAX_RECORDING_SEC);

    expect(onDurationLimitReached).toHaveBeenCalledTimes(1);
    expect(latestAudioSource().pause).toHaveBeenCalled();
    expect(result.current.state).toBe("paused");
    expect(result.current.durationMs).toBe(MAX_RECORDING_SEC * 1000);
  });

  it("stop rejects and logs diagnostics when finalize hangs", async () => {
    const { result } = await renderStartedRecorder();
    latestOutput().finalize.mockReturnValue(new Promise(() => undefined));

    let stopError: unknown;
    await act(async () => {
      const stopped = result.current.stop().catch((error) => {
        stopError = error;
      });
      await jest.advanceTimersByTimeAsync(FINALIZE_TIMEOUT_MS);
      await stopped;
    });

    expect(stopError).toEqual(
      new Error(`Recording finalize timed out after ${FINALIZE_TIMEOUT_MS}ms`),
    );
    expect(Sentry.logger.error).toHaveBeenCalledWith(
      "recording.finalize.timeout",
      expect.objectContaining({ canEncodeAac: true }),
    );
    expect(result.current.state).not.toBe("idle");
  });

  it("stop still finalizes after the source errored mid-recording", async () => {
    const { result } = await renderStartedRecorder();
    const sourceError = new Error("capture failed");

    await act(async () => {
      latestAudioSource().rejectError(sourceError);
    });
    await act(() => result.current.stop());

    expect(Sentry.logger.error).toHaveBeenCalledWith("recording.source.error", {
      error: "Error: capture failed",
    });
    expect(Sentry.captureException).toHaveBeenCalledWith(sourceError);
    expect(latestOutput().finalize).toHaveBeenCalled();
    expect(result.current.state).toBe("idle");
    expect(result.current.getUrl()).toBe("blob:recording");
  });

  it("releases the mic and rethrows when start fails partway", async () => {
    const error = new Error("Output failed to start");
    mockOutputStartError = error;
    const { result } = renderHook(() => useRecorder());

    await act(async () => {
      await expect(result.current.start()).rejects.toBe(error);
    });

    expect(mockTrackStop).toHaveBeenCalled();
    expect(mockAudioCtxClose).toHaveBeenCalled();
    expect(result.current.state).toBe("idle");
    expect(result.current.audioLevel).toBe(0);

    advance(1000);
    expect(result.current.durationMs).toBe(0);
  });

  it("does not return the previous recording's audio after a failed start", async () => {
    const { result } = await renderStartedRecorder();
    await act(() => result.current.stop());
    expect(result.current.getUrl()).toBe("blob:recording");

    // Fail at mic access, before start() replaces the previous recording's
    // buffer, so only the cleanup in start() can clear it.
    const micError = new DOMException("Permission denied", "NotAllowedError");
    jest
      .mocked(navigator.mediaDevices.getUserMedia)
      .mockRejectedValueOnce(micError);
    await act(async () => {
      await expect(result.current.start()).rejects.toBe(micError);
    });

    expect(result.current.getUrl()).toBeNull();
  });
});
