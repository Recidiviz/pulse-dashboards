// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2025 Recidiviz, Inc.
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

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";

import {
  captureException,
  captureMessage,
  getIsolationScope,
  withScope,
} from "@sentry/node";
import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import {
  serializerCompiler,
  validatorCompiler,
} from "fastify-type-provider-zod";
import { OAuth2Client } from "google-auth-library";
import { z } from "zod";

import { AUDIO_FORMATS } from "~@meetings/config";
import { getPrismaClientForStateCode } from "~@meetings/prisma";
import {
  PostMeetingProcessingStatus,
  StateCode,
} from "~@meetings/prisma/client";
import env from "~@meetings/server/env";
import {
  completeMeetingEvaluation,
  getStepFromMeetingStatus,
  getStepFromUserSetStep,
  handleNotetakingProcessing,
  handleTranscriptions,
  queueLlmajEvaluationTask,
  queueNotetakingTask,
} from "~@meetings/server/server/utils";
import {
  exportLabelStudioTask,
  exportLlmajTriageTask,
  findUploadedRecording,
  getRecordingDurationMs,
  labelStudioMeetingInclude,
  type LlmajGradedOutputs,
  PIPELINE_VERSION,
} from "~@meetings/tasks";
import { TranscriptValidationError } from "~@meetings/tasks/errors";
import {
  computeMissingMs,
  createEvaluatorClients,
  EVALUATOR_VERSION,
  runAllEvaluators,
} from "~@meetings/tasks/llm/evaluators";
import {
  DraftingOutputSchema,
  VerificationOutputSchema,
} from "~@meetings/tasks/llm/schemas";
import {
  formatMeetingStartForPrompt,
  formatTranscripts,
  normalizeNameCasing,
} from "~@meetings/tasks/llm/utils";
import { getAgencyConfig } from "~@meetings/trpc/routes/config/utils";
import { getPersonNameTokens } from "~@meetings/trpc/routes/meeting.helpers";
import { isCaseNoteLocked } from "~@meetings/trpc/routes/meeting/omsWriteback.helpers";
import { queueTranscriptionTask } from "~@meetings/trpc/routes/meeting/utils";
import {
  buildMeetingNotificationParams,
  MEETING_NOTIFICATION_SELECT,
  postMeetingErrorNotification,
} from "~@meetings/trpc/services/slack";

class AuthError extends Error {
  errorCode: number;

  constructor(message: string, errorCode: number) {
    super(message);
    this.name = "AuthError";
    this.errorCode = errorCode;
  }
}

async function verifyGoogleIdToken(authorizationHeaders: string | undefined) {
  const idToken = authorizationHeaders?.split(" ")[1];

  if (!idToken) {
    throw new AuthError("No bearer token was provided", 401);
  }

  const oAuth2Client = new OAuth2Client();

  const result = await oAuth2Client.verifyIdToken({
    idToken,
  });

  const payload = result.getPayload();

  // Any Google identity can mint a valid ID token; require the Cloud Tasks SA.
  if (
    !payload?.email_verified ||
    payload.email !== env.CLOUD_TASKS_SERVICE_ACCOUNT_EMAIL
  ) {
    throw new AuthError("Caller is not the Cloud Tasks service account", 401);
  }

  console.log(`Email verified: ${payload.email}`);
}

const taskRequestTagsSchema = z.object({
  stateCode: z.nativeEnum(StateCode),
  meetingId: z.string(),
});

async function authenticateInternalRequestPreHandlerFn<
  T extends FastifyRequest,
>(request: T, reply: FastifyReply) {
  const tags = taskRequestTagsSchema.safeParse(request.body);
  if (tags.success) {
    getIsolationScope().setTags(tags.data);
  }

  if (env.NODE_ENV === "development") {
    // Skip authentication in development mode
    return;
  }

  // Validate that the token in the request is from the expected service account
  try {
    await verifyGoogleIdToken(request.headers.authorization);
  } catch (err) {
    if (err instanceof AuthError) {
      return reply.status(err.errorCode).send(err);
    }

    request.log.warn({ err }, "Internal request token verification failed");
    return reply.status(401).send(new AuthError("Invalid token", 401));
  }
}

// Path params below are joined directly into a filesystem path. Allowing only
// these characters, with no leading dot, keeps them inside local storage.
const safePathSegmentSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-][A-Za-z0-9._-]{0,127}$/);

export function registerTaskRoutes(app: FastifyInstance) {
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  app.get("/health", async (_req, reply) => {
    return reply.status(200).send({ status: "ok" });
  });

  // Add content type parser for audio files - don't parse, just flag as handled
  app.addContentTypeParser(
    Object.values(AUDIO_FORMATS).flatMap((f) => f.acceptedMimeTypes),
    (req, payload, done) => {
      // Don't parse the body, just indicate we're handling this content type
      // The raw stream will be available via req.raw
      done(null);
    },
  );

  // Upload endpoint for local mode
  app.withTypeProvider<ZodTypeProvider>().route({
    method: "PUT",
    url: "/upload-audio/:stateCode/:meetingId/:filename",
    schema: {
      params: z.object({
        stateCode: z.nativeEnum(StateCode),
        meetingId: safePathSegmentSchema,
        filename: safePathSegmentSchema,
      }),
    },
    handler: async (req, reply) => {
      if (!env.IS_LOCAL_MODE) {
        return reply
          .status(400)
          .send("Uploading to server is only valid when running in local mode");
      }

      const { stateCode, meetingId, filename } = req.params;

      try {
        // Create directory if it doesn't exist
        const localStorageDir =
          env.LOCAL_STORAGE_DIR ?? path.join(os.tmpdir(), "meetings-local");
        const meetingDir = path.join(localStorageDir, stateCode, meetingId);

        if (!fs.existsSync(meetingDir)) {
          fs.mkdirSync(meetingDir, { recursive: true });
        }

        const filePath = path.join(meetingDir, filename);

        // Save the uploaded file from the raw request stream
        const fileStream = fs.createWriteStream(filePath);
        await pipeline(req.raw, fileStream);

        console.log(`Saved audio file to ${filePath}`);

        reply.code(200).send("File uploaded successfully");
      } catch (e) {
        console.error("Error uploading file:", e);
        reply.code(500).send("Error uploading file");
      }
    },
  });

  // Serve audio files from local storage in local mode
  app.withTypeProvider<ZodTypeProvider>().route({
    method: "GET",
    url: "/stream-audio/:stateCode/:meetingId/:filename",
    schema: {
      params: z.object({
        stateCode: z.nativeEnum(StateCode),
        meetingId: safePathSegmentSchema,
        filename: safePathSegmentSchema,
      }),
    },
    handler: async (req, reply) => {
      if (!env.IS_LOCAL_MODE) {
        return reply.status(400).send("Only available in local mode");
      }

      const { stateCode, meetingId, filename } = req.params;
      const localStorageDir =
        env.LOCAL_STORAGE_DIR ?? path.join(os.tmpdir(), "meetings-local");
      const fullPath = path.join(
        localStorageDir,
        stateCode,
        meetingId,
        filename,
      );

      if (!fs.existsSync(fullPath)) {
        return reply.status(404).send("Audio file not found");
      }

      const ext = path.extname(fullPath).slice(1);
      const format = AUDIO_FORMATS[ext as keyof typeof AUDIO_FORMATS];
      const contentType = format?.contentType ?? "application/octet-stream";

      const { size } = fs.statSync(fullPath);
      const rangeHeader = req.headers.range;

      // Safari requires byte-range support to play audio — it uses Range requests
      // to read metadata and to seek. Without honoring the range, it refuses to play.
      if (rangeHeader) {
        const [startStr, endStr] = rangeHeader.replace(/bytes=/, "").split("-");
        const start = parseInt(startStr, 10);
        const end = endStr ? parseInt(endStr, 10) : size - 1;
        return reply
          .status(206)
          .header("Content-Type", contentType)
          .header("Content-Range", `bytes ${start}-${end}/${size}`)
          .header("Accept-Ranges", "bytes")
          .header("Content-Length", end - start + 1)
          .send(fs.createReadStream(fullPath, { start, end }));
      }

      return reply
        .header("Content-Type", contentType)
        .header("Accept-Ranges", "bytes")
        .header("Content-Length", size)
        .send(fs.createReadStream(fullPath));
    },
  });

  // Stitching tasks queued before this route stopped stitching still arrive
  // here, so hand them to transcription. Remove once the stitching queue is
  // deleted.
  app.withTypeProvider<ZodTypeProvider>().route({
    method: "POST",
    url: "/stitch-audio",
    schema: {
      body: z.object({
        stateCode: z.nativeEnum(StateCode),
        meetingId: z.string(),
      }),
    },
    preHandler: [authenticateInternalRequestPreHandlerFn],
    handler: async (req, reply) => {
      const { stateCode, meetingId } = req.body;

      return withScope(async (scope) => {
        scope.setTag("meetingId", meetingId);
        scope.setTag("stateCode", stateCode);

        const prisma = getPrismaClientForStateCode(stateCode);
        try {
          await queueTranscriptionTask(stateCode, meetingId, prisma);
        } catch (e) {
          await prisma.meeting.update({
            where: {
              id: meetingId,
            },
            data: {
              postMeetingProcessingStatus:
                PostMeetingProcessingStatus.TRANSCRIPTION_ERROR,
            },
          });

          captureException(e);
          return reply.code(200).send("Transcription task queueing failed.");
        }

        return reply.code(200).send("Transcription task queued successfully.");
      });
    },
  });

  // TODO(#10219): Remove route-level authentication once this is moved to an internal-only service
  app.withTypeProvider<ZodTypeProvider>().route({
    method: "POST",
    url: "/transcribe-audio",
    schema: {
      body: z.object({
        stateCode: z.nativeEnum(StateCode),
        meetingId: z.string(),
      }),
    },
    preHandler: [authenticateInternalRequestPreHandlerFn],
    handler: async (req, reply) => {
      const { stateCode, meetingId } = req.body;

      return withScope(async (scope) => {
        scope.setTag("meetingId", meetingId);
        scope.setTag("stateCode", stateCode);

        const prisma = getPrismaClientForStateCode(stateCode);

        const existingMeeting = await prisma.meeting.findUniqueOrThrow({
          where: {
            id: meetingId,
          },
          select: { ...MEETING_NOTIFICATION_SELECT, transcriptDeletedAt: true },
        });

        // Re-transcribing would restore text the transcript TTL removed.
        if (existingMeeting.transcriptDeletedAt) {
          return reply
            .code(200)
            .send("Transcript has been redacted; skipping transcription.");
        }

        try {
          let meeting = await prisma.meeting.update({
            where: {
              id: meetingId,
            },
            data: {
              postMeetingProcessingStatus:
                PostMeetingProcessingStatus.TRANSCRIPTION_IN_PROGRESS,
            },
            include: { client: true, resident: true },
          });

          // A reprocess may already have pointed the meeting at a re-uploaded file
          if (!meeting.finalRecordingGCSPath) {
            const recording = await findUploadedRecording(
              meeting.recordingsGCSBucket,
              meeting.recordingsFolderPath,
            );

            if (!recording) {
              throw new Error(
                `No audio files found to transcribe for meeting ${meetingId}`,
              );
            }

            // A retried upload leaves same-sized copies of the recording, so the
            // newest one is complete. App builds from before the recording
            // refactor upload a piece on every pause instead, and those pieces
            // have to be joined by hand.
            const sizes = new Set(
              recording.uploadedFiles.map((file) => file.sizeBytes),
            );
            if (sizes.size > 1) {
              throw new Error(
                `Manual stitching required for meeting ${meetingId}: its folder holds recordings of different sizes`,
              );
            }

            if (recording.uploadedFiles.length > 1) {
              captureMessage(
                "Meeting folder holds retried uploads of the recording; transcribing the newest",
                {
                  level: "warning",
                  extra: { uploadedFiles: recording.uploadedFiles },
                },
              );
            }

            let durationMs = meeting.durationMs;
            if (durationMs === null) {
              durationMs = await getRecordingDurationMs(
                meeting.recordingsGCSBucket,
                recording.filePath,
              );
            }

            meeting = await prisma.meeting.update({
              where: {
                id: meetingId,
              },
              data: {
                finalRecordingGCSPath: recording.filePath,
                durationMs,
                ...(!meeting.endTime && {
                  endTime: new Date(meeting.startTime.getTime() + durationMs),
                }),
              },
              include: { client: true, resident: true },
            });
          }

          if (!meeting.finalRecordingGCSPath) {
            throw new Error("Final recording GCS path is not set for meeting");
          }

          const agencyKeywords =
            (await getAgencyConfig(stateCode))?.keywords ?? [];

          const person = meeting.client ?? meeting.resident;
          const personNameTokens = person ? getPersonNameTokens(person) : [];

          // TODO - AVild: Logged in staff member's name included in list of tokens

          const keywords = [...agencyKeywords, ...personNameTokens];

          const transcriptions = await handleTranscriptions({
            stateCode,
            meetingId,
            recordingsGCSBucket: meeting.recordingsGCSBucket,
            finalRecordingGCSPath: meeting.finalRecordingGCSPath,
            keywords,
          });

          // Upsert each transcription to handle retries in the case we got here
          // via the reprocess-meeting script.
          // Utterances must be handled explicitly here (rather than nested in the
          // meeting update) because prisma.transcription.upsert operates on the
          // Transcription model directly, so relation fields like `utterances`
          // must be passed as explicit relation operations.
          await prisma.$transaction(
            async (tx) => {
              // The TTL cleanup job locks this row to redact, so recheck under
              // the lock in case it ran while the provider was transcribing.
              const [locked] = await tx.$queryRaw<
                { transcriptDeletedAt: Date | null }[]
              >`SELECT "transcriptDeletedAt" FROM "Meeting" WHERE "id" = ${meetingId} FOR SHARE`;
              if (locked?.transcriptDeletedAt) {
                throw new Error(
                  "Transcript was redacted during transcription; discarding it",
                );
              }
              await Promise.all(
                transcriptions.map(({ utterances, ...transcription }) =>
                  tx.transcription.upsert({
                    where: {
                      provider_meetingId: {
                        provider: transcription.provider,
                        meetingId,
                      },
                    },
                    create: {
                      ...transcription,
                      meetingId,
                      utterances,
                    },
                    update: {
                      ...transcription,
                      utterances: {
                        deleteMany: {}, // delete all utterances for this transcription (scoped by foreign key)
                        createMany: utterances.createMany,
                      },
                    },
                  }),
                ),
              );
            },
            { timeout: 30_000 },
          );

          await prisma.meeting.update({
            where: {
              id: meetingId,
            },
            data: {
              postMeetingProcessingStatus:
                PostMeetingProcessingStatus.NOTETAKING_QUEUED,
            },
          });

          // Queue LLM processing task
          try {
            await queueNotetakingTask(stateCode, meetingId, prisma);
          } catch (e) {
            // Capture the exception but don't fail the task, since transcription succeeded
            captureException(e);
            return reply
              .code(200)
              .send(
                "Transcription completed successfully; queuing LLM processing failed.",
              );
          }
        } catch (e) {
          await prisma.meeting.update({
            where: {
              id: meetingId,
            },
            data: {
              postMeetingProcessingStatus:
                PostMeetingProcessingStatus.TRANSCRIPTION_ERROR,
            },
          });

          postMeetingErrorNotification({
            ...buildMeetingNotificationParams(existingMeeting, {
              meetingId,
              stateCode,
            }),
            errorStep: "transcription",
          }).catch((err) => {
            captureException(err);
            console.error("Failed to post Slack error notification", err);
          });

          captureException(e);

          // Rethrow the error so the task fails and can be retried, if we want it to, as well as for sentry logging.
          throw e;
        }

        return reply.code(200).send("Transcription completed successfully");
      });
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    method: "POST",
    url: "/process-notetaking",
    schema: {
      body: z.object({
        stateCode: z.nativeEnum(StateCode),
        meetingId: z.string(),
      }),
    },
    preHandler: [authenticateInternalRequestPreHandlerFn],
    handler: async (req, reply) => {
      const { stateCode, meetingId } = req.body;

      return withScope(async (scope) => {
        scope.setTag("meetingId", meetingId);
        scope.setTag("stateCode", stateCode);
        scope.setTag("pipelineVersion", PIPELINE_VERSION);

        const prisma = getPrismaClientForStateCode(stateCode);

        // Try and find the meeting and fail fast if it doesn't exist
        const existingMeeting = await prisma.meeting.findUniqueOrThrow({
          where: {
            id: meetingId,
          },
          select: MEETING_NOTIFICATION_SELECT,
        });

        try {
          await prisma.meeting.update({
            where: {
              id: meetingId,
            },
            data: {
              postMeetingProcessingStatus:
                PostMeetingProcessingStatus.NOTETAKING_IN_PROGRESS,
            },
          });

          // Run the LLM processing pipeline
          const result = await handleNotetakingProcessing({
            meetingId,
            stateCode,
            prisma,
          });

          if (await isCaseNoteLocked(prisma, meetingId)) {
            await prisma.meeting.update({
              where: { id: meetingId },
              data: {
                postMeetingProcessingStatus:
                  PostMeetingProcessingStatus.COMPLETED,
              },
            });
            captureMessage(
              "Discarded regenerated notes: the case note was sent to the OMS",
              { level: "warning" },
            );
            return reply
              .code(200)
              .send("Notes discarded - the case note was sent to the OMS.");
          }

          // Always persist staff feedback (it's bundled into the writer agent's
          // single LLM call). The API layer decides whether to surface it based
          // on the agency's staffFeedbackEnabled flag — storing it
          // unconditionally lets us backfill existing meetings if a state is
          // enabled later.

          await prisma.meeting.update({
            where: {
              id: meetingId,
            },
            data: {
              caseNote: result.output.caseNote,
              staffFeedback: result.output.staffFeedback,
              staffFeedbackGeneratedAt: new Date(),
              // Tags this feedback content to the pipeline run that produced it,
              // so prior OutputVote rows are invalidated on reprocess (when
              // the pipeline run id advances).
              outputsPipelineRunId: result.output.pipelineRunId,
              // Bind new NoteApproval rows to this run; clear edit stamps (fresh LLM output).
              notetakingPipelineRunId: result.output.pipelineRunId,
              caseNoteEditedAt: null,
              actionItemsEditedAt: null,
              // Not ready until the LLM judge has graded the new notes; the
              // evaluation task moves it to COMPLETED.
              postMeetingProcessingStatus:
                PostMeetingProcessingStatus.EVALUATION_IN_PROGRESS,
              meetingActionItems: {
                createMany: {
                  data: result.output.actionItems.map((item) => ({
                    assignee: item.assignee,
                    generatedTask: item.task,
                    context: item.context ?? null,
                    evidenceQuotes: item.evidenceQuotes ?? [],
                    completed: false,
                    deleted: false,
                    pipelineRunId: result.output.pipelineRunId,
                  })),
                },
              },
            },
          });
        } catch (e) {
          // Set error status at the current stage
          await prisma.meeting.update({
            where: {
              id: meetingId,
            },
            data: {
              postMeetingProcessingStatus:
                PostMeetingProcessingStatus.NOTETAKING_ERROR,
            },
          });

          postMeetingErrorNotification({
            ...buildMeetingNotificationParams(existingMeeting, {
              meetingId,
              stateCode,
            }),
            errorStep: "notetaking",
            additionalInfo:
              e instanceof TranscriptValidationError ? e.message : undefined,
          }).catch((err) => {
            captureException(err);
            console.error("Failed to post Slack error notification", err);
          });

          captureException(e);

          // Rethrow the error so the task fails and can be retried
          throw e;
        }

        await queueLlmajEvaluationTask(stateCode, meetingId).catch(
          async (e) => {
            captureException(e);
            console.error("Failed to queue LLMAJ evaluation task", e);
            // Nothing will finish the evaluation, so release the meeting now
            await completeMeetingEvaluation(prisma, stateCode, meetingId).catch(
              (err) => {
                captureException(err);
                console.error("Failed to complete meeting evaluation", err);
              },
            );
          },
        );

        return reply
          .code(200)
          .send("Notetaking process completed successfully");
      });
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    method: "POST",
    url: "/run-llmaj-evaluation",
    schema: {
      body: z.object({
        stateCode: z.nativeEnum(StateCode),
        meetingId: z.string(),
      }),
    },
    preHandler: [authenticateInternalRequestPreHandlerFn],
    handler: async (req) => {
      const { stateCode, meetingId } = req.body;

      return withScope(async (scope) => {
        scope.setTag("meetingId", meetingId);
        scope.setTag("stateCode", stateCode);

        const prisma = getPrismaClientForStateCode(stateCode);

        try {
          const pipelineRun = await prisma.notetakingPipelineRun.findFirst({
            where: { meetingId, status: "SUCCESS" },
            include: {
              agentExecutions: {
                where: { agentType: { in: ["DRAFTING", "VERIFICATION"] } },
                orderBy: { attemptNumber: "desc" },
              },
            },
            orderBy: { createdAt: "desc" },
          });

          if (!pipelineRun) {
            return "No successful pipeline run found for meeting; skipping.";
          }

          const alreadyEvaluated =
            await prisma.notetakingEvaluationRun.findFirst({
              where: {
                pipelineRunId: pipelineRun.id,
                evaluatorVersion: EVALUATOR_VERSION,
              },
            });

          if (alreadyEvaluated) {
            return "Pipeline run already evaluated at current version; skipping.";
          }

          const draftingExecution = pipelineRun.agentExecutions
            .filter((e) => e.agentType === "DRAFTING")
            .find((e) => DraftingOutputSchema.safeParse(e.outputData).success);
          const draftingOutput = draftingExecution
            ? DraftingOutputSchema.parse(draftingExecution.outputData)
            : null;

          const verificationExecution = pipelineRun.agentExecutions.find(
            (e) => e.agentType === "VERIFICATION",
          );
          const verificationParsed = verificationExecution
            ? VerificationOutputSchema.safeParse(
                verificationExecution.outputData,
              )
            : null;
          const verificationOutput = verificationParsed?.success
            ? verificationParsed.data
            : null;

          if (!draftingOutput || !verificationOutput) {
            return "Missing drafting or verification output for pipeline run; skipping.";
          }

          const meeting = await prisma.meeting.findUnique({
            where: { id: meetingId },
            include: labelStudioMeetingInclude,
          });

          if (
            !meeting ||
            !meeting.finalRecordingGCSPath ||
            meeting.transcriptions.length === 0 ||
            meeting.transcriptDeletedAt
          ) {
            return "Missing audio or transcripts for meeting; skipping.";
          }

          const {
            timestampedByProvider: transcriptsByProvider,
            best: bestTranscript,
          } = formatTranscripts(meeting.transcriptions);
          const bestProvider =
            meeting.transcriptions[0].provider === "ASSEMBLYAI"
              ? "assemblyai"
              : "deepgram";

          const person = meeting.client ?? meeting.resident;
          const inputs = {
            audioBucket: meeting.recordingsGCSBucket,
            audioPath: meeting.finalRecordingGCSPath,
            transcriptsByProvider,
            bestTranscript,
            timestampedBestTranscript: transcriptsByProvider[bestProvider],
            missingAudioMs: computeMissingMs(
              meeting.startTime,
              meeting.endTime,
              meeting.durationMs,
            ),
            caseNote: draftingOutput.caseNote,
            actionItems: verificationOutput.actionItems,
            meetingContext: {
              personName: person
                ? normalizeNameCasing(
                    [person.givenNames, person.surname]
                      .filter(Boolean)
                      .join(" "),
                  )
                : undefined,
              staffEmail: meeting.staffEmail,
              staffNotes: meeting.userNotepadNotes ?? undefined,
              meetingStart: formatMeetingStartForPrompt(
                meeting.startTime,
                stateCode,
                meeting.timeZone,
              ),
            },
          };

          const evaluatorClients = {
            ...createEvaluatorClients(stateCode),
            runAudioIssues: true,
          };
          const { scores, langsmithTraceId } = await runAllEvaluators(
            evaluatorClients,
            inputs,
          );

          const evaluationRun = await prisma.notetakingEvaluationRun.create({
            data: {
              pipelineRunId: pipelineRun.id,
              evaluatorVersion: EVALUATOR_VERSION,
              scores,
              langsmithTraceId,
            },
          });

          const llmajSuccessMessage = "LLMAJ evaluation completed successfully";

          // Exports are fully skipped for US_DEMO in production — staging US_DEMO
          // meetings should still flow to Label Studio.
          if (
            stateCode === StateCode.US_DEMO &&
            env.DEPLOY_ENV === "production"
          ) {
            return llmajSuccessMessage;
          }

          // Two label studio task export paths exist:
          // 1. Full review (label-studio-task.json): a random sample excluding
          //    meetings sent to LLMAJ triage, (see labelStudioReviewPercent, default
          //    100%) to be graded from scratch, which is how the judge's miss rate
          //    is measured.
          //
          //    TODO(MM-674): remove labelStudioAlwaysReviewPartial
          //    PARTIAL-graded meetings are also forced in when
          //    labelStudioAlwaysReviewPartial is set.
          //
          // 2. LLMAJ triage (llmaj-triage-task.json): every BAD-graded meeting,
          //    and every PARTIAL-graded one when llmajTriageMinGrade is PARTIAL.
          //
          // Because triaged meetings are excluded from full-review, a given meeting
          // can generate at most ONE labeling task.

          const agencyConfig = await getAgencyConfig(stateCode).catch((e) => {
            // Catch any errors from fetching/parsing the agency config and
            // assume default behavior (100% sample) to avoid losing the full
            // review task.
            captureException(e);
            console.error("Failed to fetch agency config", e);
            return undefined;
          });

          const reviewPercent = agencyConfig?.labelStudioReviewPercent ?? 100;
          const sampledForReview = Math.random() * 100 < reviewPercent;

          const gradedBad =
            scores.caseNote?.grade === "BAD" ||
            scores.actionItems?.grade === "BAD" ||
            scores.overall?.grade === "BAD";

          const gradedPartial = [
            scores.caseNote,
            scores.actionItems,
            scores.overall,
          ].some((s) => s?.grade === "PARTIAL");
          const alwaysReviewPartial =
            agencyConfig?.labelStudioAlwaysReviewPartial ?? false;

          const forcedFullReview = alwaysReviewPartial && gradedPartial;

          const triageMinGrade = agencyConfig?.llmajTriageMinGrade ?? "BAD";
          const sendToTriage =
            gradedBad || (triageMinGrade === "PARTIAL" && gradedPartial);

          // Path for full-review Label Studio task
          if (!sendToTriage && (sampledForReview || forcedFullReview)) {
            exportLabelStudioTask(meeting, stateCode, gradedBad).catch((e) => {
              captureException(e);
              console.error("Failed to export Label Studio task to GCS", e);
            });
          }

          // Path for LLMAJ triage task
          if (sendToTriage) {
            const gradedOutputs: LlmajGradedOutputs = {
              caseNote: draftingOutput.caseNote,
              actionItems: verificationOutput.actionItems.map(
                ({ task, assignee, deadline }) => ({
                  task,
                  assignee,
                  deadline,
                }),
              ),
            };
            exportLlmajTriageTask(
              meeting,
              evaluationRun,
              stateCode,
              gradedOutputs,
              triageMinGrade,
            ).catch((e) => {
              captureException(e);
              console.error("Failed to export LLMAJ triage task to GCS", e);
            });
          }

          return llmajSuccessMessage;
        } finally {
          // However the evaluation ended, the meeting is ready now
          await completeMeetingEvaluation(prisma, stateCode, meetingId).catch(
            (e) => {
              captureException(e);
              console.error("Failed to complete meeting evaluation", e);
            },
          );
        }
      });
    },
  });

  app.withTypeProvider<ZodTypeProvider>().route({
    method: "POST",
    url: "/reprocess-meeting",
    schema: {
      body: z.object({
        stateCode: z.nativeEnum(StateCode),
        meetingId: z.string(),
        step: z.enum(["transcription", "notetaking"]).optional(),
        gcsPath: z.string().optional(),
      }),
    },
    preHandler: [authenticateInternalRequestPreHandlerFn],
    handler: async (req, reply) => {
      const { stateCode, meetingId, step, gcsPath } = req.body;

      return withScope(async (scope) => {
        scope.setTag("meetingId", meetingId);
        scope.setTag("stateCode", stateCode);

        const prisma = getPrismaClientForStateCode(stateCode);

        // Try and find the meeting and fail fast if it doesn't exist
        let meeting = await prisma.meeting.findUniqueOrThrow({
          where: {
            id: meetingId,
          },
        });

        // Every step ends in transcription or notetaking, which a redacted
        // transcript can't support; queueing would strand the status.
        if (meeting.transcriptDeletedAt) {
          return reply
            .code(200)
            .send("Nothing to queue - transcript has been redacted.");
        }

        if (await isCaseNoteLocked(prisma, meetingId)) {
          return reply
            .code(409)
            .send(
              "Can't reprocess - the case note is being written or was already written to the OMS.",
            );
        }

        if (gcsPath) {
          meeting = await prisma.meeting.update({
            where: { id: meetingId },
            data: { finalRecordingGCSPath: gcsPath },
          });
        }

        const stepToProcess =
          getStepFromUserSetStep(step) ??
          getStepFromMeetingStatus(meeting.postMeetingProcessingStatus);

        if (!stepToProcess) {
          return reply
            .code(200)
            .send(
              "Nothing to queue - meeting is being actively processed or is completed.",
            );
        } else if (stepToProcess === "TRANSCRIPTION") {
          try {
            await queueTranscriptionTask(stateCode, meetingId, prisma);
          } catch (e) {
            await prisma.meeting.update({
              where: {
                id: meetingId,
              },
              data: {
                postMeetingProcessingStatus:
                  PostMeetingProcessingStatus.TRANSCRIPTION_ERROR,
              },
            });

            captureException(e);
            return reply.code(200).send("Transcription task queueing failed.");
          }

          return reply
            .code(200)
            .send("Transcription task queued successfully.");
        } else if (stepToProcess === "NOTETAKING") {
          try {
            await queueNotetakingTask(stateCode, meetingId, prisma);
          } catch (e) {
            // Capture the exception
            captureException(e);
            return reply
              .code(200)
              .send("Notetaking processing task queueing failed.");
          }

          return reply
            .code(200)
            .send("Notetaking processing task queued successfully.");
        }
      });
    },
  });
}
