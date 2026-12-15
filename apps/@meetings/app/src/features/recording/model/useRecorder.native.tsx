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
import {
  AudioStudioModule,
  RecordingConfig,
  useAudioRecorder,
} from "@siteed/audio-studio";
import { CodedError } from "expo";
import * as FileSystem from "expo-file-system/legacy";
import { useRef, useState } from "react";
import { Alert, Linking, Platform } from "react-native";

import { useSnackbar } from "~@meetings/app/shared/ui/Snackbar";

import {
  AUDIO_LEVEL_INTERVAL_MS,
  MAX_RECORDING_MS,
  PCM_STREAM_INTERVAL_MS,
  RECORDING_SAMPLE_RATE,
} from "../config";
import { dbToAudioLevel } from "../lib/audioLevel";
import { configureAudioMode } from "../lib/audioMode";
import { RecorderState } from "./recorderStates";
import {
  AudioRecorder,
  AudioRecorderProps,
  StartRecordingOptions,
} from "./types";
import { createRecorderEvents } from "./useRecorderListener";

// Reference: https://deeeed.github.io/audiolab/docs/api-reference/recording-config/
const RECORDING_CONFIG: RecordingConfig = {
  sampleRate: RECORDING_SAMPLE_RATE,
  channels: 1,
  encoding: "pcm_16bit",
  // Disabling primary means we don't save the massive .wav file, only the
  // compressed m4a.
  output: {
    primary: { enabled: false },
    compressed: { enabled: true, format: "aac", bitrate: 48_000 },
  },
  ios: {
    audioSession: {
      category: "PlayAndRecord",
      mode: "Default",
      categoryOptions: ["MixWithOthers", "DefaultToSpeaker", "AllowBluetooth"],
    },
  },
  enableProcessing: true,
  intervalAnalysis: AUDIO_LEVEL_INTERVAL_MS,
  // Only the latest level is needed, so a long meeting doesn't keep every
  // analysis point in memory.
  keepFullAnalysis: false,
  maxDurationMs: MAX_RECORDING_MS,
};

/**
 * Turns a chunk of audio-studio's streamed audio back into raw PCM bytes.
 *
 * Audio-studio sends each chunk of recorded audio across as a base64
 * string. Listeners such as live transcription need the bytes themselves,
 * so this decodes the string back into them.
 */
function decodePcmChunk(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes.buffer;
}

export function useRecorder({
  config,
}: AudioRecorderProps = {}): AudioRecorder {
  const recorder = useAudioRecorder();
  const [audioLevel, setAudioLevel] = useState(0);
  const recordingUriRef = useRef<string | null>(null);
  const allowsBackgroundRecordingRef = useRef(false);
  const hasWarnedBackgroundRef = useRef(false);
  const { showSnackbar } = useSnackbar();
  const [events] = useState(createRecorderEvents);

  // The native recorder keeps isRecording true while paused, so isPaused has
  // to be checked first.
  let state: RecorderState = "idle";
  if (recorder.isPaused) {
    state = "paused";
  } else if (recorder.isRecording) {
    state = "recording";
  }

  const pause = () => {
    recorder.pauseRecording().catch((error) => {
      Sentry.logger.warn("recording.pause.failed", { error: String(error) });
    });
    events.emitPause();
  };

  const resume = () => {
    recorder.resumeRecording().catch((error) => {
      Sentry.logger.warn("recording.resume.failed", { error: String(error) });
    });
    events.emitResume();
  };

  const start = async (options: StartRecordingOptions = {}): Promise<void> => {
    await handleRecordingPermissions();
    recordingUriRef.current = null;

    try {
      events.emitStart(options);

      await recorder.startRecording({
        ...RECORDING_CONFIG,
        // AKA Record in background:
        keepAwake: allowsBackgroundRecordingRef.current,
        // Android must show a notification while recording in the background.
        // Without this, the library's service shows one with no text.
        showNotification:
          Platform.OS === "android" && allowsBackgroundRecordingRef.current,
        notification: {
          title: "Recording your meeting",
          text: "Return to the app to pause or finish.",
          // We disable notification-level actions so react can handle
          // state properly during meeting state changes
          android: { showPauseResumeActions: false },
        },
        onAudioAnalysis: async ({ dataPoints }) => {
          const latest = dataPoints[dataPoints.length - 1];

          if (latest) {
            setAudioLevel(dbToAudioLevel(latest.dB));
          }
        },
        onMaxDurationReached: () => {
          pause();
          config?.onDurationLimitReached();
        },
        ...(options.liveTranscription && {
          interval: PCM_STREAM_INTERVAL_MS,
          onAudioStream: async ({ data }) => {
            // Always a base64 string on native. The type also allows the
            // Float32Array audio-studio passes on web.
            if (typeof data === "string") {
              events.emitPcmAudio(decodePcmChunk(data));
            }
          },
        }),
      });
    } catch (err) {
      await discard().catch((discardErr) => {
        Sentry.captureException(discardErr);
      });
      throw err;
    }
  };

  const handleRecordingPermissions = async (): Promise<void> => {
    const permission = await AudioStudioModule.requestPermissionsAsync();

    if (!permission.granted) {
      const { canAskAgain } = await AudioStudioModule.getPermissionsAsync();
      if (!canAskAgain) {
        Alert.alert(
          "Permission to access microphone was denied",
          "Please enable microphone access in Settings.",
          [
            { text: "Cancel", style: "cancel" },
            { text: "Open Settings", onPress: () => Linking.openSettings() },
          ],
        );
      }

      throw new CodedError(
        "PERMISSION_DENIED",
        "Microphone permission not granted",
      );
    }

    if (!allowsBackgroundRecordingRef.current) {
      const { allowsBackgroundRecording } = await configureAudioMode();
      allowsBackgroundRecordingRef.current = allowsBackgroundRecording;

      if (!allowsBackgroundRecording && !hasWarnedBackgroundRef.current) {
        hasWarnedBackgroundRef.current = true;
        showSnackbar(
          "Notifications are turned off, so this recording will stop if you leave the app. Enable notifications in Settings to keep recording in the background.",
          6000,
        );
      }
    }
  };

  const stop = async (): Promise<void> => {
    const recording = await recorder.stopRecording();
    // We only have access to the compressed file's URI at stop time,
    // which is why we have this ref.
    recordingUriRef.current =
      recording.compression?.compressedFileUri ?? recording.fileUri;
    events.emitFinalize();
  };

  const getUrl = (): string | null => {
    return recordingUriRef.current;
  };

  const discard = async () => {
    events.emitDiscard();

    // Stops directly instead of through stop(), so listeners see only the
    // discard and not a finalize too.
    if (state !== "idle") {
      const recording = await recorder.stopRecording();
      recordingUriRef.current =
        recording.compression?.compressedFileUri ?? recording.fileUri;
    }

    const uri = recordingUriRef.current;
    recordingUriRef.current = null;

    if (uri) {
      await FileSystem.deleteAsync(uri, { idempotent: true });
    }
  };

  return {
    start,
    stop,
    getUrl,
    discard,
    pause,
    resume,
    state,
    audioLevel: state === "recording" ? audioLevel : 0,
    events,
    durationMs: recorder.durationMs,
  };
}
