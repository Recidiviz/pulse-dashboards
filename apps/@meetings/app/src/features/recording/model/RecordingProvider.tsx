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
import { useAudioPlayer } from "expo-audio";
import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import pingSound from "~@meetings/app/shared/assets/sounds/ping.wav";
import { useSnackbar } from "~@meetings/app/shared/ui/Snackbar";

import { MAX_RECORDING_MIN } from "../config";
import { getMicError, MIC_ERROR_MESSAGES, MicErrorType } from "../lib/micError";
import { useActiveMeetingStore } from "./activeMeetingStore";
import { LiveTranscript } from "./live-transcription/types";
import { useLiveTranscription } from "./live-transcription/useLiveTranscription";
import { RecorderState } from "./recorderStates";
import { StartRecordingOptions } from "./types";
import { useLeavePageWarning } from "./useLeavePageWarning";
import { useRecorder } from "./useRecorder";
import {
  type RecordingControlsSource,
  useTrackRecordingEvent,
} from "./useRecordingAnalytics";
import { useSaveMeetingBeforeSignOut } from "./useSaveMeetingBeforeSignOut";
import { useScreenWakeLock } from "./useScreenWakeLock";

/**
 * Pass `source` when the user pressed a pause or resume button, so the press
 * is tracked. Leave it out when the app pauses or resumes on its own, e.g.
 * around the End meeting prompt.
 */
type PauseResumeOptions = { source?: RecordingControlsSource };

type RecordingContextValue = {
  state: RecorderState;
  audioLevel: number;
  tryStartRecording: (
    options?: StartRecordingOptions,
  ) => Promise<MicErrorType | null>;
  pauseRecording: (options?: PauseResumeOptions) => void;
  resumeRecording: (options?: PauseResumeOptions) => void;
  finalizeRecording: () => Promise<string>;
  discardRecording: () => Promise<void>;
  durationMs: number;
  durationReached: boolean;
  transcript: LiveTranscript;
  pausable: boolean;
  resumable: boolean;
};

const RecordingContext = createContext<RecordingContextValue | null>(null);

export function useAudioRecording() {
  const ctx = useContext(RecordingContext);
  if (!ctx) {
    throw new Error(
      "useAudioRecording must be used within <RecordingProvider>",
    );
  }
  return ctx;
}

const DUR_REACHED_MSG = `You have reached the ${MAX_RECORDING_MIN} minute maximum for this recording. Please save and record another meeting if you need to continue.`;
const RECOVERABLE_ERROR_MSG =
  "Recording stopped because of an error. Click Save Meeting to keep what was recorded.";
const RECOVERABLE_ERROR_MSG_DURATION_MS = 10_000;

const RESUMABLE_STATES: RecorderState[] = ["paused"];
const PAUSABLE_STATES: RecorderState[] = ["recording"];

export function RecordingProvider({ children }: { children: ReactNode }) {
  const { showSnackbar } = useSnackbar();
  const ping = useAudioPlayer(pingSound);
  const { markActivity } = useActiveMeetingStore();
  const [durationReached, setDurationReached] = useState(false);
  const trackRecordingEvent = useTrackRecordingEvent();
  const startupRef = useRef(false);

  const onDurationLimitReached = () => {
    ping.play();
    showSnackbar(DUR_REACHED_MSG);
    setDurationReached(true);
  };

  const onRecoverableError = () => {
    showSnackbar(RECOVERABLE_ERROR_MSG, RECOVERABLE_ERROR_MSG_DURATION_MS);
  };

  const recorder = useRecorder({
    config: { onDurationLimitReached, onRecoverableError },
  });
  const { transcript } = useLiveTranscription(recorder.events);

  useLeavePageWarning(recorder.state !== "idle");
  useScreenWakeLock(recorder.state === "recording");

  useEffect(
    function resetStartupWatcher() {
      // Can't be starting up if we're not in an idle state
      if (recorder.state !== "idle") {
        startupRef.current = false;
      }
    },
    [recorder.state],
  );

  // Returns why the recorder failed to start, or null if it started.
  const tryStartRecording = async (
    options?: StartRecordingOptions,
  ): Promise<MicErrorType | null> => {
    if (startupRef.current) {
      // We're currently starting up, so just ignore the request!
      return "in-use";
    }

    if (recorder.state !== "idle") {
      showSnackbar(
        "Please end your current recording before starting a new one!",
      );
      Sentry.logger.warn("recording.start.already_recording");
      return "in-use";
    }

    startupRef.current = true;
    try {
      setDurationReached(false);
      await recorder.start(options);
      markActivity();
      Sentry.logger.info("recording.start");
      return null;
    } catch (err) {
      startupRef.current = false;

      const micError = getMicError(err);
      const { title, message } = MIC_ERROR_MESSAGES[micError.type];
      showSnackbar(`${title}: ${message}`, 6000);
      Sentry.logger.error("recording.start.error", {
        micError: micError.type,
        errorCode: micError.code,
        errorName: micError.name,
        errorMessage: micError.message,
      });
      Sentry.captureException(err, { tags: { mic_error: micError.type } });

      return micError.type;
    }
  };

  const pauseRecording = ({ source }: PauseResumeOptions = {}) => {
    if (!PAUSABLE_STATES.includes(recorder.state)) {
      return;
    }

    recorder.pause();
    markActivity();
    Sentry.logger.info("recording.pause");
    if (source) trackRecordingEvent("recording_paused", { source });
  };

  const resumeRecording = ({ source }: PauseResumeOptions = {}) => {
    if (!RESUMABLE_STATES.includes(recorder.state)) {
      return;
    }

    if (durationReached) {
      showSnackbar(DUR_REACHED_MSG);
      return;
    }

    recorder.resume();
    markActivity();
    Sentry.logger.info("recording.resume");
    if (source) trackRecordingEvent("recording_resumed", { source });
  };

  const finalizeRecording = async (): Promise<string> => {
    try {
      await recorder.stop();
      const url = await recorder.getUrl();
      if (!url) {
        throw new Error(
          "No URL provided when finalizing recording; recorder may never had been started",
        );
      }
      Sentry.logger.info("recording.finalized");
      return url;
    } catch (e) {
      // Intentionally differentiating the two snackbars so a user could potentially
      // tell us which of these errors threw.
      Sentry.logger.error("recording.finalized.exception");
      Sentry.captureException(e);
      showSnackbar("A fatal error occured.");

      throw e;
    } finally {
      setDurationReached(false);
    }
  };

  useSaveMeetingBeforeSignOut(
    finalizeRecording,
    recorder.state,
    recorder.durationMs,
  );

  const discardRecording = async () => {
    await recorder.discard();
    setDurationReached(false);
  };

  return (
    <RecordingContext.Provider
      value={{
        state: recorder.state,
        audioLevel: recorder.audioLevel,
        tryStartRecording,
        pauseRecording,
        finalizeRecording,
        discardRecording,
        resumeRecording,
        transcript,
        durationMs: recorder.durationMs,
        durationReached,
        resumable: RESUMABLE_STATES.includes(recorder.state),
        pausable: PAUSABLE_STATES.includes(recorder.state),
      }}
    >
      {children}
    </RecordingContext.Provider>
  );
}
