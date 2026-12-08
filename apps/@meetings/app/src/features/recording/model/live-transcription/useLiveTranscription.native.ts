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

import { trpc } from "~@meetings/app/shared/api";

import { RECORDING_SAMPLE_RATE } from "../../config";
import { openAssemblyAiStream } from "../../lib/live-transcription/assemblyaiSocket";
import { AssemblyAiStream } from "../../lib/live-transcription/types";
import { RecorderEvents, useRecorderListener } from "../useRecorderListener";
import {
  IDLE_TRANSCRIPT,
  LiveTranscriptionStatus,
  LiveTranscriptState,
  TranscriptUpdater,
} from "./types";

/**
 * On mobile, this is simpler than web.
 *
 * The native recorder (audio-studio) hands us the raw audio it records as
 * 16-bit PCM, in roughly 100ms chunks, for recordings started with
 * liveTranscription. PCM is AssemblyAI's default streaming format, so each
 * chunk goes straight to AssemblyAI as it arrives. There's no repackaging step
 * like web's ADTS, and no batching, since 100ms is within AssemblyAI's limits.
 *
 * The trade-off is size: raw audio at RECORDING_SAMPLE_RATE is about 705 kbps
 * of upload, several times web's compressed stream.
 */

type StreamingTranscriptionSession = {
  closed: boolean;
  stream: AssemblyAiStream;
  updateTranscript: TranscriptUpdater;
};

function setSessionStatus(
  session: StreamingTranscriptionSession,
  status: LiveTranscriptionStatus,
) {
  session.updateTranscript((prev) => ({ ...prev, status }));
}

async function openStreamingTranscription({
  getToken,
  updateTranscript,
}: {
  getToken: () => Promise<{ token: string }>;
  updateTranscript: TranscriptUpdater;
}) {
  const { token } = await getToken();

  let session: StreamingTranscriptionSession | null = null;
  const stream = await openAssemblyAiStream({
    token,
    encoding: "pcm_s16le",
    sampleRate: RECORDING_SAMPLE_RATE,
    onTurns: (turns) => {
      updateTranscript((prev) => ({ ...prev, turns }));
    },
    onError: (error) => {
      console.error("[liveTranscription] Session failed:", error);

      if (session && !session.closed) {
        setSessionStatus(session, "error");
      }
    },
  });

  session = { closed: false, stream, updateTranscript };
  setSessionStatus(session, "listening");
  return session;
}

function closeStreamingTranscription(session: StreamingTranscriptionSession) {
  if (session.closed) {
    return;
  }

  session.closed = true;
  setSessionStatus(session, "idle");

  void session.stream.close();
}

export function useLiveTranscription(
  events: RecorderEvents,
): LiveTranscriptState {
  const { mutateAsync: getToken } =
    trpc.v1.micCheck.createStreamingToken.useMutation();

  const transcript = useRecorderListener(
    events,
    IDLE_TRANSCRIPT,
    (setTranscript) => {
      let session: StreamingTranscriptionSession | null = null;
      let recordingId = 0;
      // Audio recorded while connecting, sent once the session is ready.
      let pendingAudio: ArrayBuffer[] | null = null;

      return {
        async onStart({ liveTranscription }) {
          if (session) {
            closeStreamingTranscription(session);
          }

          session = null;
          pendingAudio = null;
          const thisRecording = ++recordingId;
          setTranscript(IDLE_TRANSCRIPT);

          if (!liveTranscription) {
            return;
          }

          pendingAudio = [];
          setTranscript({ turns: [], status: "connecting" });
          try {
            const connected = await openStreamingTranscription({
              getToken,
              updateTranscript: (change) => {
                if (recordingId === thisRecording) {
                  setTranscript(change);
                }
              },
            });

            if (recordingId !== thisRecording) {
              closeStreamingTranscription(connected);
              return;
            }

            session = connected;

            for (const pcm of pendingAudio ?? []) {
              connected.stream.sendAudio(pcm);
            }
            pendingAudio = null;
          } catch (error) {
            console.error("[liveTranscription] Failed to connect:", error);

            // Recording carries on; there's just no transcript.
            if (recordingId === thisRecording) {
              pendingAudio = null;
              setTranscript((prev) => ({ ...prev, status: "error" }));
            }
          }
        },
        onPcmAudio(pcm) {
          if (session && !session.closed) {
            session.stream.sendAudio(pcm);
          } else if (pendingAudio) {
            pendingAudio.push(pcm);
          }
        },
        onFinalize() {
          if (session) {
            closeStreamingTranscription(session);
          } else {
            // Still connecting: let the session close itself when it arrives.
            recordingId++;
          }

          pendingAudio = null;
        },
        onDiscard() {
          if (session) {
            closeStreamingTranscription(session);
          }

          session = null;
          pendingAudio = null;
          recordingId++;
          setTranscript(IDLE_TRANSCRIPT);
        },
      };
    },
  );

  return { transcript };
}
