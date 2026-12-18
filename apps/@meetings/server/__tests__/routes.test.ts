// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2024 Recidiviz, Inc.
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

import { TranscriptUtterance } from "assemblyai";
import { describe, MockInstance, test, vi } from "vitest";

import {
  CaseNoteWritebackStatus,
  PostMeetingProcessingStatus,
  TranscriptionProvider,
} from "~@meetings/prisma/client";
import env from "~@meetings/server/env";
import {
  mockCloudTasksClient,
  setGetPayloadImp,
  testAndGetSentryReports,
  testPrismaClient,
  testServer,
} from "~@meetings/server/test/setup";
import { fakeClient, fakeMeeting } from "~@meetings/server/test/setup/seed";
import * as tasks from "~@meetings/tasks";
import * as evaluators from "~@meetings/tasks/llm/evaluators";
import * as configUtils from "~@meetings/trpc/routes/config/utils";
import * as slackService from "~@meetings/trpc/services/slack";

const FAKE_ASSEMBLYAI_TRANSCRIPT_OBJECT = {
  confidence: 0.95,
  utterances: [
    {
      confidence: 0.98,
      end: 3800,
      speaker: "B",
      start: 1800,
      text: "This is the second mock transcription sentence.",
    },
    {
      confidence: 0.96,
      end: 1800,
      speaker: "A",
      start: 0,
      text: "This is the first mock transcription sentence.",
    },
  ] satisfies Omit<TranscriptUtterance, "words">[],
};

const FAKE_DEEPGRAM_TRANSCRIPT_OBJECT = {
  results: {
    channels: [
      {
        alternatives: [
          {
            confidence: 0.5,
          },
        ],
      },
    ],
    summary: { result: "This is a mock summary of the transcription." },
    utterances: [
      {
        confidence: 0.98,
        end: 3.8,
        speaker: 0,
        start: 1.8,
        transcript: "This is the second mock transcription sentence.",
      },
      {
        confidence: 0.96,
        end: 1.8,
        speaker: 1,
        start: 0,
        transcript: "This is the first mock transcription sentence.",
      },
    ],
  },
};

const mockFindUploadedRecording = vi.spyOn(tasks, "findUploadedRecording");
const mockGetRecordingDurationMs = vi.spyOn(tasks, "getRecordingDurationMs");
const mockTranscribeAudioWithAssemblyAI = vi.spyOn(
  tasks,
  "transcribeAudioWithAssemblyAI",
);
const mockTranscribeAudioWithDeepgram = vi.spyOn(
  tasks,
  "transcribeAudioWithDeepgram",
);
const mockExportLabelStudioTask = vi.spyOn(tasks, "exportLabelStudioTask");
const mockExportLlmajTriageTask = vi.spyOn(tasks, "exportLlmajTriageTask");
const mockRunAllEvaluators = vi.spyOn(evaluators, "runAllEvaluators");
const mockGetAgencyConfig = vi.spyOn(configUtils, "getAgencyConfig");
vi.spyOn(evaluators, "createEvaluatorClients").mockReturnValue(
  {} as ReturnType<typeof evaluators.createEvaluatorClients>,
);

// Make these succeed by default
mockFindUploadedRecording.mockImplementation(async () => {
  return {
    filePath: "uploaded-path.m4a",
    uploadedFiles: [{ fileName: "uploaded-path.m4a", sizeBytes: 2048 }],
  };
});
mockGetRecordingDurationMs.mockResolvedValue(1000);
mockExportLabelStudioTask.mockImplementation(
  vi.fn().mockResolvedValue(undefined),
);
mockExportLlmajTriageTask.mockImplementation(vi.fn().mockResolvedValue(true));
mockRunAllEvaluators.mockImplementation(
  vi.fn().mockResolvedValue({
    scores: {
      transcriptComparison: null,
      caseNote: null,
      actionItems: null,
      overall: null,
    },
    langsmithTraceId: undefined,
  }),
);
const BAD_CASE_NOTE_EVALUATION = {
  scores: {
    transcriptComparison: null,
    caseNote: {
      rationale: "Contains errors",
      grade: "BAD" as const,
      hallucinations: [],
      omissions: [],
    },
    actionItems: null,
    overall: null,
  },
  langsmithTraceId: undefined,
};
const PARTIAL_ACTION_ITEMS_EVALUATION = {
  scores: {
    transcriptComparison: null,
    caseNote: null,
    actionItems: {
      rationale: "Missed a follow-up date",
      grade: "PARTIAL" as const,
      hallucinations: [],
      omissions: [],
    },
    overall: null,
  },
  langsmithTraceId: undefined,
};
mockTranscribeAudioWithAssemblyAI.mockImplementation(
  vi.fn().mockResolvedValue(FAKE_ASSEMBLYAI_TRANSCRIPT_OBJECT),
);
mockTranscribeAudioWithDeepgram.mockImplementation(
  vi.fn().mockResolvedValue(FAKE_DEEPGRAM_TRANSCRIPT_OBJECT),
);

describe("tasks", () => {
  describe("auth preHandler", () => {
    test.each([
      "/stitch-audio",
      "/transcribe-audio",
      "/process-notetaking",
      "/run-llmaj-evaluation",
      "/reprocess-meeting",
    ])(
      "Should tag the Sentry event with meetingId and stateCode when %s fails auth",
      async (url) => {
        setGetPayloadImp(
          vi.fn().mockImplementation(() => {
            throw new Error("Token used too late");
          }),
        );

        const response = await testServer.inject({
          method: "POST",
          url,
          headers: { authorization: `Bearer token` },
          body: {
            stateCode: "US_NE",
            meetingId: fakeMeeting.id,
          },
        });

        expect(response.statusCode).toBe(401);
        const [report] = await testAndGetSentryReports();
        expect(report.tags).toEqual(
          expect.objectContaining({
            meetingId: fakeMeeting.id,
            stateCode: "US_NE",
          }),
        );
      },
    );
  });

  describe("/stitch-audio", () => {
    test("Should return authorization error if token is not provided", async () => {
      const response = await testServer.inject({
        method: "POST",
        url: "/stitch-audio",
        body: {
          stateCode: "US_NE",
          meetingId: fakeMeeting.id,
        },
      });

      expect(response.statusCode).toBe(401);
    });

    test("Should queue transcription for a stitching task queued before deploy", async () => {
      await testPrismaClient.meeting.update({
        where: { id: fakeMeeting.id },
        data: {
          postMeetingProcessingStatus:
            PostMeetingProcessingStatus.STITCHING_QUEUED,
        },
      });

      const response = await testServer.inject({
        method: "POST",
        url: "/stitch-audio",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: fakeMeeting.id,
        },
      });

      expect(response.statusCode).toBe(200);

      const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
        where: { id: fakeMeeting.id },
      });
      expect(meeting.postMeetingProcessingStatus).toBe(
        PostMeetingProcessingStatus.TRANSCRIPTION_QUEUED,
      );
      expect(mockCloudTasksClient.createTask).toHaveBeenCalledWith(
        expect.objectContaining({
          parent:
            "projects/test-project/locations/us-central1/queues/transcription-task-queue",
        }),
      );
    });

    test("Should set transcription error if queueing transcription fails", async () => {
      mockCloudTasksClient.createTask.mockRejectedValueOnce(new Error());

      const response = await testServer.inject({
        method: "POST",
        url: "/stitch-audio",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: fakeMeeting.id,
        },
      });

      expect(response.statusCode).toBe(200);

      const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
        where: { id: fakeMeeting.id },
      });
      expect(meeting.postMeetingProcessingStatus).toBe(
        PostMeetingProcessingStatus.TRANSCRIPTION_ERROR,
      );
    });
  });

  describe("/transcribe-audio", () => {
    beforeEach(async () => {
      // Set the state to what is expected before queueing transcription
      await testPrismaClient.meeting.update({
        where: { id: fakeMeeting.id },
        data: {
          finalRecordingGCSPath: "final-path.m4a",
          postMeetingProcessingStatus:
            PostMeetingProcessingStatus.TRANSCRIPTION_QUEUED,
        },
      });
    });

    describe("auth", () => {
      test("Should return authorization error if token is not provided", async () => {
        const response = await testServer.inject({
          method: "POST",
          url: "/transcribe-audio",
          body: {
            stateCode: "US_NE",
            meetingId: fakeMeeting.id,
          },
        });

        expect(response.statusCode).toBe(401);
        expect(JSON.parse(response.body)).toEqual(
          expect.objectContaining({
            error: "Unauthorized",
            message: "No bearer token was provided",
          }),
        );
      });

      test("Should return authorization error if token is invalid", async () => {
        setGetPayloadImp(
          vi.fn().mockReturnValue({
            email_verified: false,
            email: "test-service-account-email@recidiviz-test.org",
          }),
        );

        const response = await testServer.inject({
          method: "POST",
          url: "/transcribe-audio",
          headers: { authorization: `Bearer token` },
          body: {
            stateCode: "US_NE",
            meetingId: fakeMeeting.id,
          },
        });

        expect(response.statusCode).toBe(401);
        expect(JSON.parse(response.body)).toEqual(
          expect.objectContaining({
            error: "Unauthorized",
            message: "Caller is not the Cloud Tasks service account",
          }),
        );
      });

      test("Should not leak token verification error details", async () => {
        setGetPayloadImp(
          vi.fn().mockImplementation(() => {
            throw new Error(
              "Wrong recipient, payload audience != requiredAudience",
            );
          }),
        );

        const response = await testServer.inject({
          method: "POST",
          url: "/transcribe-audio",
          headers: { authorization: `Bearer token` },
          body: {
            stateCode: "US_NE",
            meetingId: fakeMeeting.id,
          },
        });

        expect(response.statusCode).toBe(401);
        expect(response.body).not.toContain("audience");
        expect(JSON.parse(response.body)).toEqual(
          expect.objectContaining({ message: "Invalid token" }),
        );
      });
    });

    test("Should return 500 if meeting does not exist", async () => {
      const response = await testServer.inject({
        method: "POST",
        url: "/transcribe-audio",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: "Not a meeting",
        },
      });

      expect(response.statusCode).toBe(500);
      expect(JSON.parse(response.body)).toEqual(
        expect.objectContaining({
          error: "Internal Server Error",
          message: expect.stringContaining(
            "Invalid `prisma.meeting.findUniqueOrThrow()` invocation",
          ),
        }),
      );
    });

    test("Should transcribe the uploaded recording when no final recording path is set", async () => {
      await testPrismaClient.meeting.update({
        where: { id: fakeMeeting.id },
        data: { finalRecordingGCSPath: null, durationMs: null },
      });

      const response = await testServer.inject({
        method: "POST",
        url: "/transcribe-audio",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: fakeMeeting.id,
        },
      });

      expect(response.statusCode).toBe(200);

      const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
        where: { id: fakeMeeting.id },
      });

      expect(meeting).toEqual(
        expect.objectContaining({
          finalRecordingGCSPath: "uploaded-path.m4a",
          durationMs: 1000,
        }),
      );
      expect(mockGetRecordingDurationMs).toHaveBeenCalledWith(
        "test-bucket",
        "uploaded-path.m4a",
      );
      await testAndGetSentryReports(0);
      expect(mockTranscribeAudioWithAssemblyAI).toHaveBeenCalledWith(
        expect.any(String),
        "uploaded-path.m4a",
        expect.any(String),
        expect.any(Array),
      );
    });

    test("Should keep the duration the app reported without measuring the upload", async () => {
      const startTime = new Date("2026-11-17T15:00:00Z");
      await testPrismaClient.meeting.update({
        where: { id: fakeMeeting.id },
        data: {
          finalRecordingGCSPath: null,
          startTime,
          endTime: null,
          durationMs: 1834000,
        },
      });

      const response = await testServer.inject({
        method: "POST",
        url: "/transcribe-audio",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: fakeMeeting.id,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(mockGetRecordingDurationMs).not.toHaveBeenCalled();

      const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
        where: { id: fakeMeeting.id },
      });
      expect(meeting).toEqual(
        expect.objectContaining({
          finalRecordingGCSPath: "uploaded-path.m4a",
          durationMs: 1834000,
          endTime: new Date("2026-11-17T15:30:34Z"),
        }),
      );
    });

    test("Should return 500 and set transcription error if the folder holds recordings of different sizes", async () => {
      mockFindUploadedRecording.mockResolvedValueOnce({
        filePath: "US_NE/meeting-1/1760832300.m4a",
        uploadedFiles: [
          { fileName: "US_NE/meeting-1/1760832000.m4a", sizeBytes: 1048576 },
          { fileName: "US_NE/meeting-1/1760832300.m4a", sizeBytes: 524288 },
        ],
      });
      await testPrismaClient.meeting.update({
        where: { id: fakeMeeting.id },
        data: { finalRecordingGCSPath: null },
      });

      const response = await testServer.inject({
        method: "POST",
        url: "/transcribe-audio",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: fakeMeeting.id,
        },
      });

      expect(response.statusCode).toBe(500);
      expect(JSON.parse(response.body)).toEqual(
        expect.objectContaining({
          message: expect.stringContaining("Manual stitching required"),
        }),
      );

      const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
        where: { id: fakeMeeting.id },
      });
      expect(meeting.postMeetingProcessingStatus).toBe(
        PostMeetingProcessingStatus.TRANSCRIPTION_ERROR,
      );
      expect(meeting.finalRecordingGCSPath).toBeNull();
      expect(mockTranscribeAudioWithAssemblyAI).not.toHaveBeenCalled();
    });

    test("Should transcribe the newest retried upload and warn Sentry with every file's size", async () => {
      const uploadedFiles = [
        { fileName: "US_NE/meeting-1/1760832000.m4a", sizeBytes: 1048576 },
        { fileName: "US_NE/meeting-1/1760832300.m4a", sizeBytes: 1048576 },
      ];
      mockFindUploadedRecording.mockResolvedValueOnce({
        filePath: "US_NE/meeting-1/1760832300.m4a",
        uploadedFiles,
      });
      await testPrismaClient.meeting.update({
        where: { id: fakeMeeting.id },
        data: { finalRecordingGCSPath: null },
      });

      const response = await testServer.inject({
        method: "POST",
        url: "/transcribe-audio",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: fakeMeeting.id,
        },
      });

      expect(response.statusCode).toBe(200);

      expect(mockTranscribeAudioWithAssemblyAI).toHaveBeenCalledWith(
        expect.any(String),
        "US_NE/meeting-1/1760832300.m4a",
        expect.any(String),
        expect.any(Array),
      );

      const [report] = await testAndGetSentryReports();
      expect(report.level).toBe("warning");
      expect(report.message).toContain("retried uploads");
      expect(report.extra?.["uploadedFiles"]).toEqual(uploadedFiles);
      expect(report.tags?.["meetingId"]).toBe(fakeMeeting.id);
    });

    test("Should keep an existing final recording path without looking for uploads", async () => {
      const response = await testServer.inject({
        method: "POST",
        url: "/transcribe-audio",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: fakeMeeting.id,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(mockFindUploadedRecording).not.toHaveBeenCalled();
      expect(mockTranscribeAudioWithAssemblyAI).toHaveBeenCalledWith(
        expect.any(String),
        "final-path.m4a",
        expect.any(String),
        expect.any(Array),
      );
    });

    test("Should return 500 and set transcription error if there is no uploaded audio", async () => {
      mockFindUploadedRecording.mockResolvedValueOnce(null);
      await testPrismaClient.meeting.update({
        where: { id: fakeMeeting.id },
        data: { finalRecordingGCSPath: null },
      });

      const response = await testServer.inject({
        method: "POST",
        url: "/transcribe-audio",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: fakeMeeting.id,
        },
      });

      expect(response.statusCode).toBe(500);
      expect(JSON.parse(response.body)).toEqual(
        expect.objectContaining({
          error: "Internal Server Error",
          message: `No audio files found to transcribe for meeting ${fakeMeeting.id}`,
        }),
      );

      const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
        where: { id: fakeMeeting.id },
      });

      expect(meeting.postMeetingProcessingStatus).toBe(
        PostMeetingProcessingStatus.TRANSCRIPTION_ERROR,
      );
    });

    test("Should return 500 and set transcription error if looking up the uploaded recording fails", async () => {
      mockFindUploadedRecording.mockRejectedValueOnce(
        new Error("GCS lookup failed"),
      );
      await testPrismaClient.meeting.update({
        where: { id: fakeMeeting.id },
        data: { finalRecordingGCSPath: null },
      });

      const response = await testServer.inject({
        method: "POST",
        url: "/transcribe-audio",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: fakeMeeting.id,
        },
      });

      expect(response.statusCode).toBe(500);

      const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
        where: { id: fakeMeeting.id },
      });

      expect(meeting).toEqual(
        expect.objectContaining({
          finalRecordingGCSPath: null,
          postMeetingProcessingStatus:
            PostMeetingProcessingStatus.TRANSCRIPTION_ERROR,
        }),
      );
    });

    test("Should skip without transcribing if the transcript has been redacted", async () => {
      await testPrismaClient.meeting.update({
        where: { id: fakeMeeting.id },
        data: { transcriptDeletedAt: new Date() },
      });

      const response = await testServer.inject({
        method: "POST",
        url: "/transcribe-audio",
        headers: { authorization: `Bearer token` },
        body: { stateCode: "US_NE", meetingId: fakeMeeting.id },
      });

      expect(response.statusCode).toBe(200);
      expect(response.body).toContain("Transcript has been redacted");
      expect(mockTranscribeAudioWithAssemblyAI).not.toHaveBeenCalled();
      const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
        where: { id: fakeMeeting.id },
      });
      expect(meeting.postMeetingProcessingStatus).toBe(
        PostMeetingProcessingStatus.TRANSCRIPTION_QUEUED,
      );
    });

    test("Should discard the transcript if it was redacted while transcribing", async () => {
      // Simulate the TTL cleanup job committing while the provider transcribes.
      mockTranscribeAudioWithAssemblyAI.mockImplementationOnce(
        vi.fn().mockImplementation(async () => {
          await testPrismaClient.meeting.update({
            where: { id: fakeMeeting.id },
            data: { transcriptDeletedAt: new Date() },
          });
          return FAKE_ASSEMBLYAI_TRANSCRIPT_OBJECT;
        }),
      );

      const response = await testServer.inject({
        method: "POST",
        url: "/transcribe-audio",
        headers: { authorization: `Bearer token` },
        body: { stateCode: "US_NE", meetingId: fakeMeeting.id },
      });

      expect(response.statusCode).toBe(500);
      expect(
        await testPrismaClient.transcription.count({
          where: { meetingId: fakeMeeting.id },
        }),
      ).toBe(0);
    });

    test("Should return 500 and set transcription error if both transcriptions fail", async () => {
      mockTranscribeAudioWithAssemblyAI.mockImplementationOnce(async () => {
        throw new Error("Assembly transcription failed");
      });
      mockTranscribeAudioWithDeepgram.mockImplementationOnce(async () => {
        throw new Error("Deepgram transcription failed");
      });

      const response = await testServer.inject({
        method: "POST",
        url: "/transcribe-audio",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: fakeMeeting.id,
        },
      });

      expect(response.statusCode).toBe(500);
      expect(JSON.parse(response.body)).toEqual(
        expect.objectContaining({
          error: "Internal Server Error",
          message: `Both the AssemblyAI and fallback transcriptions failed with these errors:
            AssemblyAI: Error: Assembly transcription failed
            Fallback (Deepgram): Error: Deepgram transcription failed`,
        }),
      );

      const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
        where: { id: fakeMeeting.id },
      });

      expect(meeting.postMeetingProcessingStatus).toBe(
        PostMeetingProcessingStatus.TRANSCRIPTION_ERROR,
      );
    });

    test("Should not call Deepgram if AssemblyAI's confidence is above the threshold", async () => {
      const response = await testServer.inject({
        method: "POST",
        url: "/transcribe-audio",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: fakeMeeting.id,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(mockTranscribeAudioWithDeepgram).not.toHaveBeenCalled();

      const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
        where: { id: fakeMeeting.id },
        include: { transcriptions: true },
      });

      expect(meeting.transcriptions).toHaveLength(1);
      expect(meeting.transcriptions[0].provider).toBe(
        TranscriptionProvider.ASSEMBLYAI,
      );
    });

    test("Should call Deepgram and apply the confidence penalty if AssemblyAI fails outright", async () => {
      mockTranscribeAudioWithAssemblyAI.mockImplementationOnce(async () => {
        throw new Error("Assembly transcription failed");
      });

      const response = await testServer.inject({
        method: "POST",
        url: "/transcribe-audio",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: fakeMeeting.id,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(mockTranscribeAudioWithDeepgram).toHaveBeenCalled();

      const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
        where: { id: fakeMeeting.id },
        include: { transcriptions: true },
      });

      expect(meeting.transcriptions).toHaveLength(1);
      expect(meeting.transcriptions[0]).toEqual(
        expect.objectContaining({
          provider: TranscriptionProvider.DEEPGRAM,
          // Raw Deepgram confidence (0.5) minus the calibration penalty (0.04)
          confidence: 0.46,
        }),
      );
    });

    describe("in US_CO", () => {
      const transcribeCOMeeting = () =>
        testServer.inject({
          method: "POST",
          url: "/transcribe-audio",
          headers: { authorization: `Bearer token` },
          body: {
            stateCode: "US_CO",
            meetingId: fakeMeeting.id,
          },
        });

      test("Should retry AssemblyAI instead of calling Deepgram if AssemblyAI fails", async () => {
        mockTranscribeAudioWithAssemblyAI.mockImplementationOnce(async () => {
          throw new Error("Assembly transcription failed");
        });

        const response = await transcribeCOMeeting();

        expect(response.statusCode).toBe(200);
        expect(mockTranscribeAudioWithAssemblyAI).toHaveBeenCalledTimes(2);
        expect(mockTranscribeAudioWithDeepgram).not.toHaveBeenCalled();

        const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
          where: { id: fakeMeeting.id },
          include: { transcriptions: true },
        });

        expect(meeting.transcriptions).toHaveLength(1);
        expect(meeting.transcriptions[0]).toEqual(
          expect.objectContaining({
            provider: TranscriptionProvider.ASSEMBLYAI,
            confidence: FAKE_ASSEMBLYAI_TRANSCRIPT_OBJECT.confidence,
          }),
        );
      });

      test("Should keep the more confident AssemblyAI attempt if the first is low confidence", async () => {
        mockTranscribeAudioWithAssemblyAI
          .mockImplementationOnce(
            vi.fn().mockResolvedValue({
              ...FAKE_ASSEMBLYAI_TRANSCRIPT_OBJECT,
              confidence: 0.5,
            }),
          )
          .mockImplementationOnce(
            vi.fn().mockResolvedValue({
              ...FAKE_ASSEMBLYAI_TRANSCRIPT_OBJECT,
              confidence: 0.7,
            }),
          );

        const response = await transcribeCOMeeting();

        expect(response.statusCode).toBe(200);
        expect(mockTranscribeAudioWithAssemblyAI).toHaveBeenCalledTimes(2);
        expect(mockTranscribeAudioWithDeepgram).not.toHaveBeenCalled();

        const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
          where: { id: fakeMeeting.id },
          include: { transcriptions: true },
        });

        expect(meeting.transcriptions).toHaveLength(1);
        expect(meeting.transcriptions[0]).toEqual(
          expect.objectContaining({
            provider: TranscriptionProvider.ASSEMBLYAI,
            confidence: 0.7,
          }),
        );
      });

      test("Should keep the first AssemblyAI attempt if the retry is less confident", async () => {
        mockTranscribeAudioWithAssemblyAI
          .mockImplementationOnce(
            vi.fn().mockResolvedValue({
              ...FAKE_ASSEMBLYAI_TRANSCRIPT_OBJECT,
              confidence: 0.6,
            }),
          )
          .mockImplementationOnce(async () => {
            throw new Error("Assembly retry failed");
          });

        const response = await transcribeCOMeeting();

        expect(response.statusCode).toBe(200);

        const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
          where: { id: fakeMeeting.id },
          include: { transcriptions: true },
        });

        expect(meeting.transcriptions).toHaveLength(1);
        expect(meeting.transcriptions[0].confidence).toBe(0.6);
      });

      test("Should return 500 if both AssemblyAI attempts fail", async () => {
        mockTranscribeAudioWithAssemblyAI
          .mockImplementationOnce(async () => {
            throw new Error("Assembly transcription failed");
          })
          .mockImplementationOnce(async () => {
            throw new Error("Assembly retry failed");
          });

        const response = await transcribeCOMeeting();

        expect(response.statusCode).toBe(500);
        expect(mockTranscribeAudioWithDeepgram).not.toHaveBeenCalled();
        expect(JSON.parse(response.body)).toEqual(
          expect.objectContaining({
            message: `Both the AssemblyAI and fallback transcriptions failed with these errors:
            AssemblyAI: Error: Assembly transcription failed
            Fallback (AssemblyAI): Error: Assembly retry failed`,
          }),
        );
      });
    });

    test("Should return 200 if at least one transcription passes and capture any errors", async () => {
      // Below MIN_CONFIDENCE_THRESHOLD so Deepgram is attempted as a backup.
      const lowConfidenceAssemblyAIResult = {
        ...FAKE_ASSEMBLYAI_TRANSCRIPT_OBJECT,
        confidence: 0.5,
      };
      mockTranscribeAudioWithAssemblyAI.mockImplementationOnce(
        vi.fn().mockResolvedValue(lowConfidenceAssemblyAIResult),
      );
      mockTranscribeAudioWithDeepgram.mockImplementationOnce(async () => {
        throw new Error("Deepgram transcription failed");
      });

      const response = await testServer.inject({
        method: "POST",
        url: "/transcribe-audio",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: fakeMeeting.id,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(response.body).toEqual("Transcription completed successfully");

      const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
        where: { id: fakeMeeting.id },
        include: {
          transcriptions: {
            include: { utterances: true },
          },
        },
      });

      expect(meeting).toEqual(
        expect.objectContaining({
          transcriptions: [
            expect.objectContaining({
              provider: TranscriptionProvider.ASSEMBLYAI,
              transcriptObject: lowConfidenceAssemblyAIResult,
              confidence: 0.5,
              utterances: expect.arrayContaining([
                expect.objectContaining({
                  text: "This is the second mock transcription sentence.",
                  speaker: "B",
                  startTimeMs: 1800,
                  endTimeMs: 3800,
                  confidence: 0.98,
                }),
                expect.objectContaining({
                  text: "This is the first mock transcription sentence.",
                  speaker: "A",
                  startTimeMs: 0,
                  endTimeMs: 1800,
                  confidence: 0.96,
                }),
              ]),
            }),
          ],
          postMeetingProcessingStatus:
            PostMeetingProcessingStatus.NOTETAKING_QUEUED,
        }),
      );

      const sentryReports = await testAndGetSentryReports();
      expect(sentryReports[0].error?.message).toContain(
        "Deepgram transcription failed",
      );
    });

    test("Should return 200 and store both transcripts if both transcriptions work", async () => {
      // Below MIN_CONFIDENCE_THRESHOLD so Deepgram is attempted as a backup.
      const lowConfidenceAssemblyAIResult = {
        ...FAKE_ASSEMBLYAI_TRANSCRIPT_OBJECT,
        confidence: 0.5,
      };
      mockTranscribeAudioWithAssemblyAI.mockImplementationOnce(
        vi.fn().mockResolvedValue(lowConfidenceAssemblyAIResult),
      );

      const response = await testServer.inject({
        method: "POST",
        url: "/transcribe-audio",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: fakeMeeting.id,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(response.body).toEqual("Transcription completed successfully");

      const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
        where: { id: fakeMeeting.id },
        include: {
          transcriptions: {
            orderBy: { provider: "asc" },
            include: { utterances: true },
          },
        },
      });

      expect(meeting).toEqual(
        expect.objectContaining({
          transcriptions: [
            expect.objectContaining({
              provider: TranscriptionProvider.ASSEMBLYAI,
              transcriptObject: lowConfidenceAssemblyAIResult,
              confidence: 0.5,
              summary: null,
              utterances: expect.arrayContaining([
                expect.objectContaining({
                  text: "This is the second mock transcription sentence.",
                  speaker: "B",
                  startTimeMs: 1800,
                  endTimeMs: 3800,
                  confidence: 0.98,
                }),
                expect.objectContaining({
                  text: "This is the first mock transcription sentence.",
                  speaker: "A",
                  startTimeMs: 0,
                  endTimeMs: 1800,
                  confidence: 0.96,
                }),
              ]),
            }),
            expect.objectContaining({
              provider: TranscriptionProvider.DEEPGRAM,
              transcriptObject: FAKE_DEEPGRAM_TRANSCRIPT_OBJECT,
              // Raw Deepgram confidence (0.5) minus the calibration penalty (0.04)
              confidence: 0.46,
              summary: "This is a mock summary of the transcription.",
              utterances: expect.arrayContaining([
                expect.objectContaining({
                  text: "This is the second mock transcription sentence.",
                  speaker: "0",
                  startTimeMs: 1800,
                  endTimeMs: 3800,
                  confidence: 0.98,
                }),
                expect.objectContaining({
                  text: "This is the first mock transcription sentence.",
                  speaker: "1",
                  startTimeMs: 0,
                  endTimeMs: 1800,
                  confidence: 0.96,
                }),
              ]),
            }),
          ],
          postMeetingProcessingStatus:
            PostMeetingProcessingStatus.NOTETAKING_QUEUED,
        }),
      );
    });

    test("Should split a Deepgram utterance when its words span multiple speakers", async () => {
      // Real-world example from Deepgram where a single utterance mixes two
      // speakers mid-sentence (see issue #13153). The utterance-level speaker
      // is 0 but the words split 3/2 between speakers 0 and 1.
      const splitSpeakerDeepgramResult = {
        results: {
          channels: [{ alternatives: [{ confidence: 0.99 }] }],
          summary: { result: "A brief exchange." },
          utterances: [
            {
              confidence: 0.99,
              end: 4.24,
              speaker: 0,
              start: 2.24,
              transcript: "How are things? I'm sick.",
              words: [
                {
                  word: "how",
                  start: 2.24,
                  end: 2.48,
                  confidence: 0.99,
                  speaker: 0,
                  punctuated_word: "How",
                },
                {
                  word: "are",
                  start: 2.48,
                  end: 2.72,
                  confidence: 0.99,
                  speaker: 0,
                  punctuated_word: "are",
                },
                {
                  word: "things",
                  start: 2.72,
                  end: 3.28,
                  confidence: 0.99,
                  speaker: 0,
                  punctuated_word: "things?",
                },
                {
                  word: "i'm",
                  start: 3.28,
                  end: 3.52,
                  confidence: 0.95,
                  speaker: 1,
                  punctuated_word: "I'm",
                },
                {
                  word: "sick",
                  start: 3.52,
                  end: 4.24,
                  confidence: 0.99,
                  speaker: 1,
                  punctuated_word: "sick.",
                },
              ],
            },
          ],
        },
      };
      // Below MIN_CONFIDENCE_THRESHOLD so Deepgram is attempted as a backup.
      mockTranscribeAudioWithAssemblyAI.mockImplementationOnce(
        vi.fn().mockResolvedValue({
          ...FAKE_ASSEMBLYAI_TRANSCRIPT_OBJECT,
          confidence: 0.5,
        }),
      );
      mockTranscribeAudioWithDeepgram.mockImplementationOnce(
        vi.fn().mockResolvedValue(splitSpeakerDeepgramResult),
      );

      const response = await testServer.inject({
        method: "POST",
        url: "/transcribe-audio",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: fakeMeeting.id,
        },
      });

      expect(response.statusCode).toBe(200);

      const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
        where: { id: fakeMeeting.id },
        include: {
          transcriptions: {
            include: { utterances: { orderBy: { startTimeMs: "asc" } } },
          },
        },
      });

      const deepgram = meeting.transcriptions.find(
        (t) => t.provider === TranscriptionProvider.DEEPGRAM,
      );
      expect(deepgram?.utterances).toEqual([
        expect.objectContaining({
          text: "How are things?",
          speaker: "0",
          startTimeMs: 2240,
          endTimeMs: 3280,
        }),
        expect.objectContaining({
          text: "I'm sick.",
          speaker: "1",
          startTimeMs: 3280,
          endTimeMs: 4240,
        }),
      ]);
    });

    test("Should succeed if called a second time for the same meeting (retry/duplicate delivery)", async () => {
      const body = {
        stateCode: "US_NE",
        meetingId: fakeMeeting.id,
      };

      const firstResponse = await testServer.inject({
        method: "POST",
        url: "/transcribe-audio",
        headers: { authorization: `Bearer token` },
        body,
      });
      expect(firstResponse.statusCode).toBe(200);

      // Simulate a retry where the providers return different results
      const updatedAssemblyAIResult = {
        confidence: 0.88,
        utterances: [
          {
            confidence: 0.9,
            end: 5000,
            speaker: "A",
            start: 0,
            text: "This is the updated transcription sentence.",
          },
        ] satisfies Omit<TranscriptUtterance, "words">[],
      };
      const updatedDeepgramResult = {
        results: {
          channels: [{ alternatives: [{ confidence: 0.75 }] }],
          summary: { result: "Updated Deepgram summary from retry." },
          utterances: [
            {
              confidence: 0.91,
              end: 5,
              speaker: 0,
              start: 0,
              transcript:
                "This is the updated Deepgram transcription sentence.",
            },
          ],
        },
      };
      mockTranscribeAudioWithAssemblyAI.mockImplementationOnce(
        vi.fn().mockResolvedValue(updatedAssemblyAIResult),
      );
      mockTranscribeAudioWithDeepgram.mockImplementationOnce(
        vi.fn().mockResolvedValue(updatedDeepgramResult),
      );

      const secondResponse = await testServer.inject({
        method: "POST",
        url: "/transcribe-audio",
        headers: { authorization: `Bearer token` },
        body,
      });
      expect(secondResponse.statusCode).toBe(200);

      // Should have exactly one transcription per provider, updated with the new values
      const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
        where: { id: fakeMeeting.id },
        include: { transcriptions: { include: { utterances: true } } },
      });
      expect(meeting.transcriptions).toHaveLength(2);

      const assemblyAI = meeting.transcriptions.find(
        (t) => t.provider === TranscriptionProvider.ASSEMBLYAI,
      );
      expect(assemblyAI).toEqual(
        expect.objectContaining({
          confidence: 0.88,
          summary: null,
          transcriptObject: updatedAssemblyAIResult,
          utterances: [
            expect.objectContaining({
              text: "This is the updated transcription sentence.",
              speaker: "A",
              startTimeMs: 0,
              endTimeMs: 5000,
              confidence: 0.9,
            }),
          ],
        }),
      );

      const deepgram = meeting.transcriptions.find(
        (t) => t.provider === TranscriptionProvider.DEEPGRAM,
      );
      expect(deepgram).toEqual(
        expect.objectContaining({
          // Raw Deepgram confidence (0.75) minus the calibration penalty (0.04)
          confidence: 0.71,
          summary: "Updated Deepgram summary from retry.",
          transcriptObject: updatedDeepgramResult,
          utterances: [
            expect.objectContaining({
              text: "This is the updated Deepgram transcription sentence.",
              speaker: "0",
              startTimeMs: 0,
              endTimeMs: 5000,
              confidence: 0.91,
            }),
          ],
        }),
      );
    });
  });

  describe("/upload-audio and /stream-audio (local mode)", () => {
    const originalLocalMode = env.IS_LOCAL_MODE;
    const originalLocalStorageDir = env.LOCAL_STORAGE_DIR;
    const testStorageDir = "/tmp/test-local-upload-storage";

    beforeEach(() => {
      // Enable local mode for these tests
      env.IS_LOCAL_MODE = true;
      env.LOCAL_STORAGE_DIR = testStorageDir;

      // Create test storage directory
      if (!require("fs").existsSync(testStorageDir)) {
        require("fs").mkdirSync(testStorageDir, { recursive: true });
      }
    });

    afterEach(() => {
      // Restore original env vars
      env.IS_LOCAL_MODE = originalLocalMode;
      env.LOCAL_STORAGE_DIR = originalLocalStorageDir;

      // Clean up test storage directory
      if (require("fs").existsSync(testStorageDir)) {
        require("fs").rmSync(testStorageDir, { recursive: true, force: true });
      }
    });

    test("Should return 400 if local mode is not enabled", async () => {
      env.IS_LOCAL_MODE = false;

      const response = await testServer.inject({
        method: "PUT",
        url: "/upload-audio/US_DEMO/test-meeting/test-file.m4a",
        payload: Buffer.from("test audio data"),
        headers: {
          "content-type": "audio/m4a",
        },
      });

      expect(response.statusCode).toBe(400);
      expect(response.body).toContain(
        "Uploading to server is only valid when running in local mode",
      );
    });

    // Each traversal below targets a path inside testStorageDir, so a
    // regression would write or read a real file that afterEach removes.
    test("Should reject a filename containing a path traversal sequence", async () => {
      const response = await testServer.inject({
        method: "PUT",
        url: "/upload-audio/US_DEMO/test-meeting/..%2F..%2Ftraversal-poc.m4a",
        payload: Buffer.from("malicious content"),
        headers: {
          "content-type": "audio/m4a",
        },
      });

      expect(response.statusCode).toBe(400);

      const fs = require("fs");
      const path = require("path");
      expect(
        fs.existsSync(path.join(testStorageDir, "traversal-poc.m4a")),
      ).toBe(false);
    });

    test("Should reject a meetingId containing a parent-directory reference", async () => {
      const response = await testServer.inject({
        method: "PUT",
        url: "/upload-audio/US_DEMO/..%2Fother-dir/traversal-poc.m4a",
        payload: Buffer.from("malicious content"),
        headers: {
          "content-type": "audio/m4a",
        },
      });

      expect(response.statusCode).toBe(400);

      const fs = require("fs");
      const path = require("path");
      expect(
        fs.existsSync(
          path.join(testStorageDir, "other-dir", "traversal-poc.m4a"),
        ),
      ).toBe(false);
    });

    test("Should reject a stream-audio filename containing a path traversal sequence", async () => {
      const fs = require("fs");
      const path = require("path");
      fs.writeFileSync(path.join(testStorageDir, "secret.m4a"), "secret");

      const response = await testServer.inject({
        method: "GET",
        url: "/stream-audio/US_DEMO/test-meeting/..%2F..%2Fsecret.m4a",
      });

      expect(response.statusCode).toBe(400);
      expect(response.body).not.toContain("secret");
    });

    test("Should successfully upload audio file", async () => {
      const meetingDir = "US_DEMO/test-meeting-123";
      const filename = "1234567890.m4a";
      const audioData = Buffer.from("test audio data");

      const response = await testServer.inject({
        method: "PUT",
        url: `/upload-audio/${meetingDir}/${filename}`,
        payload: audioData,
        headers: {
          "content-type": "audio/m4a",
        },
      });

      console.log(response);
      expect(response.statusCode).toBe(200);
      expect(response.body).toContain("File uploaded successfully");

      // Verify file was saved
      const fs = require("fs");
      const path = require("path");
      const savedFilePath = path.join(testStorageDir, meetingDir, filename);
      expect(fs.existsSync(savedFilePath)).toBe(true);

      const savedData = fs.readFileSync(savedFilePath);
      expect(savedData.toString()).toBe("test audio data");
    });

    test("Should create meeting directory if it doesn't exist", async () => {
      const meetingDirectory = "US_DEMO/new-meeting-456";
      const filename = "1234567890.m4a";
      const audioData = Buffer.from("test audio data");

      const response = await testServer.inject({
        method: "PUT",
        url: `/upload-audio/${meetingDirectory}/${filename}`,
        payload: audioData,
        headers: {
          "content-type": "audio/m4a",
        },
      });

      expect(response.statusCode).toBe(200);

      // Verify directory was created
      const fs = require("fs");
      const path = require("path");
      const localMeetingDir = path.join(testStorageDir, meetingDirectory);
      expect(fs.existsSync(localMeetingDir)).toBe(true);
    });

    test("Should handle multiple file uploads to same meeting", async () => {
      const meetingDir = "US_DEMO/multi-file-meeting";
      const files = [
        { name: "1000.m4a", data: "audio segment 1" },
        { name: "2000.m4a", data: "audio segment 2" },
        { name: "3000.m4a", data: "audio segment 3" },
      ];

      for (const file of files) {
        // eslint-disable-next-line no-await-in-loop
        const response = await testServer.inject({
          method: "PUT",
          url: `/upload-audio/${meetingDir}/${file.name}`,
          payload: Buffer.from(file.data),
          headers: {
            "content-type": "audio/m4a",
          },
        });

        expect(response.statusCode).toBe(200);
      }

      // Verify all files were saved
      const fs = require("fs");
      const path = require("path");
      const localMeetingDir = path.join(testStorageDir, meetingDir);
      const savedFiles = fs.readdirSync(localMeetingDir);

      expect(savedFiles).toHaveLength(3);
      expect(savedFiles).toContain("1000.m4a");
      expect(savedFiles).toContain("2000.m4a");
      expect(savedFiles).toContain("3000.m4a");
    });

    test("Should accept different audio content types", async () => {
      const meetingDir = "US_DEMO/content-type-test";
      const contentTypes = ["audio/m4a", "audio/x-m4a", "audio/mp4"];

      for (const contentType of contentTypes) {
        // eslint-disable-next-line no-await-in-loop
        const response = await testServer.inject({
          method: "PUT",
          url: `/upload-audio/${meetingDir}/test-${contentType.replace("/", "-")}.m4a`,
          payload: Buffer.from("test data"),
          headers: {
            "content-type": contentType,
          },
        });

        expect(response.statusCode).toBe(200);
      }
    });
  });

  describe("/reprocess-meeting", () => {
    test("Should return authorization error if auth is not valid", async () => {
      const response = await testServer.inject({
        method: "POST",
        url: "/reprocess-meeting",
        body: {
          stateCode: "US_NE",
          meetingId: fakeMeeting.id,
        },
      });

      expect(response.statusCode).toBe(401);
      expect(JSON.parse(response.body)).toEqual(
        expect.objectContaining({
          error: "Unauthorized",
          message: "No bearer token was provided",
        }),
      );
    });

    test("Should return 500 if meeting does not exist", async () => {
      const response = await testServer.inject({
        method: "POST",
        url: "/reprocess-meeting",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: "Not a meeting",
        },
      });

      expect(response.statusCode).toBe(500);
      expect(JSON.parse(response.body)).toEqual(
        expect.objectContaining({
          error: "Internal Server Error",
          message: expect.stringContaining(
            "Invalid `prisma.meeting.findUniqueOrThrow()` invocation",
          ),
        }),
      );
    });

    test("Should not queue anything if the transcript has been redacted", async () => {
      await testPrismaClient.meeting.update({
        where: { id: fakeMeeting.id },
        data: { transcriptDeletedAt: new Date() },
      });

      const response = await testServer.inject({
        method: "POST",
        url: "/reprocess-meeting",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: fakeMeeting.id,
          step: "notetaking",
        },
      });

      expect(response.statusCode).toBe(200);
      expect(response.body).toContain("transcript has been redacted");
      expect(mockCloudTasksClient.createTask).not.toHaveBeenCalled();
    });

    describe("when the case note was sent to the OMS", () => {
      async function createWriteback(status: CaseNoteWritebackStatus) {
        await testPrismaClient.caseNoteWriteback.create({
          data: {
            meetingId: fakeMeeting.id,
            status,
            submittedFields: {},
            requestedByEmail: fakeMeeting.staffEmail,
            requestedAt: new Date("2026-11-01"),
          },
        });
      }

      test.each(
        [
          CaseNoteWritebackStatus.IN_PROGRESS,
          CaseNoteWritebackStatus.SUCCESS,
        ].flatMap((status) =>
          (["transcription", "notetaking"] as const).map((step) => ({
            status,
            step,
          })),
        ),
      )(
        "Should refuse $step while the write is $status",
        async ({ status, step }) => {
          await createWriteback(status);
          const before = await testPrismaClient.meeting.findUniqueOrThrow({
            where: { id: fakeMeeting.id },
          });

          const response = await testServer.inject({
            method: "POST",
            url: "/reprocess-meeting",
            headers: { authorization: `Bearer token` },
            body: {
              stateCode: "US_NE",
              meetingId: fakeMeeting.id,
              step,
              gcsPath: "path/to/uploaded-audio.m4a",
            },
          });

          expect(response.statusCode).toBe(409);
          expect(response.body).toContain("Can't reprocess");
          expect(mockCloudTasksClient.createTask).not.toHaveBeenCalled();
          expect(
            await testPrismaClient.meeting.findUniqueOrThrow({
              where: { id: fakeMeeting.id },
            }),
          ).toEqual(before);
        },
      );

      test("Should reprocess after the write failed", async () => {
        await createWriteback(CaseNoteWritebackStatus.FAILURE);

        const response = await testServer.inject({
          method: "POST",
          url: "/reprocess-meeting",
          headers: { authorization: `Bearer token` },
          body: {
            stateCode: "US_NE",
            meetingId: fakeMeeting.id,
            step: "notetaking",
          },
        });

        expect(response.statusCode).toBe(200);
        expect(mockCloudTasksClient.createTask).toHaveBeenCalledTimes(1);
      });
    });

    describe("without step", () => {
      test.each([
        PostMeetingProcessingStatus.NOT_STARTED,
        PostMeetingProcessingStatus.STITCHING_QUEUED,
        PostMeetingProcessingStatus.STITCHING_IN_PROGRESS,
        PostMeetingProcessingStatus.STITCHING_ERROR,
        PostMeetingProcessingStatus.TRANSCRIPTION_ERROR,
      ])(
        "Should queue transcription if processing has not started/has a %s status",
        async (startStatus) => {
          await testPrismaClient.meeting.update({
            where: { id: fakeMeeting.id },
            data: {
              postMeetingProcessingStatus: startStatus,
            },
          });

          const response = await testServer.inject({
            method: "POST",
            url: "/reprocess-meeting",
            headers: { authorization: `Bearer token` },
            body: {
              stateCode: "US_NE",
              meetingId: fakeMeeting.id,
            },
          });

          expect(response.statusCode).toBe(200);
          expect(response.body).toEqual(
            "Transcription task queued successfully.",
          );

          const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
            where: { id: fakeMeeting.id },
          });

          expect(meeting.postMeetingProcessingStatus).toBe(
            PostMeetingProcessingStatus.TRANSCRIPTION_QUEUED,
          );

          expect(mockCloudTasksClient.createTask).toHaveBeenCalledWith({
            parent:
              "projects/test-project/locations/us-central1/queues/transcription-task-queue",
            task: {
              httpRequest: {
                headers: {
                  "Content-Type": "application/json",
                  "sentry-trace": expect.any(String),
                  baggage: expect.any(String),
                },
                body: expect.any(Buffer),
                httpMethod: "POST",
                url: env.TRANSCRIPTION_TASK_REQUEST_URL,
                oidcToken: {
                  serviceAccountEmail: env.CLOUD_TASKS_SERVICE_ACCOUNT_EMAIL,
                },
              },
            },
          });
        },
      );

      test.each([
        PostMeetingProcessingStatus.TRANSCRIPTION_IN_PROGRESS,
        PostMeetingProcessingStatus.TRANSCRIPTION_QUEUED,
        PostMeetingProcessingStatus.COMPLETED,
      ])(
        "Should do nothing if processing is queued/in-progress/completed",
        async (startStatus) => {
          await testPrismaClient.meeting.update({
            where: { id: fakeMeeting.id },
            data: {
              postMeetingProcessingStatus: startStatus,
            },
          });

          const response = await testServer.inject({
            method: "POST",
            url: "/reprocess-meeting",
            headers: { authorization: `Bearer token` },
            body: {
              stateCode: "US_NE",
              meetingId: fakeMeeting.id,
            },
          });

          expect(response.statusCode).toBe(200);
          expect(response.body).toEqual(
            "Nothing to queue - meeting is being actively processed or is completed.",
          );

          const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
            where: { id: fakeMeeting.id },
          });

          expect(meeting.postMeetingProcessingStatus).toBe(startStatus);

          expect(mockCloudTasksClient.createTask).not.toHaveBeenCalled();
        },
      );
    });

    test("Should queue notetaking task when step is 'notetaking'", async () => {
      const meetingForReprocess = await testPrismaClient.meeting.create({
        data: {
          ...fakeMeeting,
          id: "reprocess-notetaking-meeting",
          postMeetingProcessingStatus:
            PostMeetingProcessingStatus.NOTETAKING_ERROR,
        },
      });

      const response = await testServer.inject({
        method: "POST",
        url: "/reprocess-meeting",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: meetingForReprocess.id,
          step: "notetaking",
        },
      });

      expect(response.statusCode).toBe(200);
      expect(response.body).toContain(
        "Notetaking processing task queued successfully",
      );

      const updatedMeeting = await testPrismaClient.meeting.findUniqueOrThrow({
        where: { id: meetingForReprocess.id },
      });

      expect(updatedMeeting.postMeetingProcessingStatus).toBe(
        PostMeetingProcessingStatus.NOTETAKING_QUEUED,
      );
    });

    test("Should handle notetaking queueing failure", async () => {
      mockCloudTasksClient.createTask.mockRejectedValueOnce(
        new Error("Queue error"),
      );

      const meetingForReprocess = await testPrismaClient.meeting.create({
        data: {
          ...fakeMeeting,
          id: "reprocess-notetaking-error-meeting",
          postMeetingProcessingStatus:
            PostMeetingProcessingStatus.NOTETAKING_ERROR,
        },
      });

      const response = await testServer.inject({
        method: "POST",
        url: "/reprocess-meeting",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: meetingForReprocess.id,
          step: "notetaking",
        },
      });

      expect(response.statusCode).toBe(200);
      expect(response.body).toContain(
        "Notetaking processing task queueing failed",
      );
    });

    describe("with step", () => {
      test("Should throw error if invalid step is provided", async () => {
        const response = await testServer.inject({
          method: "POST",
          url: "/reprocess-meeting",
          headers: { authorization: `Bearer token` },
          body: {
            stateCode: "US_NE",
            meetingId: fakeMeeting.id,
            step: "invalid-step",
          },
        });

        expect(response.statusCode).toBe(400);
        expect(JSON.parse(response.body)).toEqual(
          expect.objectContaining({
            code: "FST_ERR_VALIDATION",
          }),
        );
      });
    });

    test("Should update finalRecordingGCSPath when gcsPath is provided", async () => {
      await testPrismaClient.meeting.update({
        where: { id: fakeMeeting.id },
        data: {
          finalRecordingGCSPath: null,
          postMeetingProcessingStatus: PostMeetingProcessingStatus.NOT_STARTED,
        },
      });

      const response = await testServer.inject({
        method: "POST",
        url: "/reprocess-meeting",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: fakeMeeting.id,
          step: "transcription",
          gcsPath: "path/to/uploaded-audio.m4a",
        },
      });

      expect(response.statusCode).toBe(200);
      expect(response.body).toEqual("Transcription task queued successfully.");

      const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
        where: { id: fakeMeeting.id },
      });

      expect(meeting.finalRecordingGCSPath).toBe("path/to/uploaded-audio.m4a");
    });

    test("Should not update finalRecordingGCSPath when gcsPath is not provided", async () => {
      await testPrismaClient.meeting.update({
        where: { id: fakeMeeting.id },
        data: {
          finalRecordingGCSPath: "existing/path.m4a",
          postMeetingProcessingStatus:
            PostMeetingProcessingStatus.TRANSCRIPTION_ERROR,
        },
      });

      const response = await testServer.inject({
        method: "POST",
        url: "/reprocess-meeting",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: fakeMeeting.id,
        },
      });

      expect(response.statusCode).toBe(200);

      const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
        where: { id: fakeMeeting.id },
      });

      expect(meeting.finalRecordingGCSPath).toBe("existing/path.m4a");
    });

    test("Should start step even if it doesn't match the implied next step", async () => {
      await testPrismaClient.meeting.update({
        where: { id: fakeMeeting.id },
        data: {
          postMeetingProcessingStatus: PostMeetingProcessingStatus.NOT_STARTED,
        },
      });

      const response = await testServer.inject({
        method: "POST",
        url: "/reprocess-meeting",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: fakeMeeting.id,
          step: "transcription",
        },
      });

      expect(response.statusCode).toBe(200);
      expect(response.body).toEqual("Transcription task queued successfully.");

      const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
        where: { id: fakeMeeting.id },
      });

      expect(meeting.postMeetingProcessingStatus).toBe(
        PostMeetingProcessingStatus.TRANSCRIPTION_QUEUED,
      );

      expect(mockCloudTasksClient.createTask).toHaveBeenCalledWith({
        parent:
          "projects/test-project/locations/us-central1/queues/transcription-task-queue",
        task: {
          httpRequest: {
            headers: {
              "Content-Type": "application/json",
              "sentry-trace": expect.any(String),
              baggage: expect.any(String),
            },
            body: expect.any(Buffer),
            httpMethod: "POST",
            url: env.TRANSCRIPTION_TASK_REQUEST_URL,
            oidcToken: {
              serviceAccountEmail: env.CLOUD_TASKS_SERVICE_ACCOUNT_EMAIL,
            },
          },
        },
      });
    });
  });

  describe("/process-notetaking", () => {
    let mockHandleLLMProcessing: MockInstance;

    beforeEach(async () => {
      if (!mockHandleLLMProcessing) {
        mockHandleLLMProcessing = vi.spyOn(
          await import("~@meetings/server/server/utils"),
          "handleNotetakingProcessing",
        );
      }

      mockHandleLLMProcessing.mockResolvedValue({
        output: {
          caseNote: "Test case note",
          actionItems: [],
          pipelineRunId: "test-pipeline-run-id",
        },
        agencyConfig: {} as never,
        transcriptInput: {} as never,
      });
    });

    describe("auth", () => {
      test("Should return authorization error if token is not provided", async () => {
        const response = await testServer.inject({
          method: "POST",
          url: "/process-notetaking",
          body: {
            stateCode: "US_NE",
            meetingId: fakeMeeting.id,
          },
        });

        expect(response.statusCode).toBe(401);
        expect(JSON.parse(response.body)).toEqual(
          expect.objectContaining({
            error: "Unauthorized",
            message: "No bearer token was provided",
          }),
        );
      });

      test("Should return authorization error if token is valid but from a different service account", async () => {
        setGetPayloadImp(
          vi.fn().mockReturnValue({
            email_verified: true,
            email: "someone-else@some-other-project.iam.gserviceaccount.com",
          }),
        );

        const response = await testServer.inject({
          method: "POST",
          url: "/process-notetaking",
          headers: { authorization: `Bearer token` },
          body: {
            stateCode: "US_NE",
            meetingId: fakeMeeting.id,
          },
        });

        expect(response.statusCode).toBe(401);
        expect(JSON.parse(response.body)).toEqual(
          expect.objectContaining({
            error: "Unauthorized",
            message: "Caller is not the Cloud Tasks service account",
          }),
        );
      });
    });

    test("Should return 500 if meeting does not exist", async () => {
      const response = await testServer.inject({
        method: "POST",
        url: "/process-notetaking",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: "not-a-meeting",
        },
      });

      expect(response.statusCode).toBe(500);
      expect(JSON.parse(response.body)).toEqual(
        expect.objectContaining({
          error: "Internal Server Error",
        }),
      );
    });

    test("Should successfully process LLM and store results", async () => {
      // First create a meeting with transcriptions
      const meetingWithTranscript = await testPrismaClient.meeting.create({
        data: {
          ...fakeMeeting,
          id: "llm-test-meeting",
          postMeetingProcessingStatus:
            PostMeetingProcessingStatus.NOTETAKING_QUEUED,
          transcriptions: {
            create: {
              provider: TranscriptionProvider.ASSEMBLYAI,
              transcriptObject: {} as PrismaJson.TranscriptType,
              confidence: 0.95,
              utterances: {
                create: [
                  {
                    speaker: "A",
                    text: "Hello, how are you?",
                    startTimeMs: 0,
                    endTimeMs: 1000,
                    confidence: 0.95,
                  },
                ],
              },
            },
          },
        },
      });

      const response = await testServer.inject({
        method: "POST",
        url: "/process-notetaking",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: meetingWithTranscript.id,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(response.body).toContain(
        "Notetaking process completed successfully",
      );

      const updatedMeeting = await testPrismaClient.meeting.findUniqueOrThrow({
        where: { id: meetingWithTranscript.id },
      });

      expect(updatedMeeting.postMeetingProcessingStatus).toBe(
        PostMeetingProcessingStatus.EVALUATION_IN_PROGRESS,
      );
    });

    describe("when the case note is sent to the OMS during processing", () => {
      const meetingId = "sent-during-processing-meeting";

      async function processWithWriteback(status: CaseNoteWritebackStatus) {
        await testPrismaClient.meeting.create({
          data: {
            ...fakeMeeting,
            id: meetingId,
            caseNote: "Note sent to the OMS",
            notetakingPipelineRunId: "approved-run-id",
            postMeetingProcessingStatus:
              PostMeetingProcessingStatus.NOTETAKING_QUEUED,
          },
        });
        mockHandleLLMProcessing.mockImplementationOnce(async () => {
          await testPrismaClient.caseNoteWriteback.create({
            data: {
              meetingId,
              status,
              submittedFields: {},
              requestedByEmail: fakeMeeting.staffEmail,
              requestedAt: new Date("2026-11-01"),
            },
          });
          return {
            output: {
              caseNote: "Regenerated note",
              actionItems: [{ assignee: "CLIENT", task: "New task" }],
              pipelineRunId: "regenerated-run-id",
            },
          };
        });

        const response = await testServer.inject({
          method: "POST",
          url: "/process-notetaking",
          headers: { authorization: `Bearer token` },
          body: { stateCode: "US_NE", meetingId },
        });
        const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
          where: { id: meetingId },
          include: { meetingActionItems: true },
        });
        return { response, meeting };
      }

      test.each([
        CaseNoteWritebackStatus.IN_PROGRESS,
        CaseNoteWritebackStatus.SUCCESS,
      ])("Should keep the sent note if the write is %s", async (status) => {
        const { response, meeting } = await processWithWriteback(status);

        expect(response.statusCode).toBe(200);
        expect(response.body).toContain("Notes discarded");
        expect(meeting).toMatchObject({
          caseNote: "Note sent to the OMS",
          notetakingPipelineRunId: "approved-run-id",
          postMeetingProcessingStatus: PostMeetingProcessingStatus.COMPLETED,
          meetingActionItems: [],
        });
        expect(mockCloudTasksClient.createTask).not.toHaveBeenCalled();
      });

      test("Should save the new note if the write failed", async () => {
        const { response, meeting } = await processWithWriteback(
          CaseNoteWritebackStatus.FAILURE,
        );

        expect(response.statusCode).toBe(200);
        expect(meeting).toMatchObject({
          caseNote: "Regenerated note",
          notetakingPipelineRunId: "regenerated-run-id",
          postMeetingProcessingStatus:
            PostMeetingProcessingStatus.EVALUATION_IN_PROGRESS,
        });
        expect(meeting.meetingActionItems).toHaveLength(1);
      });
    });

    test("Should set error status if LLM processing fails", async () => {
      mockHandleLLMProcessing.mockRejectedValueOnce(
        new Error("LLM processing failed"),
      );

      const meetingWithTranscript = await testPrismaClient.meeting.create({
        data: {
          ...fakeMeeting,
          id: "llm-error-meeting",
          transcriptions: {
            create: {
              provider: TranscriptionProvider.ASSEMBLYAI,
              transcriptObject: {} as PrismaJson.TranscriptType,
              confidence: 0.95,
              utterances: {
                create: [
                  {
                    speaker: "A",
                    text: "Test",
                    startTimeMs: 0,
                    endTimeMs: 1000,
                    confidence: 0.95,
                  },
                ],
              },
            },
          },
        },
      });

      const response = await testServer.inject({
        method: "POST",
        url: "/process-notetaking",
        headers: { authorization: `Bearer token` },
        body: {
          stateCode: "US_NE",
          meetingId: meetingWithTranscript.id,
        },
      });

      expect(response.statusCode).toBe(500);

      const updatedMeeting = await testPrismaClient.meeting.findUniqueOrThrow({
        where: { id: meetingWithTranscript.id },
      });

      expect(updatedMeeting.postMeetingProcessingStatus).toBe(
        PostMeetingProcessingStatus.NOTETAKING_ERROR,
      );
    });

    /** Create a meeting with a transcription ready for notetaking */
    async function createMeetingForNotetaking(id: string) {
      return testPrismaClient.meeting.create({
        data: {
          ...fakeMeeting,
          id,
          postMeetingProcessingStatus:
            PostMeetingProcessingStatus.NOTETAKING_QUEUED,
          transcriptions: {
            create: {
              provider: TranscriptionProvider.ASSEMBLYAI,
              transcriptObject: {} as PrismaJson.TranscriptType,
              confidence: 0.95,
              utterances: {
                create: [
                  {
                    speaker: "A",
                    text: "Hello",
                    startTimeMs: 0,
                    endTimeMs: 1000,
                    confidence: 0.95,
                  },
                ],
              },
            },
          },
        },
      });
    }

    test("Should queue LLMAJ evaluation task after successful notetaking", async () => {
      const meeting = await createMeetingForNotetaking("llmaj-queue");
      mockCloudTasksClient.createTask.mockClear();

      const response = await testServer.inject({
        method: "POST",
        url: "/process-notetaking",
        headers: { authorization: `Bearer token` },
        body: { stateCode: "US_NE", meetingId: meeting.id },
      });

      expect(response.statusCode).toBe(200);
      expect(mockCloudTasksClient.createTask).toHaveBeenCalledWith(
        expect.objectContaining({
          parent: expect.stringContaining("llmaj-task-queue"),
          task: expect.objectContaining({
            httpRequest: expect.objectContaining({
              url: env.LLMAJ_TASK_REQUEST_URL,
            }),
          }),
        }),
      );
    });

    test("Should mark the meeting COMPLETED if LLMAJ task queueing fails", async () => {
      const meeting = await createMeetingForNotetaking("llmaj-queue-fail");
      mockCloudTasksClient.createTask.mockRejectedValueOnce(
        new Error("Queue error"),
      );

      const response = await testServer.inject({
        method: "POST",
        url: "/process-notetaking",
        headers: { authorization: `Bearer token` },
        body: { stateCode: "US_NE", meetingId: meeting.id },
      });

      expect(response.statusCode).toBe(200);

      const updatedMeeting = await testPrismaClient.meeting.findUniqueOrThrow({
        where: { id: meeting.id },
      });
      expect(updatedMeeting.postMeetingProcessingStatus).toBe(
        PostMeetingProcessingStatus.COMPLETED,
      );
    });

    test("Should still return 200 if releasing the meeting fails after LLMAJ task queueing fails", async () => {
      const meeting = await createMeetingForNotetaking("llmaj-release-fail");
      mockCloudTasksClient.createTask.mockRejectedValueOnce(
        new Error("Queue error"),
      );
      const completeSpy = vi
        .spyOn(
          await import("~@meetings/server/server/utils"),
          "completeMeetingEvaluation",
        )
        .mockRejectedValueOnce(new Error("DB error"));

      const response = await testServer.inject({
        method: "POST",
        url: "/process-notetaking",
        headers: { authorization: `Bearer token` },
        body: { stateCode: "US_NE", meetingId: meeting.id },
      });

      expect(response.statusCode).toBe(200);
      completeSpy.mockRestore();
    });

    describe("completed Slack notification", () => {
      let slackSpy: MockInstance;

      beforeEach(() => {
        slackSpy = vi
          .spyOn(slackService, "postMeetingCompletedNotification")
          .mockResolvedValue(undefined);
      });

      afterEach(() => {
        slackSpy.mockRestore();
      });

      test("Should not post until the LLMAJ evaluation finishes", async () => {
        const meeting = await createMeetingForNotetaking("slack-awaits-llmaj");

        const response = await testServer.inject({
          method: "POST",
          url: "/process-notetaking",
          headers: { authorization: `Bearer token` },
          body: { stateCode: "US_NE", meetingId: meeting.id },
        });

        expect(response.statusCode).toBe(200);
        expect(slackSpy).not.toHaveBeenCalled();
      });

      test("Should post right away if LLMAJ task queueing fails", async () => {
        const meeting = await createMeetingForNotetaking("slack-queue-fail");
        mockCloudTasksClient.createTask.mockRejectedValueOnce(
          new Error("Queue error"),
        );

        const response = await testServer.inject({
          method: "POST",
          url: "/process-notetaking",
          headers: { authorization: `Bearer token` },
          body: { stateCode: "US_NE", meetingId: meeting.id },
        });

        expect(response.statusCode).toBe(200);
        expect(slackSpy).toHaveBeenCalledOnce();
      });
    });

    test("Should create MeetingActionItem rows from pipeline output", async () => {
      const meeting = await createMeetingForNotetaking("action-items-create");

      mockHandleLLMProcessing.mockResolvedValueOnce({
        output: {
          caseNote: "Test case note",
          actionItems: [
            {
              assignee: "Staff Member",
              task: "Follow up with client",
              evidenceQuotes: ["Client said they would call back"],
            },
            {
              assignee: "Client",
              task: "Submit employment forms",
              evidenceQuotes: [],
            },
          ],
          statusUpdates: [],
          pipelineRunId: "test-pipeline-run-id",
        },
        agencyConfig: {} as never,
        transcriptInput: {} as never,
      });

      const response = await testServer.inject({
        method: "POST",
        url: "/process-notetaking",
        headers: { authorization: `Bearer token` },
        body: { stateCode: "US_NE", meetingId: meeting.id },
      });

      expect(response.statusCode).toBe(200);

      const actionItems = await testPrismaClient.meetingActionItem.findMany({
        where: { meetingId: meeting.id },
        orderBy: { generatedTask: "asc" },
      });

      expect(actionItems).toHaveLength(2);
      expect(actionItems).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            meetingId: meeting.id,
            assignee: "Staff Member",
            generatedTask: "Follow up with client",
            evidenceQuotes: ["Client said they would call back"],
            completed: false,
            deleted: false,
            editedTask: null,
            deletedAt: null,
          }),
          expect.objectContaining({
            meetingId: meeting.id,
            assignee: "Client",
            generatedTask: "Submit employment forms",
            evidenceQuotes: [],
            completed: false,
            deleted: false,
            editedTask: null,
            deletedAt: null,
          }),
        ]),
      );
    });

    test("Should accumulate MeetingActionItem rows across reprocessing runs", async () => {
      const meeting = await createMeetingForNotetaking(
        "action-items-reprocess",
      );

      mockHandleLLMProcessing.mockResolvedValueOnce({
        output: {
          caseNote: "First run",
          actionItems: [
            {
              assignee: "Staff Member",
              task: "Original task",
              evidenceQuotes: [],
            },
          ],
          pipelineRunId: "test-pipeline-run-id-1",
        },
        agencyConfig: {} as never,
        transcriptInput: {} as never,
      });

      await testServer.inject({
        method: "POST",
        url: "/process-notetaking",
        headers: { authorization: `Bearer token` },
        body: { stateCode: "US_NE", meetingId: meeting.id },
      });

      mockHandleLLMProcessing.mockResolvedValueOnce({
        output: {
          caseNote: "Second run",
          actionItems: [
            {
              assignee: "Client",
              task: "Updated task",
              evidenceQuotes: ["New supporting quote"],
            },
          ],
          pipelineRunId: "test-pipeline-run-id-2",
        },
        agencyConfig: {} as never,
        transcriptInput: {} as never,
      });

      const response = await testServer.inject({
        method: "POST",
        url: "/process-notetaking",
        headers: { authorization: `Bearer token` },
        body: { stateCode: "US_NE", meetingId: meeting.id },
      });

      expect(response.statusCode).toBe(200);

      const actionItems = await testPrismaClient.meetingActionItem.findMany({
        where: { meetingId: meeting.id },
        orderBy: { pipelineRunId: "asc" },
      });

      expect(actionItems).toHaveLength(2);
      expect(actionItems[0]).toEqual(
        expect.objectContaining({
          assignee: "Staff Member",
          generatedTask: "Original task",
          pipelineRunId: "test-pipeline-run-id-1",
        }),
      );
      expect(actionItems[1]).toEqual(
        expect.objectContaining({
          assignee: "Client",
          generatedTask: "Updated task",
          pipelineRunId: "test-pipeline-run-id-2",
        }),
      );
    });
  });

  describe("/run-llmaj-evaluation", () => {
    const FAKE_DRAFTING_OUTPUT = {
      caseNote: "Test case note",
      staffFeedback: { whatYouDidWell: [], growthOpportunities: [] },
    };

    const FAKE_VERIFICATION_OUTPUT = {
      actionItems: [
        {
          assignee: "Client",
          task: "Bring proof of address",
          deadline: null,
          context: null,
          evidenceQuotes: [],
        },
      ],
      entities: [],
    };

    async function createMeetingWithSuccessfulPipelineRun(meetingId: string) {
      const meeting = await testPrismaClient.meeting.create({
        data: {
          ...fakeMeeting,
          id: meetingId,
          finalRecordingGCSPath: "bucket/audio.m4a",
          transcriptions: {
            create: {
              provider: TranscriptionProvider.ASSEMBLYAI,
              transcriptObject: {} as PrismaJson.TranscriptType,
              confidence: 0.95,
              utterances: {
                create: [
                  {
                    speaker: "A",
                    text: "Hello",
                    startTimeMs: 0,
                    endTimeMs: 1000,
                    confidence: 0.95,
                  },
                ],
              },
            },
          },
        },
      });

      await testPrismaClient.notetakingPipelineRun.create({
        data: {
          id: `${meetingId}-run`,
          meetingId,
          status: "SUCCESS",
          personPseudonymizedId: "pseudo-1",
          agentExecutions: {
            create: [
              {
                agentType: "DRAFTING",
                attemptNumber: 1,
                outputData: FAKE_DRAFTING_OUTPUT,
                validationResult: { isValid: true },
              },
              {
                agentType: "VERIFICATION",
                attemptNumber: 1,
                outputData: FAKE_VERIFICATION_OUTPUT,
                validationResult: { isValid: true },
              },
            ],
          },
        },
      });

      return meeting;
    }

    describe("auth", () => {
      test("Should return authorization error if token is not provided", async () => {
        const response = await testServer.inject({
          method: "POST",
          url: "/run-llmaj-evaluation",
          body: { stateCode: "US_NE", meetingId: fakeMeeting.id },
        });

        expect(response.statusCode).toBe(401);
      });
    });

    test("Should return 200 and skip if no successful pipeline run exists", async () => {
      const response = await testServer.inject({
        method: "POST",
        url: "/run-llmaj-evaluation",
        headers: { authorization: `Bearer token` },
        body: { stateCode: "US_NE", meetingId: fakeMeeting.id },
      });

      expect(response.statusCode).toBe(200);
      expect(response.body).toContain("No successful pipeline run found");
      expect(mockRunAllEvaluators).not.toHaveBeenCalled();
    });

    test("Should return 200 and skip if already evaluated at current version", async () => {
      const meeting = await createMeetingWithSuccessfulPipelineRun(
        "llmaj-already-evaluated",
      );
      const pipelineRun =
        await testPrismaClient.notetakingPipelineRun.findFirstOrThrow({
          where: { meetingId: meeting.id },
        });
      await testPrismaClient.notetakingEvaluationRun.create({
        data: {
          pipelineRunId: pipelineRun.id,
          evaluatorVersion: evaluators.EVALUATOR_VERSION,
          scores: {},
        },
      });

      const response = await testServer.inject({
        method: "POST",
        url: "/run-llmaj-evaluation",
        headers: { authorization: `Bearer token` },
        body: { stateCode: "US_NE", meetingId: meeting.id },
      });

      expect(response.statusCode).toBe(200);
      expect(response.body).toContain("already evaluated");
      expect(mockRunAllEvaluators).not.toHaveBeenCalled();
    });

    test("Should run evaluators and write result to DB on success", async () => {
      const meeting =
        await createMeetingWithSuccessfulPipelineRun("llmaj-success");
      mockRunAllEvaluators.mockClear();

      const response = await testServer.inject({
        method: "POST",
        url: "/run-llmaj-evaluation",
        headers: { authorization: `Bearer token` },
        body: { stateCode: "US_NE", meetingId: meeting.id },
      });

      expect(response.statusCode).toBe(200);
      expect(response.body).toContain(
        "LLMAJ evaluation completed successfully",
      );
      expect(mockRunAllEvaluators).toHaveBeenCalledOnce();

      const pipelineRun =
        await testPrismaClient.notetakingPipelineRun.findFirstOrThrow({
          where: { meetingId: meeting.id },
          include: { evaluationRuns: true },
        });
      expect(pipelineRun.evaluationRuns).toHaveLength(1);
      expect(pipelineRun.evaluationRuns[0].evaluatorVersion).toBe(
        evaluators.EVALUATOR_VERSION,
      );
    });

    test("Should run the audio issues detector with the timestamped transcript, missing time and notes", async () => {
      const meeting =
        await createMeetingWithSuccessfulPipelineRun("llmaj-audio-issues");
      const startTime = new Date("2026-11-17T15:00:00Z");
      await testPrismaClient.meeting.update({
        where: { id: meeting.id },
        data: {
          startTime,
          endTime: new Date(startTime.getTime() + 100000),
          durationMs: 70000,
        },
      });
      mockRunAllEvaluators.mockClear();

      await testServer.inject({
        method: "POST",
        url: "/run-llmaj-evaluation",
        headers: { authorization: `Bearer token` },
        body: { stateCode: "US_NE", meetingId: meeting.id },
      });

      expect(mockRunAllEvaluators).toHaveBeenCalledWith(
        expect.objectContaining({ runAudioIssues: true }),
        expect.objectContaining({
          timestampedBestTranscript: "0:00 [A]: Hello",
          missingAudioMs: 30000,
          caseNote: "Test case note",
        }),
      );
    });

    test("Should return 200 and skip if the transcript has been redacted", async () => {
      const meeting =
        await createMeetingWithSuccessfulPipelineRun("llmaj-redacted");
      await testPrismaClient.meeting.update({
        where: { id: meeting.id },
        data: { transcriptDeletedAt: new Date() },
      });
      mockRunAllEvaluators.mockClear();

      const response = await testServer.inject({
        method: "POST",
        url: "/run-llmaj-evaluation",
        headers: { authorization: `Bearer token` },
        body: { stateCode: "US_NE", meetingId: meeting.id },
      });

      expect(response.statusCode).toBe(200);
      expect(response.body).toContain("Missing audio or transcripts");
      expect(mockRunAllEvaluators).not.toHaveBeenCalled();
    });

    test("Should return 200 and skip if meeting has no audio path", async () => {
      await testPrismaClient.notetakingPipelineRun.create({
        data: {
          id: "run-no-audio",
          meetingId: fakeMeeting.id,
          status: "SUCCESS",
          personPseudonymizedId: "pseudo-1",
          agentExecutions: {
            create: [
              {
                agentType: "DRAFTING",
                attemptNumber: 1,
                outputData: FAKE_DRAFTING_OUTPUT,
                validationResult: { isValid: true },
              },
              {
                agentType: "VERIFICATION",
                attemptNumber: 1,
                outputData: FAKE_VERIFICATION_OUTPUT,
                validationResult: { isValid: true },
              },
            ],
          },
        },
      });

      const response = await testServer.inject({
        method: "POST",
        url: "/run-llmaj-evaluation",
        headers: { authorization: `Bearer token` },
        body: { stateCode: "US_NE", meetingId: fakeMeeting.id },
      });

      expect(response.statusCode).toBe(200);
      expect(response.body).toContain("Missing audio or transcripts");
      expect(mockRunAllEvaluators).not.toHaveBeenCalled();
    });

    describe("meeting status", () => {
      let slackSpy: MockInstance;

      beforeEach(() => {
        slackSpy = vi
          .spyOn(slackService, "postMeetingCompletedNotification")
          .mockResolvedValue(undefined);
      });

      afterEach(() => {
        slackSpy.mockRestore();
      });

      async function createEvaluatingMeeting(
        meetingId: string,
        status: PostMeetingProcessingStatus = PostMeetingProcessingStatus.EVALUATION_IN_PROGRESS,
      ) {
        const meeting = await createMeetingWithSuccessfulPipelineRun(meetingId);
        await testPrismaClient.meeting.update({
          where: { id: meeting.id },
          data: { postMeetingProcessingStatus: status },
        });
        return meeting;
      }

      async function evaluate(meetingId: string) {
        return testServer.inject({
          method: "POST",
          url: "/run-llmaj-evaluation",
          headers: { authorization: `Bearer token` },
          body: { stateCode: "US_NE", meetingId },
        });
      }

      async function getStatus(meetingId: string) {
        const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
          where: { id: meetingId },
        });
        return meeting.postMeetingProcessingStatus;
      }

      test("Should mark the meeting COMPLETED after evaluating it", async () => {
        const meeting = await createEvaluatingMeeting("llmaj-status-success");

        const response = await evaluate(meeting.id);

        expect(response.statusCode).toBe(200);
        expect(await getStatus(meeting.id)).toBe(
          PostMeetingProcessingStatus.COMPLETED,
        );
      });

      test("Should mark the meeting COMPLETED when it skips the evaluation", async () => {
        const meeting = await testPrismaClient.meeting.create({
          data: {
            ...fakeMeeting,
            id: "llmaj-status-skip",
            postMeetingProcessingStatus:
              PostMeetingProcessingStatus.EVALUATION_IN_PROGRESS,
          },
        });

        const response = await evaluate(meeting.id);

        expect(response.body).toContain("No successful pipeline run found");
        expect(await getStatus(meeting.id)).toBe(
          PostMeetingProcessingStatus.COMPLETED,
        );
      });

      test("Should mark the meeting COMPLETED when the evaluators throw", async () => {
        const meeting = await createEvaluatingMeeting("llmaj-status-error");
        mockRunAllEvaluators.mockRejectedValueOnce(new Error("Gemini error"));

        const response = await evaluate(meeting.id);

        expect(response.statusCode).toBe(500);
        expect(await getStatus(meeting.id)).toBe(
          PostMeetingProcessingStatus.COMPLETED,
        );
      });

      test("Should keep the evaluator error if releasing the meeting also fails", async () => {
        const meeting = await createEvaluatingMeeting(
          "llmaj-status-double-error",
        );
        mockRunAllEvaluators.mockRejectedValueOnce(new Error("Gemini error"));
        const completeSpy = vi
          .spyOn(
            await import("~@meetings/server/server/utils"),
            "completeMeetingEvaluation",
          )
          .mockRejectedValueOnce(new Error("DB error"));

        const response = await evaluate(meeting.id);

        expect(response.statusCode).toBe(500);
        expect(response.body).toContain("Gemini error");
        completeSpy.mockRestore();
      });

      test("Should mark the meeting COMPLETED even if the Slack notification can't be built", async () => {
        const meeting = await createEvaluatingMeeting(
          "llmaj-status-slack-fail",
        );
        const buildSpy = vi
          .spyOn(slackService, "buildMeetingNotificationParams")
          .mockImplementationOnce(() => {
            throw new Error("Slack params error");
          });

        const response = await evaluate(meeting.id);

        expect(response.statusCode).toBe(200);
        expect(await getStatus(meeting.id)).toBe(
          PostMeetingProcessingStatus.COMPLETED,
        );
        buildSpy.mockRestore();
      });

      test("Should not change the status of a meeting that is no longer awaiting evaluation", async () => {
        const meeting = await createEvaluatingMeeting(
          "llmaj-status-reprocessed",
          PostMeetingProcessingStatus.NOTETAKING_QUEUED,
        );

        await evaluate(meeting.id);

        expect(await getStatus(meeting.id)).toBe(
          PostMeetingProcessingStatus.NOTETAKING_QUEUED,
        );
        expect(slackSpy).not.toHaveBeenCalled();
      });

      test("Should post the completed Slack notification with person link info for a client meeting", async () => {
        const meeting = await testPrismaClient.meeting.create({
          data: {
            ...fakeMeeting,
            id: "slack-client-meeting",
            postMeetingProcessingStatus:
              PostMeetingProcessingStatus.EVALUATION_IN_PROGRESS,
          },
        });

        await evaluate(meeting.id);

        expect(slackSpy).toHaveBeenCalledWith({
          staffEmail: fakeMeeting.staffEmail,
          stateCode: "US_NE",
          personPseudoId: fakeClient.pseudonymizedId,
          meetingId: meeting.id,
          personType: "client",
          personId: fakeClient.personId.toString(),
          recordingSource: null,
          isReprocess: false,
        });
      });

      test("Should flag a reprocess in the Slack notification when notetaking succeeded before", async () => {
        const meeting = await createEvaluatingMeeting(
          "slack-reprocess-meeting",
        );
        await testPrismaClient.notetakingPipelineRun.create({
          data: {
            id: "slack-reprocess-meeting-prior-run",
            meetingId: meeting.id,
            status: "SUCCESS",
            personPseudonymizedId: "pseudo-1",
          },
        });

        await evaluate(meeting.id);

        expect(slackSpy).toHaveBeenCalledWith(
          expect.objectContaining({ isReprocess: true }),
        );
      });

      test("Should omit person link info from the Slack notification when meeting has no client or resident", async () => {
        const meeting = await testPrismaClient.meeting.create({
          data: {
            id: "slack-no-person-meeting",
            staffEmail: fakeMeeting.staffEmail,
            startTime: new Date(),
            recordingsGCSBucket: "test-bucket",
            recordingsFolderPath: "slack-no-person-meeting",
            postMeetingProcessingStatus:
              PostMeetingProcessingStatus.EVALUATION_IN_PROGRESS,
          },
        });

        await evaluate(meeting.id);

        expect(slackSpy).toHaveBeenCalledWith({
          staffEmail: fakeMeeting.staffEmail,
          stateCode: "US_NE",
          personPseudoId: meeting.id,
          meetingId: meeting.id,
          personType: undefined,
          personId: undefined,
          recordingSource: null,
          isReprocess: false,
        });
      });
    });

    describe("full review random sampling", () => {
      beforeEach(() => {
        mockExportLabelStudioTask.mockClear();
      });

      test("Should export Label Studio task with needs_recidiviz_review=false when no BAD scores", async () => {
        const meeting =
          await createMeetingWithSuccessfulPipelineRun("llmaj-ls-export");

        const response = await testServer.inject({
          method: "POST",
          url: "/run-llmaj-evaluation",
          headers: { authorization: `Bearer token` },
          body: { stateCode: "US_NE", meetingId: meeting.id },
        });

        expect(response.statusCode).toBe(200);
        expect(mockExportLabelStudioTask).toHaveBeenCalledWith(
          expect.objectContaining({ id: meeting.id }),
          "US_NE",
          false,
        );
      });

      test("Should not export Label Studio task for US_DEMO in production", async () => {
        const meeting =
          await createMeetingWithSuccessfulPipelineRun("llmaj-ls-demo-prod");

        const originalDeployEnv = env.DEPLOY_ENV;
        env.DEPLOY_ENV = "production";

        try {
          const response = await testServer.inject({
            method: "POST",
            url: "/run-llmaj-evaluation",
            headers: { authorization: `Bearer token` },
            body: { stateCode: "US_DEMO", meetingId: meeting.id },
          });

          expect(response.statusCode).toBe(200);
          expect(mockExportLabelStudioTask).not.toHaveBeenCalled();
        } finally {
          env.DEPLOY_ENV = originalDeployEnv;
        }
      });

      test("Should export Label Studio task for US_DEMO outside of production", async () => {
        const meeting = await createMeetingWithSuccessfulPipelineRun(
          "llmaj-ls-demo-staging",
        );

        const originalDeployEnv = env.DEPLOY_ENV;
        env.DEPLOY_ENV = "staging";

        try {
          const response = await testServer.inject({
            method: "POST",
            url: "/run-llmaj-evaluation",
            headers: { authorization: `Bearer token` },
            body: { stateCode: "US_DEMO", meetingId: meeting.id },
          });

          expect(response.statusCode).toBe(200);
          expect(mockExportLabelStudioTask).toHaveBeenCalledWith(
            expect.objectContaining({ id: meeting.id }),
            "US_DEMO",
            false,
          );
        } finally {
          env.DEPLOY_ENV = originalDeployEnv;
        }
      });

      test("Should return 200 if Label Studio export fails after evaluation", async () => {
        mockExportLabelStudioTask.mockRejectedValueOnce(
          new Error("GCS upload failed"),
        );
        const meeting =
          await createMeetingWithSuccessfulPipelineRun("llmaj-ls-fail");

        const response = await testServer.inject({
          method: "POST",
          url: "/run-llmaj-evaluation",
          headers: { authorization: `Bearer token` },
          body: { stateCode: "US_NE", meetingId: meeting.id },
        });

        expect(response.statusCode).toBe(200);
        expect(response.body).toContain(
          "LLMAJ evaluation completed successfully",
        );
      });

      test("Should still export Label Studio task and report to Sentry when agency config fetch fails", async () => {
        const meeting = await createMeetingWithSuccessfulPipelineRun(
          "llmaj-agency-config-fail",
        );
        mockGetAgencyConfig.mockRejectedValueOnce(
          new Error("agency config DB error"),
        );

        // US_TN's real labelStudioReviewPercent is 10% - 0.5 falls outside that, but a
        // failed config fetch should use the 100% default rather than losing the task.
        const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0.5);

        try {
          const response = await testServer.inject({
            method: "POST",
            url: "/run-llmaj-evaluation",
            headers: { authorization: `Bearer token` },
            body: { stateCode: "US_TN", meetingId: meeting.id },
          });

          expect(response.statusCode).toBe(200);
          expect(response.body).toContain(
            "LLMAJ evaluation completed successfully",
          );
          expect(mockExportLabelStudioTask).toHaveBeenCalledWith(
            expect.objectContaining({ id: meeting.id }),
            "US_TN",
            false,
          );

          const sentryReports = await testAndGetSentryReports();
          expect(sentryReports[0].error?.message).toContain(
            "agency config DB error",
          );
        } finally {
          randomSpy.mockRestore();
        }
      });

      test("Should not export Label Studio task when not sampled and no scores are PARTIAL/BAD", async () => {
        const meeting = await createMeetingWithSuccessfulPipelineRun(
          "llmaj-ls-not-sampled",
        );

        // US_TN's labelStudioReviewPercent is 10 — 0.5 lands outside that sample.
        const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0.5);

        try {
          const response = await testServer.inject({
            method: "POST",
            url: "/run-llmaj-evaluation",
            headers: { authorization: `Bearer token` },
            body: { stateCode: "US_TN", meetingId: meeting.id },
          });

          expect(response.statusCode).toBe(200);
          expect(mockExportLabelStudioTask).not.toHaveBeenCalled();
        } finally {
          randomSpy.mockRestore();
        }
      });

      test("Should export Label Studio task when sampled even with no PARTIAL/BAD scores", async () => {
        const meeting =
          await createMeetingWithSuccessfulPipelineRun("llmaj-ls-sampled");

        // US_TN's labelStudioReviewPercent is 10 — 0.05 lands inside that sample.
        const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0.05);

        try {
          const response = await testServer.inject({
            method: "POST",
            url: "/run-llmaj-evaluation",
            headers: { authorization: `Bearer token` },
            body: { stateCode: "US_TN", meetingId: meeting.id },
          });

          expect(response.statusCode).toBe(200);
          expect(mockExportLabelStudioTask).toHaveBeenCalledWith(
            expect.objectContaining({ id: meeting.id }),
            "US_TN",
            false,
          );
        } finally {
          randomSpy.mockRestore();
        }
      });

      test("Should export Label Studio task when not sampled but a score is PARTIAL", async () => {
        const meeting = await createMeetingWithSuccessfulPipelineRun(
          "llmaj-ls-partial-not-sampled",
        );
        mockRunAllEvaluators.mockResolvedValueOnce(
          PARTIAL_ACTION_ITEMS_EVALUATION,
        );

        // US_TN's labelStudioReviewPercent is 10 — 0.5 lands outside that sample.
        const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0.5);

        try {
          const response = await testServer.inject({
            method: "POST",
            url: "/run-llmaj-evaluation",
            headers: { authorization: `Bearer token` },
            body: { stateCode: "US_TN", meetingId: meeting.id },
          });

          expect(response.statusCode).toBe(200);
          expect(mockExportLabelStudioTask).toHaveBeenCalledWith(
            expect.objectContaining({ id: meeting.id }),
            "US_TN",
            false,
          );
        } finally {
          randomSpy.mockRestore();
        }
      });

      test("Should not export Label Studio task for a PARTIAL score when the state excludes PARTIAL from review", async () => {
        const meeting = await createMeetingWithSuccessfulPipelineRun(
          "llmaj-ls-partial-excluded",
        );
        mockRunAllEvaluators.mockResolvedValueOnce(
          PARTIAL_ACTION_ITEMS_EVALUATION,
        );

        // US_CO's labelStudioReviewPercent is 10 — 0.5 lands outside that sample,
        // and US_CO's labelStudioAlwaysReviewPartial is false, so the PARTIAL
        // grade doesn't force a task either.
        const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0.5);

        try {
          const response = await testServer.inject({
            method: "POST",
            url: "/run-llmaj-evaluation",
            headers: { authorization: `Bearer token` },
            body: { stateCode: "US_CO", meetingId: meeting.id },
          });

          expect(response.statusCode).toBe(200);
          expect(mockExportLabelStudioTask).not.toHaveBeenCalled();
        } finally {
          randomSpy.mockRestore();
        }
      });

      test("Should not export Label Studio task when not sampled and score is BAD", async () => {
        const meeting = await createMeetingWithSuccessfulPipelineRun(
          "llmaj-ls-bad-not-sampled",
        );
        mockRunAllEvaluators.mockResolvedValueOnce(BAD_CASE_NOTE_EVALUATION);

        // US_TN's labelStudioReviewPercent is 10 — 0.5 lands outside that sample.
        // BAD grades go to the triage task and don't force a full review.
        const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0.5);

        try {
          const response = await testServer.inject({
            method: "POST",
            url: "/run-llmaj-evaluation",
            headers: { authorization: `Bearer token` },
            body: { stateCode: "US_TN", meetingId: meeting.id },
          });

          expect(response.statusCode).toBe(200);
          expect(mockExportLabelStudioTask).not.toHaveBeenCalled();
        } finally {
          randomSpy.mockRestore();
        }
      });

      test("Should not export Label Studio task when sampled and any score is BAD", async () => {
        const meeting = await createMeetingWithSuccessfulPipelineRun(
          "llmaj-ls-bad-sampled",
        );
        mockRunAllEvaluators.mockResolvedValueOnce(BAD_CASE_NOTE_EVALUATION);

        // US_TN's labelStudioReviewPercent is 10 — 0.05 lands inside that sample.
        const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0.05);

        try {
          const response = await testServer.inject({
            method: "POST",
            url: "/run-llmaj-evaluation",
            headers: { authorization: `Bearer token` },
            body: { stateCode: "US_TN", meetingId: meeting.id },
          });

          expect(response.statusCode).toBe(200);
          expect(mockExportLabelStudioTask).not.toHaveBeenCalledWith();
        } finally {
          randomSpy.mockRestore();
        }
      });
    });

    describe("LLMAJ triage", () => {
      beforeEach(() => {
        mockExportLlmajTriageTask.mockClear();
      });

      test("Should export LLMAJ triage task when not sampled but a score is BAD", async () => {
        const meeting = await createMeetingWithSuccessfulPipelineRun(
          "llmaj-triage-bad-not-sampled",
        );
        mockRunAllEvaluators.mockResolvedValueOnce(BAD_CASE_NOTE_EVALUATION);

        // US_TN's labelStudioReviewPercent is 10 — 0.5 lands outside that sample.
        const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0.5);

        try {
          const response = await testServer.inject({
            method: "POST",
            url: "/run-llmaj-evaluation",
            headers: { authorization: `Bearer token` },
            body: { stateCode: "US_TN", meetingId: meeting.id },
          });

          expect(response.statusCode).toBe(200);
          expect(mockExportLlmajTriageTask).toHaveBeenCalledWith(
            expect.objectContaining({ id: meeting.id }),
            expect.anything(),
            "US_TN",
            expect.anything(),
            "BAD",
          );
        } finally {
          randomSpy.mockRestore();
        }
      });

      test("Should export LLMAJ triage task when sampled and a score is BAD", async () => {
        const meeting = await createMeetingWithSuccessfulPipelineRun(
          "llmaj-triage-bad-sampled",
        );
        mockRunAllEvaluators.mockResolvedValueOnce(BAD_CASE_NOTE_EVALUATION);

        // US_TN's labelStudioReviewPercent is 10 — 0.05 lands inside that sample.
        const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0.05);

        try {
          const response = await testServer.inject({
            method: "POST",
            url: "/run-llmaj-evaluation",
            headers: { authorization: `Bearer token` },
            body: { stateCode: "US_TN", meetingId: meeting.id },
          });

          expect(response.statusCode).toBe(200);
          expect(mockExportLlmajTriageTask).toHaveBeenCalledWith(
            expect.objectContaining({ id: meeting.id }),
            expect.anything(),
            "US_TN",
            expect.anything(),
            "BAD",
          );
        } finally {
          randomSpy.mockRestore();
        }
      });

      test("Should export the original outputs that were graded by LLMAJ, not staff-edited versions", async () => {
        const meeting = await createMeetingWithSuccessfulPipelineRun(
          "llmaj-triage-graded-outputs",
        );
        await testPrismaClient.meeting.update({
          where: { id: meeting.id },
          data: {
            caseNote: "Staff-edited case note",
            caseNoteEditedAt: new Date(),
            actionItems: {
              create: {
                assignee: "Staff Member",
                generatedTask: "Bring proof of address",
                editedTask: "Bring proof of address and a pay stub",
                completed: false,
                deleted: false,
                evidenceQuotes: [],
                pipelineRunId: `${meeting.id}-run`,
              },
            },
          },
        });
        mockRunAllEvaluators.mockResolvedValueOnce(BAD_CASE_NOTE_EVALUATION);

        const response = await testServer.inject({
          method: "POST",
          url: "/run-llmaj-evaluation",
          headers: { authorization: `Bearer token` },
          body: { stateCode: "US_TN", meetingId: meeting.id },
        });

        expect(response.statusCode).toBe(200);
        expect(mockExportLlmajTriageTask).toHaveBeenCalledWith(
          expect.objectContaining({ id: meeting.id }),
          expect.objectContaining({ pipelineRunId: `${meeting.id}-run` }),
          "US_TN",
          {
            caseNote: FAKE_DRAFTING_OUTPUT.caseNote,
            actionItems: [
              {
                assignee: "Client",
                task: "Bring proof of address",
                deadline: null,
              },
            ],
          },
          "BAD",
        );
      });

      test("Should not export LLMAJ triage task when no scores are BAD", async () => {
        const meeting = await createMeetingWithSuccessfulPipelineRun(
          "llmaj-triage-no-bad",
        );

        const response = await testServer.inject({
          method: "POST",
          url: "/run-llmaj-evaluation",
          headers: { authorization: `Bearer token` },
          body: { stateCode: "US_NE", meetingId: meeting.id },
        });

        expect(response.statusCode).toBe(200);
        expect(mockExportLlmajTriageTask).not.toHaveBeenCalled();
      });

      test("Should not export LLMAJ triage task when a score is PARTIAL", async () => {
        const meeting = await createMeetingWithSuccessfulPipelineRun(
          "llmaj-triage-partial",
        );
        mockRunAllEvaluators.mockResolvedValueOnce(
          PARTIAL_ACTION_ITEMS_EVALUATION,
        );

        const response = await testServer.inject({
          method: "POST",
          url: "/run-llmaj-evaluation",
          headers: { authorization: `Bearer token` },
          body: { stateCode: "US_NE", meetingId: meeting.id },
        });

        expect(response.statusCode).toBe(200);
        expect(mockExportLlmajTriageTask).not.toHaveBeenCalled();
      });

      describe("when the state triages PARTIAL grades", () => {
        // Serves the state's seeded agency config with llmajTriageMinGrade
        // set to PARTIAL on the route's next fetch.
        async function triagePartialFor(stateCode: string) {
          const config = await configUtils.getAgencyConfig(stateCode);
          if (!config) throw new Error(`No seeded config for ${stateCode}`);
          mockGetAgencyConfig.mockResolvedValueOnce({
            ...config,
            llmajTriageMinGrade: "PARTIAL",
          });
        }

        beforeEach(() => {
          mockExportLabelStudioTask.mockClear();
        });

        test("Should export LLMAJ triage task instead of full review when sampled and a score is PARTIAL", async () => {
          const meeting = await createMeetingWithSuccessfulPipelineRun(
            "llmaj-triage-partial-min-sampled",
          );
          mockRunAllEvaluators.mockResolvedValueOnce(
            PARTIAL_ACTION_ITEMS_EVALUATION,
          );
          await triagePartialFor("US_CO");

          // US_CO's labelStudioReviewPercent is 10 — 0.05 lands inside that sample.
          const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0.05);

          try {
            const response = await testServer.inject({
              method: "POST",
              url: "/run-llmaj-evaluation",
              headers: { authorization: `Bearer token` },
              body: { stateCode: "US_CO", meetingId: meeting.id },
            });

            expect(response.statusCode).toBe(200);
            expect(mockExportLlmajTriageTask).toHaveBeenCalledWith(
              expect.objectContaining({ id: meeting.id }),
              expect.anything(),
              "US_CO",
              expect.anything(),
              "PARTIAL",
            );
            expect(mockExportLabelStudioTask).not.toHaveBeenCalled();
          } finally {
            randomSpy.mockRestore();
          }
        });

        test("Should export only the LLMAJ triage task when labelStudioAlwaysReviewPartial also forces a full review", async () => {
          const meeting = await createMeetingWithSuccessfulPipelineRun(
            "llmaj-triage-partial-min-forced",
          );
          mockRunAllEvaluators.mockResolvedValueOnce(
            PARTIAL_ACTION_ITEMS_EVALUATION,
          );
          // US_TN's labelStudioAlwaysReviewPartial is true.
          await triagePartialFor("US_TN");

          const response = await testServer.inject({
            method: "POST",
            url: "/run-llmaj-evaluation",
            headers: { authorization: `Bearer token` },
            body: { stateCode: "US_TN", meetingId: meeting.id },
          });

          expect(response.statusCode).toBe(200);
          expect(mockExportLlmajTriageTask).toHaveBeenCalledWith(
            expect.objectContaining({ id: meeting.id }),
            expect.anything(),
            "US_TN",
            expect.anything(),
            "PARTIAL",
          );
          expect(mockExportLabelStudioTask).not.toHaveBeenCalled();
        });

        test("Should not export LLMAJ triage task when no scores are BAD or PARTIAL", async () => {
          const meeting = await createMeetingWithSuccessfulPipelineRun(
            "llmaj-triage-partial-min-good",
          );
          await triagePartialFor("US_CO");

          const response = await testServer.inject({
            method: "POST",
            url: "/run-llmaj-evaluation",
            headers: { authorization: `Bearer token` },
            body: { stateCode: "US_CO", meetingId: meeting.id },
          });

          expect(response.statusCode).toBe(200);
          expect(mockExportLlmajTriageTask).not.toHaveBeenCalled();
        });
      });

      test("Should not export LLMAJ triage task for US_DEMO in production", async () => {
        const meeting = await createMeetingWithSuccessfulPipelineRun(
          "llmaj-triage-demo-prod",
        );
        mockRunAllEvaluators.mockResolvedValueOnce(BAD_CASE_NOTE_EVALUATION);

        const originalDeployEnv = env.DEPLOY_ENV;
        env.DEPLOY_ENV = "production";

        try {
          const response = await testServer.inject({
            method: "POST",
            url: "/run-llmaj-evaluation",
            headers: { authorization: `Bearer token` },
            body: { stateCode: "US_DEMO", meetingId: meeting.id },
          });

          expect(response.statusCode).toBe(200);
          expect(mockExportLlmajTriageTask).not.toHaveBeenCalled();
        } finally {
          env.DEPLOY_ENV = originalDeployEnv;
        }
      });

      test("Should export LLMAJ triage task for US_DEMO outside of production", async () => {
        const meeting = await createMeetingWithSuccessfulPipelineRun(
          "llmaj-triage-demo-staging",
        );
        mockRunAllEvaluators.mockResolvedValueOnce(BAD_CASE_NOTE_EVALUATION);

        const originalDeployEnv = env.DEPLOY_ENV;
        env.DEPLOY_ENV = "staging";

        try {
          const response = await testServer.inject({
            method: "POST",
            url: "/run-llmaj-evaluation",
            headers: { authorization: `Bearer token` },
            body: { stateCode: "US_DEMO", meetingId: meeting.id },
          });

          expect(response.statusCode).toBe(200);
          expect(mockExportLlmajTriageTask).toHaveBeenCalledWith(
            expect.objectContaining({ id: meeting.id }),
            expect.anything(),
            "US_DEMO",
            expect.anything(),
            "BAD",
          );
        } finally {
          env.DEPLOY_ENV = originalDeployEnv;
        }
      });

      test("Should return 200 and report to Sentry if LLMAJ triage export fails after evaluation", async () => {
        mockExportLlmajTriageTask.mockRejectedValueOnce(
          new Error("GCS upload failed"),
        );
        mockRunAllEvaluators.mockResolvedValueOnce(BAD_CASE_NOTE_EVALUATION);
        const meeting =
          await createMeetingWithSuccessfulPipelineRun("llmaj-triage-fail");

        const response = await testServer.inject({
          method: "POST",
          url: "/run-llmaj-evaluation",
          headers: { authorization: `Bearer token` },
          body: { stateCode: "US_NE", meetingId: meeting.id },
        });

        expect(response.statusCode).toBe(200);
        expect(response.body).toContain(
          "LLMAJ evaluation completed successfully",
        );

        const sentryReports = await testAndGetSentryReports();
        expect(sentryReports[0].error?.message).toContain("GCS upload failed");
      });
    });
  });
});
