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

import { registerAacEncoder } from "@mediabunny/aac-encoder";
import * as Sentry from "@sentry/react-native";
import {
  BufferTarget,
  canEncodeAudio,
  MediaStreamAudioTrackSource,
  Mp4OutputFormat,
  Output,
  Quality,
} from "mediabunny";
import { useRef, useState } from "react";

import {
  AUDIO_LEVEL_INTERVAL_MS,
  FINALIZE_TIMEOUT_MS,
  MAX_RECORDING_SEC,
} from "../config";
import { rmsToAudioLevel } from "../lib/audioLevel";
import { RecorderState } from "./recorderStates";
import {
  AudioRecorder,
  AudioRecorderProps,
  StartRecordingOptions,
} from "./types";
import { createRecorderEvents } from "./useRecorderListener";

// Reads internal mediabunny fields for diagnostics when the finalize step hangs.
// TODO(MM-695): Remove once these logs identify the hanging step.
function finalizeDiagnostics(source: MediaStreamAudioTrackSource | null) {
  const internals = source as unknown as {
    _closed?: boolean;
    _abortController?: AbortController | null;
    _audioContext?: AudioContext | null;
  } | null;
  return {
    // False means finalize never got past its internal lock.
    flushStarted: internals?._abortController === null,
    // True means the source finished flushing, so finalize is stuck writing
    // the MP4.
    sourceClosed: internals?._closed,
    // While sourceClosed is false, "running" means finalize is stuck
    // suspending the capture AudioContext and "suspended" means it is stuck
    // flushing the encoder. "none" means the browser captures through
    // MediaStreamTrackProcessor instead of an AudioContext.
    captureAudioContextState: internals?._audioContext?.state ?? "none",
  };
}

export function useRecorder({
  config,
}: AudioRecorderProps = {}): AudioRecorder {
  const outputRef = useRef<Output<Mp4OutputFormat, BufferTarget> | null>(null);
  const targetRef = useRef<BufferTarget | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioSourceRef = useRef<MediaStreamAudioTrackSource | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyzerRef = useRef<AnalyserNode | null>(null);
  const levelIntervalRef = useRef<number | null>(null);
  const durationIntervalRef = useRef<number | null>(null);
  const recordedSecondsRef = useRef<number>(0);

  const [durationSec, setDurationSec] = useState(0);

  const [recorderState, setRecorderState] = useState<RecorderState>("idle");
  const [audioLevel, setAudioLevel] = useState(0);
  const [events] = useState(createRecorderEvents);

  const grabMic = (): Promise<MediaStream> => {
    return navigator.mediaDevices.getUserMedia({
      audio: {
        sampleRate: 44100,
        channelCount: 1,
        noiseSuppression: false,
        echoCancellation: false,
        autoGainControl: false,
      },
    });
  };

  const releaseMic = () => {
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
  };

  const _monitorStreamDb = async (stream: MediaStream) => {
    const audioCtx = new AudioContext();
    audioCtxRef.current = audioCtx;
    const source = audioCtx.createMediaStreamSource(stream);
    const analyzer = audioCtx.createAnalyser();
    analyzer.fftSize = 1024;
    source.connect(analyzer);
    analyzerRef.current = analyzer;

    const buffer = new Float32Array(analyzer.fftSize);
    levelIntervalRef.current = window.setInterval(() => {
      analyzer.getFloatTimeDomainData(buffer);
      let sum = 0;
      for (let i = 0; i < buffer.length; i++) {
        sum += buffer[i] * buffer[i];
      }
      const rms = Math.sqrt(sum / buffer.length);
      const level = Math.round(rmsToAudioLevel(rms) * 100) / 100;
      setAudioLevel(level);
    }, AUDIO_LEVEL_INTERVAL_MS);
  };

  // Monitor for changes in recording duration every Xms (less than a second to pick up on weird time discrepancies)
  const _monitorDuration = () => {
    durationIntervalRef.current = window.setInterval(() => {
      const audioSource = audioSourceRef.current;
      if (!audioSource || audioSource.paused) {
        return;
      }
      const recordedSec = Math.ceil(recordedSecondsRef.current);
      setDurationSec(recordedSec);

      if (recordedSec >= MAX_RECORDING_SEC) {
        pause();
        config?.onDurationLimitReached();
      }
    }, 500);
  };

  const _cleanup = () => {
    if (levelIntervalRef.current) {
      clearInterval(levelIntervalRef.current);
      levelIntervalRef.current = null;
    }
    if (durationIntervalRef.current) {
      clearInterval(durationIntervalRef.current);
      durationIntervalRef.current = null;
      recordedSecondsRef.current = 0;
      setDurationSec(0);
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    analyzerRef.current = null;
    setAudioLevel(0);
  };

  const _openMicAndStartOutput = async (options: StartRecordingOptions) => {
    const stream = await grabMic();
    micStreamRef.current = stream;

    _monitorStreamDb(stream);
    _monitorDuration();

    // Basically, we're gonna be writing bits to a buffer during recording, then finalizing the buffer into a
    // valid .mp4 file
    const target = new BufferTarget();
    targetRef.current = target;

    const output = new Output({
      format: new Mp4OutputFormat({ fastStart: "in-memory" }),
      target,
    });
    outputRef.current = output;

    events.emitStart(options);

    // Here, we're doing some Mediabunny shenanigans to take our stream (the user's mic)
    // and create a Mediabunny AudioSource to use to write to that buffer. All the writing
    // happens in stop()
    const audioTrack = stream.getAudioTracks()[0];
    const audioSource = new MediaStreamAudioTrackSource(audioTrack, {
      codec: "aac",
      quality: new Quality({ bitrate: 128_000 }),
      onEncodedPacket: (packet, meta) => {
        // during packet encoding is our only hook into recording duration
        recordedSecondsRef.current = packet.timestamp + packet.duration;
        events.emitEncodedPacket(packet, meta);
      },
    });
    output.addAudioTrack(audioSource);
    audioSourceRef.current = audioSource;
    audioSource.errorPromise.catch((error) => {
      Sentry.logger.error("recording.source.error", { error: String(error) });
      Sentry.captureException(error);
    });
    await output.start();
  };

  const start = async (options: StartRecordingOptions = {}): Promise<void> => {
    // Some browsers (Firefox) can't encode AAC, so we can leverage
    // Mediabunny's own AAC encoder
    if (!(await canEncodeAudio("aac"))) {
      registerAacEncoder();
    }

    setDurationSec(0);
    recordedSecondsRef.current = 0;

    try {
      await _openMicAndStartOutput(options);
    } catch (err) {
      // Release the mic and level monitor if we failed partway through. Log but
      // swallow any discard error so the original start error still propagates.
      await discard().catch((discardErr) => {
        Sentry.captureException(discardErr);
      });
      throw err;
    }

    setRecorderState("recording");
  };

  const stop = async (): Promise<void> => {
    const output = outputRef.current;

    _cleanup();
    releaseMic();
    if (!output || output.state !== "started") {
      events.emitFinalize();
      setRecorderState("idle");
      return;
    }

    try {
      await finalizeWithDiagnostics(output);
    } finally {
      // After finalize, so listeners have seen every packet the encoder flushed.
      events.emitFinalize();
    }

    setRecorderState("idle");
  };

  const finalizeWithDiagnostics = async (
    output: Output<Mp4OutputFormat, BufferTarget>,
  ) => {
    const audioSource = audioSourceRef.current;
    const canEncodeAac = await canEncodeAudio("aac");
    const startedAt = performance.now();
    Sentry.logger.info("recording.finalize.begin", {
      canEncodeAac,
      hasTrackProcessor: "MediaStreamTrackProcessor" in window,
      durationSec,
    });

    let timeoutId: number | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timeoutId = window.setTimeout(() => {
        Sentry.logger.error("recording.finalize.timeout", {
          canEncodeAac,
          ...finalizeDiagnostics(audioSource),
        });
        reject(
          new Error(
            `Recording finalize timed out after ${FINALIZE_TIMEOUT_MS}ms`,
          ),
        );
      }, FINALIZE_TIMEOUT_MS);
    });
    try {
      await Promise.race([output.finalize(), timeout]);
    } finally {
      window.clearTimeout(timeoutId);
    }

    Sentry.logger.info("recording.finalize.done", {
      elapsedMs: Math.round(performance.now() - startedAt),
    });
  };

  const getUrl = (): string | null => {
    const target = targetRef.current;

    if (!target?.buffer) return null;

    const blob = new Blob([target.buffer], { type: "audio/mp4" });
    const url = URL.createObjectURL(blob);
    return url;
  };

  const resume = () => {
    const audioSource = audioSourceRef.current;
    if (!audioSource) {
      return;
    }

    setRecorderState("recording");
    audioSource.resume();
    events.emitResume();
  };

  const pause = () => {
    const audioSource = audioSourceRef.current;

    if (!audioSource) {
      return;
    }

    setRecorderState("paused");
    audioSource.pause();
    events.emitPause();
  };

  const discard = async () => {
    const output = outputRef.current;
    if (output && output.state === "started") {
      await output.cancel();
    }
    events.emitDiscard();
    _cleanup();
    releaseMic();
    setRecorderState("idle");
    outputRef.current = null;
    targetRef.current = null;
  };

  return {
    start,
    stop,
    getUrl,
    discard,
    resume,
    pause,
    state: recorderState,
    audioLevel,
    events,
    durationMs: Math.ceil(durationSec * 1000),
  };
}
