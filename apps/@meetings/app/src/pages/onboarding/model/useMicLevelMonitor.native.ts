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

import { AudioStudioModule, useAudioRecorder } from "@siteed/audio-studio";
import { useCallback, useEffect, useState } from "react";

import {
  AUDIO_LEVEL_INTERVAL_MS,
  dbToAudioLevel,
  MicErrorType,
} from "~@meetings/app/features/recording";

// TODO: MM-741 Should replace this hook entirely.
export function useMicLevelMonitor() {
  const recorder = useAudioRecorder();
  const [level, setLevel] = useState(0);
  const [errorType, setErrorType] = useState<MicErrorType | null>(null);

  // Unmounting runs the first render's stop, before isRecording was true, so
  // this stops unconditionally instead of checking it.
  const stop = useCallback(async () => {
    try {
      await recorder.stopRecording();
    } catch {
      // Nothing was recording.
    }
  }, [recorder]);

  const start = useCallback(async () => {
    const permission = await AudioStudioModule.requestPermissionsAsync();
    if (!permission.granted) {
      setErrorType("permission-denied");
      return;
    }

    try {
      // Only the levels are needed, so nothing is written to disk.
      await recorder.startRecording({
        sampleRate: 44100,
        channels: 1,
        output: { primary: { enabled: false } },
        enableProcessing: true,
        intervalAnalysis: AUDIO_LEVEL_INTERVAL_MS,
        keepFullAnalysis: false,
        onAudioAnalysis: async ({ dataPoints }) => {
          const latest = dataPoints[dataPoints.length - 1];

          if (latest) {
            setLevel(dbToAudioLevel(latest.dB));
          }
        },
      });
      setErrorType(null);
    } catch {
      setErrorType("in-use");
    }
  }, [recorder]);

  useEffect(() => {
    start();
    return () => {
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const retry = useCallback(async () => {
    setErrorType(null);
    await start();
  }, [start]);

  return {
    audioLevel: recorder.isRecording ? level : 0,
    errorType,
    retry,
  };
}
