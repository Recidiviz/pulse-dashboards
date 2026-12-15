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

import { AUDIO_FORMATS } from "~@meetings/config";
import {
  ApprovalValue,
  CaseNoteWritebackStatus,
  NoteSection,
  OutputVoteTab,
  OutputVoteValue,
  PostMeetingProcessingStatus,
} from "~@meetings/prisma/client";
import { StaffFeedbackOutputSchema, ValidationError } from "~@meetings/tasks";

// An unrecognized zone is dropped, not rejected, so meeting creation never fails on it;
// prompts then fall back to the state's timezone.
export const timeZoneSchema = z
  .string()
  .max(64)
  .refine((timeZone) => {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone });
      return true;
    } catch {
      return false;
    }
  })
  .optional()
  .catch(undefined);

export const getDetailInputSchema = z.object({
  meetingId: z.string(),
});

// Reflects the most-recent NoteApproval row for a section, whatever its
// value — approverEmail/approvedAt are null only if the section has never
// been touched.
const sectionApprovalSchema = z.object({
  isApproved: z.boolean(),
  approverEmail: z.string().nullable(),
  approvedAt: z.date().nullable(),
});

const llmajGradeSchema = z.enum(["GOOD", "PARTIAL", "BAD"]);

const llmajGradesSchema = z.object({
  caseNote: llmajGradeSchema.nullable(),
  actionItems: llmajGradeSchema.nullable(),
  overall: llmajGradeSchema.nullable(),
});

export type LlmajGrades = z.infer<typeof llmajGradesSchema>;

const caseNoteWritebackSchema = z.object({
  status: z.nativeEnum(CaseNoteWritebackStatus),
  submittedFields: z.record(z.string(), z.unknown()),
  requestedByEmail: z.string(),
  requestedAt: z.date(),
  completedAt: z.date().nullable(),
});

// Output schema for parsed meeting details
export const getDetailsOutputSchema = z.object({
  id: z.string(),
  startTime: z.date(),
  endTime: z.date().nullable(),
  caseNote: z.string().nullable(),
  userNotepadNotes: z.string().nullable(),
  actionItems: z.array(z.string()).nullable(),
  meetingActionItems: z.array(
    z.object({
      id: z.string(),
      assignee: z.string(),
      completed: z.boolean(),
      editedTask: z.string().nullable(),
      generatedTask: z.string(),
      context: z.string().nullable(),
      evidenceQuotes: z.array(z.string()),
      deleted: z.boolean(),
    }),
  ),
  // Backwards-compat shim — derived from meetingActionItems for old frontend
  // versions in flight during deployment. Remove once deployment is confirmed.
  structuredActionItems: z.array(
    z.object({
      task: z.string(),
      context: z.string().nullable(),
      evidenceQuotes: z.array(z.string()).nullable().optional(),
    }),
  ),
  staffFeedback: StaffFeedbackOutputSchema.extend({
    generatedAt: z.date(),
  }).nullable(),
  currentOutputVotes: z
    .record(
      z.nativeEnum(OutputVoteTab),
      z.object({
        vote: z.nativeEnum(OutputVoteValue),
        message: z.string().nullable(),
      }),
    )
    .nullable(),
  notetakingPipelineRunId: z.string().nullable(),
  // Most-recent user edit per section; null = untouched LLM output.
  caseNoteEditedAt: z.date().nullable(),
  actionItemsEditedAt: z.date().nullable(),
  // Creator approval per section, tied to the active notetakingPipelineRunId.
  approvals: z.object({
    caseNote: sectionApprovalSchema,
    actionItems: sectionApprovalSchema,
  }),
  llmajGrades: llmajGradesSchema.nullable(),
  caseNoteWriteback: caseNoteWritebackSchema.nullable(),
  durationMs: z.number().nullable(),
  postMeetingProcessingStatus: z.nativeEnum(PostMeetingProcessingStatus),
  transcriptDeletedAt: z.date().nullable(),
  validationErrorType: z.nativeEnum(ValidationError).nullable(),
  staffEmail: z.string(),
  meetingType: z.string().nullable(),
  meetingTypeCategory: z.string().nullable(),
  transcription: z
    .object({
      confidence: z.number().nullable(),
      summary: z.string().nullable(),
      utterances: z.array(
        z.object({
          confidence: z.number().nullable(),
          text: z.string(),
          speaker: z.string().nullable(),
          startTimeMs: z.number(),
          endTimeMs: z.number(),
        }),
      ),
    })
    .nullable()
    .optional(),
  audioUrl: z.string().nullable(),
});

export type GetDetailsOutput = z.infer<typeof getDetailsOutputSchema>;

export const createSignedUrlForRecordingInputSchema = z.object({
  meetingId: z.string(),
  fileExtension: z
    .string()
    .refine((ext) =>
      Object.values(AUDIO_FORMATS).some((f) => f.extension === ext),
    ),
  contentType: z.string(),
});

export const deleteRecordingsInputSchema = z.object({
  meetingId: z.string(),
});

export const discardMeetingInputSchema = z.object({
  meetingId: z.string(),
});

export const endMeetingInputSchema = z.object({
  meetingId: z.string(),
  startTime: z.date().optional(),
  endTime: z.date().optional(),
  durationMs: z.number().positive().int().optional(),
  userNotepadNotes: z.string().max(100000).optional(),
});

export const updateNotesInputSchema = z.object({
  meetingId: z.string(),
  userNotepadNotes: z.string().max(100000).optional(),
  actionItems: z.array(z.string().max(100000)).optional(),
  caseNote: z.string().max(100000).optional(),
});

export const submitOutputVoteInputSchema = z.object({
  meetingId: z.string(),
  vote: z.nativeEnum(OutputVoteValue),
  tab: z.nativeEnum(OutputVoteTab),
});

export const submitOutputVoteMessageInputSchema = z.object({
  meetingId: z.string(),
  tab: z.nativeEnum(OutputVoteTab),
  message: z.string().max(10000),
});

export const approveSectionInputSchema = z.object({
  meetingId: z.string(),
  section: z.nativeEnum(NoteSection),
  value: z.nativeEnum(ApprovalValue),
});

export const startOmsWriteInputSchema = z.object({
  meetingId: z.string(),
  submittedFields: z
    .record(z.string(), z.unknown())
    .refine((fields) => JSON.stringify(fields).length <= 100000, {
      message: "Submitted fields are too large",
    }),
});

const personExternalIdSchema = z.object({
  id: z.string(),
  type: z.string(),
});

export const startOmsWriteOutputSchema = z.object({
  caseNote: z.string(),
  personType: z.enum(["client", "resident"]),
  person: z.object({
    stableExternalId: personExternalIdSchema,
    // TODO(MM-782): type is null until the display external ID type is imported.
    displayExternalId: personExternalIdSchema.extend({
      type: z.string().nullable(),
    }),
  }),
  staffExternalId: z.string(),
});

export const reportOmsWriteResultInputSchema = z.object({
  meetingId: z.string(),
  status: z.enum([
    CaseNoteWritebackStatus.SUCCESS,
    CaseNoteWritebackStatus.FAILURE,
  ]),
  completedAt: z.date(),
});

export const createActionItemInputSchema = z.object({
  meetingId: z.string(),
  task: z.string().max(100000),
  assignee: z.string().max(1000),
});

export const updateActionItemInputSchema = z.object({
  actionItemId: z.string(),
  task: z.string().max(100000),
});

export const completeActionItemInputSchema = z.object({
  actionItemId: z.string(),
});

export const deleteActionItemInputSchema = z.object({
  actionItemId: z.string(),
});
