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

import { match, P } from "ts-pattern";

import { WebSocketCloseCode } from "~websocket-close-codes";

import {
  MAX_TURNS,
  STREAMING_CONNECT_TIMEOUT_MS,
  STREAMING_SPEECH_MODEL,
  STREAMING_TERMINATE_TIMEOUT_MS,
} from "../../config";
import { TranscriptTurn } from "../../model/live-transcription/types";
import {
  assemblyAiMessageSchema,
  AssemblyAiStream,
  AssemblyAiStreamOptions,
  StreamingTurnEvent,
} from "./types";

/**
 * Talks to AssemblyAI's streaming API over a plain WebSocket. AssemblyAI's SDK
 * doesn't support React Native, and its browser build crashes on load under
 * Metro, so the app uses the documented protocol directly:
 * https://www.assemblyai.com/docs/streaming/api-spec/streaming-websocket
 */

const STREAMING_URL = "wss://streaming.assemblyai.com/v3/ws";

function streamUrl({ token, encoding, sampleRate }: AssemblyAiStreamOptions) {
  const params = new URLSearchParams({
    token,
    encoding,
    speech_model: STREAMING_SPEECH_MODEL,
    format_turns: "true",
  });

  if (sampleRate) {
    params.set("sample_rate", String(sampleRate));
  }

  return `${STREAMING_URL}?${params.toString()}`;
}

function appendTurn(
  turns: TranscriptTurn[],
  newTurn: TranscriptTurn,
): TranscriptTurn[] {
  const appendedTurns = [...turns, newTurn];
  if (appendedTurns.length > MAX_TURNS) {
    return appendedTurns.slice(-MAX_TURNS);
  }

  return appendedTurns;
}

/**
 * Returns turns updated with a streaming Turn message. AssemblyAI resends the
 * same turn_order with longer text as the speaker talks, then once more with
 * punctuation and casing when the turn ends. For example, these messages:
 *
 *   { turn_order: 0, transcript: "testing one", end_of_turn: false, turn_is_formatted: false }
 *   { turn_order: 0, transcript: "testing one two", end_of_turn: true, turn_is_formatted: false }
 *   { turn_order: 0, transcript: "Testing one, two.", end_of_turn: true, turn_is_formatted: true }
 *   { turn_order: 1, transcript: "can you", end_of_turn: false, turn_is_formatted: false }
 *
 * produce these turns:
 *
 *   { id: "turn-0", text: "Testing one, two.", isFinal: true }
 *   { id: "turn-1", text: "can you", isFinal: false }
 */
export function updateTurns(
  turns: TranscriptTurn[],
  event: StreamingTurnEvent,
): TranscriptTurn[] {
  // No text on current turn
  if (!event.transcript) {
    return turns;
  }

  const id = `turn-${event.turn_order}`;
  const currentTurn: TranscriptTurn = {
    id,
    text: event.transcript,
    isFinal: event.end_of_turn && event.turn_is_formatted,
  };
  const index = turns.findIndex((t) => t.id === id);

  // New turn? Append, otherwise if we're done with this turn just return unchanged
  if (index === -1) {
    return appendTurn(turns, currentTurn);
  } else if (turns[index].isFinal) {
    return turns;
  }

  // An existing turn needs updated
  return turns.map((t, i) => (i === index ? currentTurn : t));
}

export function openAssemblyAiStream(
  options: AssemblyAiStreamOptions,
): Promise<AssemblyAiStream> {
  const socket = new WebSocket(streamUrl(options));
  socket.binaryType = "arraybuffer";

  let hasBegun = false;
  let turns: TranscriptTurn[] = [];
  let onTerminated: () => void = () => undefined;
  const terminated = new Promise<void>((resolve) => {
    onTerminated = resolve;
  });

  const stream: AssemblyAiStream = {
    sendAudio(audio) {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(audio);
      }
    },
    async close() {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: "Terminate" }));
        await Promise.race([
          terminated,
          new Promise((resolve) =>
            setTimeout(resolve, STREAMING_TERMINATE_TIMEOUT_MS),
          ),
        ]);
      }

      socket.close(WebSocketCloseCode.NormalClosure);
    },
  };

  return new Promise((resolve, reject) => {
    const connectTimeout = setTimeout(() => {
      reject(new Error("AssemblyAI streaming took too long to begin"));
      socket.close();
    }, STREAMING_CONNECT_TIMEOUT_MS);

    const fail = (error: Error) => {
      if (hasBegun) {
        options.onError(error);
      } else {
        clearTimeout(connectTimeout);
        reject(error);
      }
    };

    socket.onmessage = ({ data }) => {
      let json: unknown;
      try {
        json = JSON.parse(String(data));
      } catch {
        fail(new Error("AssemblyAI sent a message that isn't valid JSON"));
        return;
      }

      const parsedJson = assemblyAiMessageSchema.safeParse(json);
      if (!parsedJson.success) {
        const paths = parsedJson.error.issues.map((i) => i.path.join("."));
        fail(
          new Error(
            `AssemblyAI sent an unrecognized message (fields: ${paths.join(", ")})`,
          ),
        );
        return;
      }

      match(parsedJson.data)
        .with({ error: P.string }, ({ error }) => fail(new Error(error)))
        .with({ type: "Begin" }, () => {
          clearTimeout(connectTimeout);
          hasBegun = true;
          resolve(stream);
        })
        .with({ type: "Turn" }, (message) => {
          turns = updateTurns(turns, message);
          options.onTurns(turns);
        })
        .with({ type: "Termination" }, () => onTerminated())
        .with({ type: "SpeechStarted" }, () => {
          // Transcripts arrive in Turn messages, so this event needs no handling.
        })
        .exhaustive();
    };

    socket.onerror = () => {
      fail(new Error("AssemblyAI streaming connection failed"));
    };

    // AssemblyAI explains why it closed a session in the close reason.
    socket.onclose = ({ code, reason }) => {
      onTerminated();

      if (code !== WebSocketCloseCode.NormalClosure) {
        fail(
          new Error(`AssemblyAI streaming closed with code ${code}: ${reason}`),
        );
      }
    };
  });
}
