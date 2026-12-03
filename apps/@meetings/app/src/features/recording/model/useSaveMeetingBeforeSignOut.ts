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
import { useEffect, useRef } from "react";
import { Platform } from "react-native";

import {
  useEndMeeting,
  useMeetingEventQueue,
} from "~@meetings/app/entities/meeting";
import { useSignOutStore } from "~@meetings/app/shared/lib/auth";

import { useActiveMeetingStore } from "./activeMeetingStore";
import type { RecorderState } from "./recorderStates";

/**
 * Saves the open meeting to the offline queue before sign-out, so its
 * recording and notes upload after the user signs back in instead of being
 * lost when the recorder unmounts.
 *
 * Args:
 *   finalizeRecording: stops the recorder and returns the recording's URL.
 *   recorderState: the recorder's current state, used to tell when it last
 *     stopped capturing audio.
 *   durationMs: how much audio the recorder has captured.
 */
export function useSaveMeetingBeforeSignOut(
  finalizeRecording: () => Promise<string>,
  recorderState: RecorderState,
  durationMs: number,
) {
  const endMeeting = useEndMeeting();
  const { flush: flushEventQueue } = useMeetingEventQueue();
  const setSaveOpenMeeting = useSignOutStore(
    (state) => state.setSaveOpenMeeting,
  );

  // When the recorder last stopped capturing audio, through a pause, the
  // duration cap, or an interruption such as a phone call. If the user signs
  // out before the meeting is finished, we want to record what time the
  // recording actually stopped, not the sign-out time.
  const recordingStoppedAtRef = useRef<Date | null>(null);
  useEffect(
    function trackRecordingStoppedAt() {
      if (recorderState === "recording") {
        recordingStoppedAtRef.current = null;
      } else if (recordingStoppedAtRef.current === null) {
        recordingStoppedAtRef.current = new Date();
      }
    },
    [recorderState],
  );

  const saveOpenMeeting = async () => {
    const { meetingId, person, personType, note, cleanup, isClosing } =
      useActiveMeetingStore.getState();
    if (!meetingId) return;
    // End or Discard is already finishing this meeting, so saving it here too
    // would queue it twice.
    if (isClosing) {
      Sentry.logger.info("meeting.save_before_sign_out.skipped", { meetingId });
      return;
    }
    if (!person || !personType) {
      throw new Error(
        `Open meeting ${meetingId} is missing its person, so it can't be saved before sign-out.`,
      );
    }

    Sentry.logger.info("meeting.save_before_sign_out.start", { meetingId });
    const endTime = recordingStoppedAtRef.current ?? new Date();
    // Native reports the duration with a fraction of a millisecond.
    const roundedDuration = Math.round(durationMs);
    const recordingUrl = await finalizeRecording();
    // Web keeps the recording as a blob; native keeps a file URI.
    const audio =
      Platform.OS === "web"
        ? { audioBlob: await fetch(recordingUrl).then((r) => r.blob()) }
        : { audioUri: recordingUrl };
    await endMeeting.mutateAsync({
      meetingId,
      personId: person.personId,
      personType,
      endTime,
      userNotepadNotes: note || undefined,
      ...audio,
      person,
      queueForRetry: true,
      durationMs: roundedDuration > 0 ? roundedDuration : undefined,
    });
    await flushEventQueue();
    cleanup();
    Sentry.logger.info("meeting.save_before_sign_out.done", { meetingId });
  };

  // The code that signs the user out sits above the recorder and can't import
  // it, so this hands it the save. saveOpenMeeting uses the recorder and
  // endMeeting from the render that created it, and those change when the
  // recorder or signed-in user does. Setting it after every render means
  // sign-out calls a version with the current ones.
  useEffect(() => setSaveOpenMeeting(saveOpenMeeting));
}
