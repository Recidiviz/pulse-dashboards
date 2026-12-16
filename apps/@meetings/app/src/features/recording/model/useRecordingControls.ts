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

import { match } from "ts-pattern";

import { useActiveMeetingStore } from "./activeMeetingStore";
import { useAudioRecording } from "./RecordingProvider";

/**
 * Used to have consistency over how we reveal recording state across our web/mobile
 * recording components.
 */
export function useRecordingControls() {
  const { isClosing } = useActiveMeetingStore();
  const {
    state: recorderState,
    pausable,
    resumable,
    durationReached,
  } = useAudioRecording();

  const statusMessage = match(recorderState)
    .with("recording", () => "Recording in progress")
    .with("paused", () => "Recording paused")
    .with("recoverable_error", "idle", () => "Recording stopped")
    .exhaustive();

  return {
    statusMessage,
    stopLabel: recorderState === "recoverable_error" ? "Save Meeting" : "Stop",
    showResume: !pausable,
    resumeDisabled: isClosing || durationReached || !resumable,
  };
}
