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

import {
  AdtsOutputFormat,
  EncodedAudioPacketSource,
  EncodedPacket,
  NullTarget,
  Output,
} from "mediabunny";

import { trpc } from "~@meetings/app/shared/api";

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
 * To properly understand this file, you need a brief primer on audio formats/codecs.
 *
 * To make a long story short, in Meetings, we have, currently, settled on the
 * MP4 file format. This is because it is supported everywhere we support meetings:
 * Chrome, Firefox, Safari, iOS, and Android. So, when we record and save a meeting, we save
 * it as an MP4 (a very standard media format)
 *
 * HOWEVER, the first bit of complexity is that you don't just "record" an MP4 file.
 * MP4 is a file format, but you can't record audio "into" an MP4. When recording is happening,
 * we are encoding the audio received with a codec. One of those codecs is AAC, which MP4 accepts.
 *
 * AAC is a lossy audio encoder (https://en.wikipedia.org/wiki/Advanced_Audio_Coding)
 * We chose it (on web through Mediabunny) specifically BECAUSE it's lossy, which means
 * we can compress the audio down and decrease file sizes -- important in browsers with
 * limited capacity, especially on potentially quite low-end laptops and other field devices.
 *
 * So, during recording, we are CREATING AAC "Frames", which are just chunks of byte data in the
 * format AAC expects. Sounds great, right?
 *
 * WRONG! Because AssemblyAI doesn't accept bare AAC for its live transcription API! This is because
 * AAC is not meant to be broken up into chunks. It contains valuable metadata at specific
 * points in its bytecode that tell whoever is consuming it "hey man this is the sample rate
 * this audio was recorded at and also the duration of each frame blah blah blah".
 *
 * What AssemblyAI expects in the case of AAC audio is that we frame the AAC audio in a format
 * called ADTS. ADTS is just AAC, but with header information bundled with each and every frame.
 * This way, AssemblyAI can get valuable information about the audio frames as they come in
 * (sample rate, etc), and everyone can be happy and work together.
 *
 * What this means is that this file does some weird stuff to handle the work of converting our
 * AAC recording stream into an ADTS audio-streaming-stream.
 *
 * For a tl;dr, I found this Claude analogy actually quite helpful:
 *
 * Claude:
 *  "AAC frames are pages of text. An MP4 is a bound book with a table of
 *  contents at the front, which can only be written once every page exists. ADTS is
 *  the same pages loose, each with a header saying which book it belongs to
 *  and how long it is, so you can hand them over one at a time as they're
 *  written."
 *
 * ADTS header layout: https://wiki.multimedia.cx/index.php/ADTS
 */

type StreamingTranscriptionSession = {
  closed: boolean;
  stream: AssemblyAiStream;
  updateTranscript: TranscriptUpdater;
  adtsOutput: Output;
  aacInput: EncodedAudioPacketSource;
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
    encoding: "aac",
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

  // Mediabunny's input for the recorder's AAC packets.
  const aacInput = new EncodedAudioPacketSource("aac");

  // Wraps each AAC packet in an ADTS header and hands the frame to onFrame.
  // The NullTarget discards the file itself, which the recorder saves
  // separately.
  const adtsOutput = new Output({
    format: new AdtsOutputFormat({
      onFrame: (audioFrame) => stream.sendAudio(audioFrame.slice().buffer),
    }),
    target: new NullTarget(),
  });

  // Hook up our audio in to our audio out
  adtsOutput.addAudioTrack(aacInput);
  // ... and start the output
  try {
    await adtsOutput.start();
  } catch (error) {
    void stream.close();
    throw error;
  }

  session = { closed: false, stream, updateTranscript, aacInput, adtsOutput };
  setSessionStatus(session, "listening");
  return session;
}

function closeStreamingTranscription(session: StreamingTranscriptionSession) {
  if (session.closed) {
    return;
  }

  session.closed = true;
  setSessionStatus(session, "idle");

  void session.adtsOutput.cancel();
  void session.stream.close();
}

type PendingPacket = {
  packet: EncodedPacket;
  meta: EncodedAudioChunkMetadata | undefined;
};

function addPacket(
  session: StreamingTranscriptionSession,
  packet: EncodedPacket,
  meta: EncodedAudioChunkMetadata | undefined,
) {
  session.aacInput.add(packet, meta).catch((error) => {
    console.error("[liveTranscription] Couldn't add audio:", error);

    closeStreamingTranscription(session);
    setSessionStatus(session, "error");
  });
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
      let pendingPackets: PendingPacket[] | null = null;

      return {
        async onStart({ liveTranscription }) {
          if (session) {
            closeStreamingTranscription(session);
          }

          session = null;
          pendingPackets = null;
          const thisRecording = ++recordingId;
          setTranscript(IDLE_TRANSCRIPT);

          if (!liveTranscription) {
            return;
          }

          pendingPackets = [];
          setTranscript({ turns: [], status: "connecting" });
          try {
            const connected = await openStreamingTranscription({
              getToken,
              updateTranscript: (change) => {
                if (recordingId === thisRecording) setTranscript(change);
              },
            });

            if (recordingId !== thisRecording) {
              closeStreamingTranscription(connected);
              return;
            }

            session = connected;

            for (const { packet, meta } of pendingPackets ?? []) {
              addPacket(connected, packet, meta);
            }
            pendingPackets = null;
          } catch (error) {
            console.error("[liveTranscription] Failed to connect:", error);

            // Recording carries on; there's just no transcript.
            if (recordingId === thisRecording) {
              pendingPackets = null;
              setTranscript((prev) => ({ ...prev, status: "error" }));
            }
          }
        },
        onEncodedPacket(packet, meta) {
          if (session && !session.closed) {
            addPacket(session, packet, meta);
          } else if (pendingPackets) {
            pendingPackets.push({ packet, meta });
          }
        },
        onFinalize() {
          if (session) {
            closeStreamingTranscription(session);
          } else {
            // Still connecting: let the session close itself when it arrives.
            recordingId++;
          }

          pendingPackets = null;
        },
        onDiscard() {
          if (session) {
            closeStreamingTranscription(session);
          }

          session = null;
          pendingPackets = null;
          recordingId++;
          setTranscript(IDLE_TRANSCRIPT);
        },
      };
    },
  );
  return { transcript };
}
