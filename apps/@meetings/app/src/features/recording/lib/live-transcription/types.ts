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

import { z } from "zod";

import { TranscriptTurn } from "../../model/live-transcription/types";

export type AssemblyAiStream = {
  sendAudio: (audio: ArrayBuffer) => void;
  close: () => Promise<void>;
};

export type AssemblyAiStreamOptions = {
  token: string;
  encoding: "pcm_s16le" | "aac";
  // Required for PCM. AAC carries its own sample rate.
  sampleRate?: number;
  // Called with every turn so far each time one changes. A "turn" is how
  // AssemblyAI refers to a natural chunk of speech.
  onTurns: (turns: TranscriptTurn[]) => void;
  onError: (error: Error) => void;
};

/** The fields we use from an AssemblyAI v3 streaming "Turn" message. */
export const streamingTurnEventSchema = z.object({
  type: z.literal("Turn"),
  turn_order: z.number(),
  transcript: z.string(),
  end_of_turn: z.boolean(),
  turn_is_formatted: z.boolean(),
});

const speechStartedSchema = z.object({
  type: z.literal("SpeechStarted"),
  timestamp: z.number(),
  confidence: z.number(),
});

export type StreamingTurnEvent = z.infer<typeof streamingTurnEventSchema>;

export const assemblyAiMessageSchema = z.union([
  z.object({ type: z.literal("Begin") }),
  z.object({ type: z.literal("Termination") }),
  speechStartedSchema,
  streamingTurnEventSchema,
  z.object({ error: z.string() }),
]);
