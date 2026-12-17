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

import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

import type { ActionItem } from "~@meetings/tasks/llm/schemas";

// Bump this string whenever any evaluator prompt or the evaluator model changes.
// The script uses this to find pipeline runs that have not yet been evaluated
// at the current version.
export const EVALUATOR_VERSION = "8";

// The audio issues detector gets its own version separate from
// `EVALUATOR_VERSION` which is for the LLMAJ prompts.
export const AUDIO_ISSUES_VERSION = "1";

export const TranscriptComparisonLlmOutputSchema = z.object({
  rationale: z.string(),
  winner: z.enum([
    "ASSEMBLYAI",
    "DEEPGRAM",
    "ABOUT_THE_SAME",
    "NONE",
    "SINGLE_PROVIDER",
  ]),
  assemblyAiGrade: z.enum(["GOOD", "PARTIAL", "BAD", "NONE"]),
  deepgramGrade: z.enum(["GOOD", "PARTIAL", "BAD", "NONE"]),
});

// Used when only one provider ran; graded against the audio alone.
export const TranscriptQualityOutputSchema = z.object({
  rationale: z.string(),
  grade: z.enum(["GOOD", "PARTIAL", "BAD"]),
  missingSections: z.array(z.string()),
  inaccuracies: z.array(z.string()),
});

export const TranscriptComparisonOutputSchema =
  TranscriptComparisonLlmOutputSchema.extend({
    // Only set for single-provider meetings.
    missingSections: z.array(z.string()).optional(),
    inaccuracies: z.array(z.string()).optional(),
  });

export const TextEvaluatorOutputSchema = z.object({
  // rationale precedes grade — forces reasoning before the label is committed
  rationale: z.string(),
  grade: z.enum(["GOOD", "PARTIAL", "BAD"]),
  hallucinations: z.array(z.string()),
  omissions: z.array(z.string()),
});

export const RecordingFindingSchema = z.object({
  /** One line a rater can check, e.g. "Second meeting starts at ~14:20: new greeting, switches to Spanish." */
  description: z.string(),
  /** Offsets into the stitched audio, when the problem has a location. */
  startMs: z.number().optional(),
  endMs: z.number().optional(),
});

export const RecordingIssueSchema = z.object({
  /** Whether the problem reached the case note or action items, so a human should review the meeting. */
  flagged: z.boolean(),
  /** Every instance found, including ones below the flag bar, so thresholds can be tuned without re-running the detector. */
  evidence: z.array(RecordingFindingSchema),
});

const RecordingFindingModelSchema = z.object({
  description: z.string(),
  // Time is a string because during experimentation Gemini sometimes didn't
  // reliably populate more structured values properly (numbers with runaway
  // trailing zeros, or a missing end value when this was split into start and
  // end times).
  time: z
    .string()
    .optional()
    .describe(
      'Where in the audio, as m:ss for a moment or m:ss-m:ss for a stretch, e.g. "28:42-37:45". Times only, no words.',
    ),
});

const RecordingIssueModelSchema = z.object({
  flagged: z.boolean(),
  evidence: z.array(RecordingFindingModelSchema),
});

export const RECORDING_ISSUE_TYPES = [
  "inaudible",
  "gap",
  "duplicated",
  "multipleMeetings",
  "sideConversation",
  "backgroundNoise",
  "backgroundSpeakers",
  "other",
] as const;

export type RecordingIssueType = (typeof RECORDING_ISSUE_TYPES)[number];

export const RECORDING_ISSUE_LABELS: Record<RecordingIssueType, string> = {
  inaudible: "Inaudible",
  gap: "Gap",
  duplicated: "Duplicated audio",
  multipleMeetings: "Another meeting",
  sideConversation: "Unrelated conversation",
  backgroundNoise: "Background noise",
  backgroundSpeakers: "Background speakers",
  other: "Other",
};

const audioIssuesShape = <T extends z.ZodTypeAny>(issue: T) =>
  z.object({
    // rationale precedes the flags, as in the other schemas
    rationale: z.string(),
    inaudible: issue,
    gap: issue,
    duplicated: issue,
    multipleMeetings: issue,
    sideConversation: issue,
    backgroundNoise: issue,
    backgroundSpeakers: issue,
    other: issue,
  });

// Checks whether the recording is a good record of one meeting. The grade is
// BAD when any issue type is flagged.
export const AudioIssuesOutputSchema = audioIssuesShape(
  RecordingIssueSchema,
).extend({
  version: z.string(),
  grade: z.enum(["GOOD", "BAD"]),
});

export const AudioIssuesModelOutputSchema = audioIssuesShape(
  RecordingIssueModelSchema,
);

function parseLeadingAudioTime(text: string): number | undefined {
  const match = text.trim().match(/^(?:(\d+):)?(\d+):(\d{2})(?!\d)/);
  if (!match) return undefined;
  const [, hours, minutes, seconds] = match;
  if (Number(seconds) > 59) return undefined;
  return (
    ((Number(hours ?? 0) * 60 + Number(minutes)) * 60 + Number(seconds)) * 1000
  );
}

/**
 * Returns the start and end in milliseconds for a time like "28:42" or
 * "28:42-37:45" (h:mm:ss also works, and minutes may exceed 59, as in the
 * transcript). A part that doesn't start with a time is left undefined.
 */
export function parseAudioTimeRange(text: string | undefined): {
  startMs?: number;
  endMs?: number;
} {
  if (!text) return {};
  const [start = "", end] = text.split(/\s*(?:-|–|—|\bto\b)\s*/);
  return {
    startMs: parseLeadingAudioTime(start),
    endMs: end === undefined ? undefined : parseLeadingAudioTime(end),
  };
}

export const EvaluationScoresSchema = z.object({
  transcriptComparison: TranscriptComparisonOutputSchema.nullable(),
  caseNote: TextEvaluatorOutputSchema.nullable(),
  actionItems: TextEvaluatorOutputSchema.nullable(),
  overall: TextEvaluatorOutputSchema.nullable(),
  // Absent on runs that didn't ask for it, including past runs before this
  // existed; null when it was asked for and failed.
  audioIssues: AudioIssuesOutputSchema.nullable().optional(),
});

export type TranscriptComparisonOutput = z.infer<
  typeof TranscriptComparisonOutputSchema
>;
export type TextEvaluatorOutput = z.infer<typeof TextEvaluatorOutputSchema>;
export type EvaluationScores = z.infer<typeof EvaluationScoresSchema>;
export type RecordingFinding = z.infer<typeof RecordingFindingSchema>;
export type RecordingIssue = z.infer<typeof RecordingIssueSchema>;
export type AudioIssuesOutput = z.infer<typeof AudioIssuesOutputSchema>;

export interface MeetingContext {
  /** Full name of the client or resident. May not appear in the transcript. */
  personName?: string;
  /** Email address of the staff member conducting the meeting. */
  staffEmail?: string;
  /** Notes typed by the staff member during the meeting. */
  staffNotes?: string;
  /** When the meeting started, in the meeting's local time, e.g. "Thursday, September 24, 2026 at 7:30 PM CDT". */
  meetingStart?: string;
}

export interface EvaluatorInputs {
  /** GCS bucket containing the final merged audio file. */
  audioBucket: string;
  /** GCS path to the final merged audio file within the bucket. */
  audioPath: string;
  /** Per-provider transcript texts, each line prefixed by its m:ss start in the audio. Missing key means that provider did not run. */
  transcriptsByProvider: Partial<Record<"assemblyai" | "deepgram", string>>;
  /** Best transcript text (already selected by the pipeline) */
  bestTranscript: string;
  caseNote: string;
  actionItems: ActionItem[];
  /** Out-of-band facts about the meeting that may not appear in the transcript. */
  meetingContext?: MeetingContext;
  /** bestTranscript with each line prefixed by its m:ss start in the audio. Only the audio issues detector reads this. */
  timestampedBestTranscript?: string;
  /** Wall-clock span minus audio length, including deliberate pauses. Null when unknown. Only the audio issues detector reads this. */
  missingAudioMs?: number | null;
}

/** What the audio issues detector reads. It reads the case note and action items to determine whether a recording problem affected them. */
export type AudioIssuesInputs = Pick<
  EvaluatorInputs,
  | "audioBucket"
  | "audioPath"
  | "bestTranscript"
  | "timestampedBestTranscript"
  | "missingAudioMs"
  | "meetingContext"
  | "caseNote"
  | "actionItems"
>;

export interface EvaluatorClients {
  gemini: GoogleGenAI;
  /** Request timeout in milliseconds passed to each generateContentWithZodSchema call. */
  timeout?: number;
  /** Whether the evaluators are traced in LangSmith. Defaults to true. */
  tracingEnabled?: boolean;
  // TODO(MM-822): Remove this flag once run-llmaj-evaluations runs the detector.
  /**
   * Whether runAllEvaluators also runs the audio issues detector. Defaults to
   * false because run-llmaj-evaluations doesn't support the detector yet.
   */
  runAudioIssues?: boolean;
}
