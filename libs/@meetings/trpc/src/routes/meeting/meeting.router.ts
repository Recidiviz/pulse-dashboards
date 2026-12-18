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

import path from "node:path";

import { captureException } from "@sentry/node";
import { TRPCError } from "@trpc/server";
import _ from "lodash";
import { z } from "zod";

import {
  NoteSection,
  OutputVoteTab,
  OutputVoteValue,
  PostMeetingProcessingStatus,
  Prisma,
} from "~@meetings/prisma/client";
import {
  deleteRecordingFiles,
  getSignedUrlForNewRecording,
  getSignedUrlForRecording,
  StaffFeedbackOutputSchema,
} from "~@meetings/tasks";
import env from "~@meetings/trpc/env";
import { auth0Procedure, router } from "~@meetings/trpc/init";
import { getAgencyConfig } from "~@meetings/trpc/routes/config/utils";
import {
  createGetSectionApproval,
  deriveValidationErrorType,
  getLlmajGrades,
} from "~@meetings/trpc/routes/meeting.helpers";
import {
  approveSectionInputSchema,
  completeActionItemInputSchema,
  createActionItemInputSchema,
  createSignedUrlForRecordingInputSchema,
  deleteActionItemInputSchema,
  deleteRecordingsInputSchema,
  discardMeetingInputSchema,
  endMeetingInputSchema,
  getDetailInputSchema,
  getDetailsOutputSchema,
  reportOmsWriteResultInputSchema,
  startOmsWriteInputSchema,
  startOmsWriteOutputSchema,
  submitOutputVoteInputSchema,
  submitOutputVoteMessageInputSchema,
  updateActionItemInputSchema,
  updateNotesInputSchema,
} from "~@meetings/trpc/routes/meeting/meeting.schema";
import {
  claimCaseNoteWriteback,
  completeCaseNoteWriteback,
  getCaseNoteWriteback,
  getMeetingForOmsWrite,
  getStaffExternalId,
  isCaseNoteApproved,
  isCaseNoteLocked,
  isMeetingProcessing,
} from "~@meetings/trpc/routes/meeting/omsWriteback.helpers";
import { queueTranscriptionTask } from "~@meetings/trpc/routes/meeting/utils";

// Redacted transcripts (text nulled at TTL) are never sent to clients.
function clientTranscription(meeting: {
  transcriptDeletedAt: Date | null;
  transcriptions: {
    confidence: number | null;
    summary: string | null;
    utterances: {
      confidence: number;
      text: string | null;
      speaker: string;
      startTimeMs: number;
      endTimeMs: number;
    }[];
  }[];
}) {
  const t = meeting.transcriptDeletedAt ? null : meeting.transcriptions[0];
  // Null text without the timestamp means a cleanup run is still retrying.
  if (!t || t.utterances.some((u) => u.text === null)) return null;
  return {
    ...t,
    utterances: t.utterances.map((u) => ({ ...u, text: u.text ?? "" })),
  };
}

export const meetingRouter = router({
  getDetails: auth0Procedure
    .input(getDetailInputSchema)
    .output(getDetailsOutputSchema)
    .query(
      async ({
        input: { meetingId },
        ctx: { prisma, stateCode, user, isSkipAuth, req },
      }) => {
        try {
          // Non-creators only see meetings the list view shares with them.
          const access = await prisma.meeting.findUniqueOrThrow({
            where: { id: meetingId },
            select: { staffEmail: true, postMeetingProcessingStatus: true },
          });
          if (
            !isSkipAuth &&
            access.staffEmail !== user.email &&
            access.postMeetingProcessingStatus ===
              PostMeetingProcessingStatus.NOT_STARTED
          ) {
            throw new TRPCError({
              code: "FORBIDDEN",
              message: "You do not have access to this meeting",
            });
          }

          const meeting = await prisma.meeting.findUniqueOrThrow({
            where: { id: meetingId },
            select: {
              id: true,
              startTime: true,
              endTime: true,
              caseNote: true,
              userNotepadNotes: true,
              actionItems: true,
              staffFeedback: true,
              staffFeedbackGeneratedAt: true,
              outputsPipelineRunId: true,
              notetakingPipelineRunId: true,
              caseNoteEditedAt: true,
              actionItemsEditedAt: true,
              postMeetingProcessingStatus: true,
              durationMs: true,
              recordingsFolderPath: true,
              transcriptDeletedAt: true,
              staffEmail: true,
              recordingsGCSBucket: true,
              finalRecordingGCSPath: true,
              audioDeletedAt: true,
              meetingType: true,
              meetingTypeCategory: true,
              meetingActionItems: {
                where: { deleted: false },
                orderBy: [{ createdAt: "asc" }, { id: "asc" }],
                select: {
                  id: true,
                  assignee: true,
                  completed: true,
                  editedTask: true,
                  generatedTask: true,
                  context: true,
                  evidenceQuotes: true,
                  deleted: true,
                  pipelineRunId: true,
                },
              },
              transcriptions: {
                orderBy: {
                  confidence: "desc",
                },
                take: 1,
                select: {
                  confidence: true,
                  summary: true,
                  utterances: {
                    orderBy: {
                      startTimeMs: "asc",
                    },
                    select: {
                      confidence: true,
                      text: true,
                      speaker: true,
                      startTimeMs: true,
                      endTimeMs: true,
                    },
                  },
                },
              },
            },
          });

          // Validate and parse JSON fields
          const validateJsonField = <T>(
            fieldValue: unknown,
            schema: z.ZodType<T>,
          ): T | null => {
            if (!fieldValue) return null;
            try {
              return schema.parse(fieldValue);
            } catch (error) {
              console.error("Failed to validate JSON field:", error);
              return null;
            }
          };

          const latestPipelineRun =
            await prisma.notetakingPipelineRun.findFirst({
              where: { meetingId },
              orderBy: { createdAt: "desc" },
              select: { status: true, errorDetails: true },
            });

          const pipelineValidationErrorType = deriveValidationErrorType(
            latestPipelineRun?.errorDetails,
          );

          const stateConfig = await getAgencyConfig(stateCode);

          const includeTranscription = stateConfig?.showTranscriptions ?? true;
          const supportsAudioPlayback =
            stateConfig?.audioPlaybackEnabled ?? false;
          const staffFeedbackEnabled =
            stateConfig?.staffFeedbackEnabled ?? false;

          const parsedStaffFeedback = staffFeedbackEnabled
            ? validateJsonField(
                meeting.staffFeedback,
                StaffFeedbackOutputSchema,
              )
            : null;
          const staffFeedback =
            parsedStaffFeedback && meeting.staffFeedbackGeneratedAt
              ? {
                  ...parsedStaffFeedback,
                  generatedAt: meeting.staffFeedbackGeneratedAt,
                }
              : null;

          // Find the user's most-recent vote tied to this exact feedback content
          // version (the pipeline run that produced it). Older votes (against
          // prior runs) are ignored so the UI shows no current vote when
          // feedback is reprocessed.
          const currentOutputVotes = meeting.outputsPipelineRunId
            ? (
                await prisma.outputVote.findMany({
                  where: {
                    meetingId,
                    voterEmail: user.email,
                    pipelineRunId: meeting.outputsPipelineRunId,
                  },
                  orderBy: { createdAt: "desc" },
                  select: { vote: true, tab: true, message: true },
                })
              ).reduce<
                Partial<
                  Record<
                    OutputVoteTab,
                    {
                      vote: OutputVoteValue;
                      message: string | null;
                    }
                  >
                >
              >((acc, { tab, ...rest }) => {
                const skip =
                  tab === OutputVoteTab.STAFF_FEEDBACK && !staffFeedbackEnabled;
                if (!acc[tab] && !skip) {
                  acc[tab] = rest;
                }
                return acc;
              }, {})
            : null;

          const audioUrl =
            supportsAudioPlayback &&
            meeting.finalRecordingGCSPath &&
            !meeting.audioDeletedAt
              ? await getSignedUrlForRecording(
                  meeting.recordingsFolderPath,
                  meeting.recordingsGCSBucket,
                  path.basename(meeting.finalRecordingGCSPath),
                  req.headers.host,
                )
              : null;

          // Latest approval per section for the current run; id tiebreaks equal timestamps.
          const approvalRows = meeting.notetakingPipelineRunId
            ? await prisma.noteApproval.findMany({
                where: {
                  meetingId,
                  pipelineRunId: meeting.notetakingPipelineRunId,
                },
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                select: {
                  section: true,
                  value: true,
                  approverEmail: true,
                  createdAt: true,
                },
              })
            : [];
          const getSectionApproval = createGetSectionApproval(approvalRows);

          const llmajGrades = await getLlmajGrades(
            prisma,
            meeting.notetakingPipelineRunId,
          );

          const caseNoteWriteback = await getCaseNoteWriteback(
            prisma,
            meetingId,
          );

          const currentActionItems = meeting.meetingActionItems.filter(
            (item) =>
              meeting.notetakingPipelineRunId === null ||
              item.pipelineRunId === meeting.notetakingPipelineRunId ||
              item.pipelineRunId === null,
          );

          return {
            ..._.omit(meeting, [
              "transcriptions",
              "meetingActionItems",
              "staffFeedback",
              "staffFeedbackGeneratedAt",
              "outputsPipelineRunId",
              "recordingsGCSBucket",
              "finalRecordingGCSPath",
              "audioDeletedAt",
            ]),
            actionItems:
              validateJsonField(meeting.actionItems, z.array(z.string())) || [],
            meetingActionItems: currentActionItems.map((item) =>
              _.omit(item, ["pipelineRunId"]),
            ),
            structuredActionItems: currentActionItems.map((item) => ({
              task: item.editedTask ?? item.generatedTask,
              context: item.context ?? null,
              evidenceQuotes:
                item.evidenceQuotes.length > 0 ? item.evidenceQuotes : null,
            })),
            staffFeedback,
            currentOutputVotes: _.isEmpty(currentOutputVotes)
              ? null
              : currentOutputVotes,
            approvals: {
              caseNote: getSectionApproval(NoteSection.CASE_NOTE),
              actionItems: getSectionApproval(NoteSection.ACTION_ITEMS),
            },
            llmajGrades,
            caseNoteWriteback,
            transcription: includeTranscription
              ? clientTranscription(meeting)
              : undefined,
            validationErrorType: pipelineValidationErrorType,
            audioUrl,
          };
        } catch (e) {
          if (
            e instanceof Prisma.PrismaClientKnownRequestError &&
            e.code === "P2025"
          ) {
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Meeting with that id was not found",
              cause: e,
            });
          }

          throw e;
        }
      },
    ),
  createSignedUrlForRecording: auth0Procedure
    .input(createSignedUrlForRecordingInputSchema)
    .mutation(
      async ({
        input: { meetingId, contentType, fileExtension },
        ctx: { prisma, user, isSkipAuth, req },
      }) => {
        const meeting = await prisma.meeting.findUnique({
          where: { id: meetingId },
        });

        if (!meeting) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Meeting with that id was not found",
          });
        }

        // Only the meeting creator can upload recordings into its folder.
        if (!isSkipAuth && meeting.staffEmail !== user.email) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Only the meeting creator can upload recordings",
          });
        }

        return await getSignedUrlForNewRecording(
          meeting.recordingsGCSBucket,
          meeting.recordingsFolderPath,
          fileExtension,
          contentType,
          req.headers.host,
        );
      },
    ),
  deleteRecordings: auth0Procedure
    .input(deleteRecordingsInputSchema)
    .mutation(
      async ({ input: { meetingId }, ctx: { prisma, user, isSkipAuth } }) => {
        const meeting = await prisma.meeting.findUnique({
          where: { id: meetingId },
          select: {
            recordingsGCSBucket: true,
            recordingsFolderPath: true,
            staffEmail: true,
          },
        });

        if (!meeting) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Meeting with that id was not found",
          });
        }

        // Only the meeting creator can delete its recordings.
        if (!isSkipAuth && meeting.staffEmail !== user.email) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Only the meeting creator can delete its recordings",
          });
        }

        // Trailing slash so the prefix can't match another meeting's folder.
        await deleteRecordingFiles(
          meeting.recordingsGCSBucket,
          `${meeting.recordingsFolderPath}/`,
        );
      },
    ),
  discardMeeting: auth0Procedure
    .input(discardMeetingInputSchema)
    .mutation(async ({ input: { meetingId }, ctx: { prisma } }) => {
      await prisma.meeting.deleteMany({
        where: { id: meetingId },
      });
    }),
  endMeeting: auth0Procedure
    .input(endMeetingInputSchema)
    .mutation(
      async ({
        input: { meetingId, startTime, endTime, userNotepadNotes, durationMs },
        ctx: { prisma, stateCode, user, isSkipAuth },
      }) => {
        const meeting = await prisma.meeting.findUnique({
          where: { id: meetingId },
          select: { staffEmail: true },
        });

        if (!meeting) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Meeting with that id was not found",
          });
        }

        // Skip-auth (offline/dev) uses a mock user, so bypass the check.
        if (!isSkipAuth && meeting.staffEmail !== user.email) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Only the meeting creator can end the meeting",
          });
        }

        try {
          await prisma.meeting.update({
            where: { id: meetingId },
            data: {
              startTime,
              endTime,
              userNotepadNotes,
              durationMs,
            },
          });
        } catch (e) {
          if (
            e instanceof Prisma.PrismaClientKnownRequestError &&
            e.code === "P2025"
          ) {
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Meeting with that id was not found",
              cause: e,
            });
          }

          throw e;
        }

        try {
          await queueTranscriptionTask(stateCode, meetingId, prisma);
        } catch (e) {
          // Don't throw the error because the meeting should still be ended
          captureException(e, { tags: { meetingId } });

          await prisma.meeting.update({
            where: { id: meetingId },
            data: {
              postMeetingProcessingStatus:
                PostMeetingProcessingStatus.TRANSCRIPTION_ERROR,
            },
          });
        }
      },
    ),
  updateNotes: auth0Procedure
    .input(updateNotesInputSchema)
    .mutation(
      async ({
        input: { meetingId, userNotepadNotes, actionItems, caseNote },
        ctx: { prisma, user, isSkipAuth },
      }) => {
        const meeting = await prisma.meeting.findUnique({
          where: { id: meetingId },
          select: { staffEmail: true, caseNote: true },
        });

        if (!meeting) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Meeting with that id was not found",
          });
        }

        // Only the meeting creator can edit its outputs. Skip-auth (offline/dev)
        // mode uses a mock user, so bypass the ownership check to match the
        // frontend, which grants edit access to skip-auth users.
        if (!isSkipAuth && meeting.staffEmail !== user.email) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Only the meeting creator can edit notes",
          });
        }

        if (
          caseNote !== undefined &&
          caseNote !== meeting.caseNote &&
          (await isCaseNoteLocked(prisma, meetingId))
        ) {
          throw new TRPCError({
            code: "CONFLICT",
            message:
              "The case note can't be edited while it is being written or after it has been written to the OMS",
          });
        }

        try {
          // Stamp *EditedAt only for fields actually included in the request.
          const editedAt = new Date();
          await prisma.meeting.update({
            where: { id: meetingId },
            data: {
              userNotepadNotes,
              ...(caseNote !== undefined && {
                caseNote,
                caseNoteEditedAt: editedAt,
              }),
              ...(actionItems !== undefined && {
                actionItems,
                actionItemsEditedAt: editedAt,
              }),
            },
          });
        } catch (e) {
          if (
            e instanceof Prisma.PrismaClientKnownRequestError &&
            e.code === "P2025"
          ) {
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Meeting with that id was not found",
              cause: e,
            });
          }

          throw e;
        }
      },
    ),
  submitOutputVote: auth0Procedure
    .input(submitOutputVoteInputSchema)
    .mutation(
      async ({
        input: { meetingId, vote, tab },
        ctx: { prisma, stateCode, user, isSkipAuth },
      }) => {
        const staffFeedbackEnabled =
          (await getAgencyConfig(stateCode))?.staffFeedbackEnabled ?? false;
        if (tab === OutputVoteTab.STAFF_FEEDBACK && !staffFeedbackEnabled) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Staff feedback is not enabled for this agency",
          });
        }

        const meeting = await prisma.meeting.findUnique({
          where: { id: meetingId },
          select: { outputsPipelineRunId: true, staffEmail: true },
        });

        if (!meeting) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Meeting with that id was not found",
          });
        }

        // Only the staff member who created the meeting can vote on its feedback.
        // Skip-auth (offline/dev) mode uses a mock user, so bypass the ownership
        // check to make feedback testable against any fixture meeting.
        if (!isSkipAuth && meeting.staffEmail !== user.email) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Only the meeting creator can vote on staff feedback",
          });
        }

        if (!meeting.outputsPipelineRunId) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: "Cannot vote on output before it has been generated",
          });
        }

        // Append a new row every time. We never update or delete so the full
        // vote history (including thumbs-flips) is preserved for analysis.
        await prisma.outputVote.create({
          data: {
            meetingId,
            voterEmail: user.email,
            vote,
            tab,
            pipelineRunId: meeting.outputsPipelineRunId,
          },
        });
      },
    ),
  submitOutputVoteMessage: auth0Procedure
    .input(submitOutputVoteMessageInputSchema)
    .mutation(
      async ({
        input: { meetingId, tab, message },
        ctx: { prisma, stateCode, user, isSkipAuth },
      }) => {
        const staffFeedbackEnabled =
          (await getAgencyConfig(stateCode))?.staffFeedbackEnabled ?? false;
        if (tab === OutputVoteTab.STAFF_FEEDBACK && !staffFeedbackEnabled) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Staff feedback is not enabled for this agency",
          });
        }

        const meeting = await prisma.meeting.findUnique({
          where: { id: meetingId },
          select: { outputsPipelineRunId: true, staffEmail: true },
        });

        if (!meeting) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Meeting with that id was not found",
          });
        }

        // Only the staff member who created the meeting can submit feedback.
        // Skip-auth (offline/dev) mode uses a mock user, so bypass the ownership
        // check to make feedback testable against any fixture meeting.
        if (!isSkipAuth && meeting.staffEmail !== user.email) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Only the meeting creator can submit feedback",
          });
        }

        if (!meeting.outputsPipelineRunId) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message:
              "Cannot submit feedback message before outputs have been generated",
          });
        }

        // Update the most recent vote for this user/meeting/tab/pipeline run
        // with the feedback message.
        const latestOutputVote = await prisma.outputVote.findFirst({
          where: {
            meetingId,
            voterEmail: user.email,
            tab,
            pipelineRunId: meeting.outputsPipelineRunId,
          },
          orderBy: { createdAt: "desc" },
        });

        if (!latestOutputVote) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message:
              "Cannot submit a feedback message without casting a vote first",
          });
        }

        await prisma.outputVote.update({
          where: { id: latestOutputVote.id },
          data: { message },
        });
      },
    ),
  approveSection: auth0Procedure
    .input(approveSectionInputSchema)
    .mutation(
      async ({
        input: { meetingId, section, value },
        ctx: { prisma, user },
      }) => {
        const meeting = await prisma.meeting.findUnique({
          where: { id: meetingId },
          select: { notetakingPipelineRunId: true, staffEmail: true },
        });

        if (!meeting) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Meeting with that id was not found",
          });
        }

        // Only the staff member who created the meeting can approve its notes.
        if (meeting.staffEmail !== user.email) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Only the meeting creator can approve notes",
          });
        }

        if (!meeting.notetakingPipelineRunId) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: "Cannot approve notes that have not been generated yet",
          });
        }

        // Append-only: never update/delete, so approve/unapprove history is preserved.
        await prisma.noteApproval.create({
          data: {
            meetingId,
            approverEmail: user.email,
            section,
            value,
            pipelineRunId: meeting.notetakingPipelineRunId,
          },
        });
      },
    ),
  startOmsWrite: auth0Procedure
    .input(startOmsWriteInputSchema)
    .output(startOmsWriteOutputSchema)
    .mutation(
      async ({
        input: { meetingId, submittedFields },
        ctx: { prisma, stateCode, user, isSkipAuth },
      }) => {
        const meeting = await getMeetingForOmsWrite(prisma, meetingId);

        if (!meeting) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Meeting with that id was not found",
          });
        }

        if (!isSkipAuth && meeting.staffEmail !== user.email) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message:
              "Only the meeting creator can write its case note to the OMS",
          });
        }

        if (env.DEPLOY_ENV === "production" && user.impersonatedBy) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message:
              "OMS writes are not allowed while impersonating in production",
          });
        }

        const agencyConfig = await getAgencyConfig(stateCode);
        if (!agencyConfig?.omsWritebackEnabled) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "OMS writeback is not enabled for this agency",
          });
        }

        const person = meeting.client ?? meeting.resident;
        if (!person) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "The meeting has no client or resident",
          });
        }

        if (isMeetingProcessing(meeting.postMeetingProcessingStatus)) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message:
              "The case note is being regenerated. Try again when it's ready.",
          });
        }

        if (!meeting.caseNote) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: "The meeting has no case note to write to the OMS",
          });
        }

        const isApproved =
          !!meeting.notetakingPipelineRunId &&
          (await isCaseNoteApproved(
            prisma,
            meetingId,
            meeting.notetakingPipelineRunId,
          ));
        if (!isApproved) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message:
              "The case note must be reviewed before it is written to the OMS",
          });
        }

        const staffExternalId = user.isRecidivizUser
          ? await getStaffExternalId(prisma, user.email)
          : user.externalId;
        if (!staffExternalId) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: "This account has no OMS staff ID",
          });
        }

        const claimed = await claimCaseNoteWriteback(prisma, {
          meetingId,
          submittedFields,
          requestedByEmail: user.email,
        });
        if (!claimed) {
          throw new TRPCError({
            code: "CONFLICT",
            message:
              "This case note is already being written or has been written to the OMS",
          });
        }

        return {
          caseNote: meeting.caseNote,
          personType: meeting.client ? "client" : "resident",
          person: {
            stableExternalId: {
              id: person.stablePersonExternalId,
              type: person.stablePersonExternalIdType,
            },
            displayExternalId: {
              id: person.displayPersonExternalId,
              // TODO(MM-782): type is null until the display external ID type is imported.
              type: null,
            },
          },
          staffExternalId,
        };
      },
    ),
  reportOmsWriteResult: auth0Procedure
    .input(reportOmsWriteResultInputSchema)
    .mutation(
      async ({
        input: { meetingId, status, completedAt },
        ctx: { prisma, user, isSkipAuth },
      }) => {
        const meeting = await prisma.meeting.findUnique({
          where: { id: meetingId },
          select: { staffEmail: true },
        });

        if (!meeting) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Meeting with that id was not found",
          });
        }

        if (!isSkipAuth && meeting.staffEmail !== user.email) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message:
              "Only the meeting creator can report the result of its OMS write",
          });
        }

        if (env.DEPLOY_ENV === "production" && user.impersonatedBy) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message:
              "OMS writes are not allowed while impersonating in production",
          });
        }

        const completed = await completeCaseNoteWriteback(prisma, {
          meetingId,
          status,
          completedAt,
        });
        if (!completed) {
          throw new TRPCError({
            code: "CONFLICT",
            message: "No OMS write is in progress for this meeting",
          });
        }
      },
    ),
  createActionItem: auth0Procedure
    .input(createActionItemInputSchema)
    .mutation(
      async ({
        input: { meetingId, task, assignee },
        ctx: { prisma, user, isSkipAuth },
      }) => {
        const meeting = await prisma.meeting.findUnique({
          where: { id: meetingId },
          select: { staffEmail: true },
        });

        if (!meeting) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Meeting with that id was not found",
          });
        }

        if (!isSkipAuth && meeting.staffEmail !== user.email) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Only the meeting creator can modify action items",
          });
        }

        // Creating, editing or deleting an action item counts as an edit of
        // that section. Completing one doesn't
        const [item] = await prisma.$transaction([
          prisma.meetingActionItem.create({
            data: {
              meetingId,
              assignee,
              generatedTask: task,
              editedTask: null,
              completed: false,
              deleted: false,
              pipelineRunId: null,
            },
            select: {
              id: true,
              assignee: true,
              completed: true,
              editedTask: true,
              generatedTask: true,
              context: true,
              evidenceQuotes: true,
              deleted: true,
            },
          }),
          prisma.meeting.update({
            where: { id: meetingId },
            data: { actionItemsEditedAt: new Date() },
            select: { id: true },
          }),
        ]);
        return item;
      },
    ),
  updateActionItem: auth0Procedure
    .input(updateActionItemInputSchema)
    .mutation(
      async ({
        input: { actionItemId, task },
        ctx: { prisma, user, isSkipAuth },
      }) => {
        const item = await prisma.meetingActionItem.findUnique({
          where: { id: actionItemId },
          select: { meeting: { select: { staffEmail: true } } },
        });

        if (!item) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Action item with that id was not found",
          });
        }

        if (!isSkipAuth && item.meeting.staffEmail !== user.email) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Only the meeting creator can modify action items",
          });
        }

        return prisma.meetingActionItem.update({
          where: { id: actionItemId },
          data: {
            editedTask: task,
            meeting: { update: { actionItemsEditedAt: new Date() } },
          },
          select: {
            id: true,
            assignee: true,
            completed: true,
            editedTask: true,
            generatedTask: true,
            context: true,
            evidenceQuotes: true,
            deleted: true,
          },
        });
      },
    ),
  completeActionItem: auth0Procedure
    .input(completeActionItemInputSchema)
    .mutation(
      async ({
        input: { actionItemId },
        ctx: { prisma, user, isSkipAuth },
      }) => {
        const item = await prisma.meetingActionItem.findUnique({
          where: { id: actionItemId },
          select: {
            completed: true,
            meeting: { select: { staffEmail: true } },
          },
        });

        if (!item) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Action item with that id was not found",
          });
        }

        if (!isSkipAuth && item.meeting.staffEmail !== user.email) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Only the meeting creator can modify action items",
          });
        }

        return prisma.meetingActionItem.update({
          where: { id: actionItemId },
          data: { completed: !item.completed },
          select: {
            id: true,
            assignee: true,
            completed: true,
            editedTask: true,
            generatedTask: true,
            context: true,
            evidenceQuotes: true,
            deleted: true,
          },
        });
      },
    ),
  deleteActionItem: auth0Procedure
    .input(deleteActionItemInputSchema)
    .mutation(
      async ({
        input: { actionItemId },
        ctx: { prisma, user, isSkipAuth },
      }) => {
        const item = await prisma.meetingActionItem.findUnique({
          where: { id: actionItemId },
          select: { meeting: { select: { staffEmail: true } } },
        });

        if (!item) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Action item with that id was not found",
          });
        }

        if (!isSkipAuth && item.meeting.staffEmail !== user.email) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Only the meeting creator can modify action items",
          });
        }

        await prisma.meetingActionItem.update({
          where: { id: actionItemId },
          data: {
            deleted: true,
            deletedAt: new Date(),
            meeting: { update: { actionItemsEditedAt: new Date() } },
          },
        });
      },
    ),
});
