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

import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";
import { stringify } from "yaml";

import { AUDIO_FORMATS } from "~@meetings/config";
import {
  ApprovalValue,
  NoteSection,
  NotetakingPipelineStatus,
  OutputVoteTab,
  OutputVoteValue,
  PostMeetingProcessingStatus,
} from "~@meetings/prisma/client";
import * as meetingsTasks from "~@meetings/tasks";
import {
  mockCloudTasksClient,
  testGlobalPrismaClient,
  testkit,
  testPrismaClient,
  testTRPCClient,
} from "~@meetings/trpc/test/setup";
import {
  fakeActiveMeeting,
  fakeInactiveMeeting,
  fakeMeetingStaff1,
  fakeStaff,
  pseudoMeetingType,
} from "~@meetings/trpc/test/setup/seed";

const FAKE_DATE = new Date("2025-10-19");

// staffFeedbackEnabled defaults to false; upserted at a fixed version since
// a test may flip it more than once.
async function setUSNEStaffFeedback(enabled: boolean) {
  const config = stringify({
    baseVersion: 1,
    name: "Nebraska",
    stateCode: "US_NE",
    version: 2,
    showTranscriptions: true,
    showCNI: false,
    staffFeedbackEnabled: enabled,
    audioPlaybackEnabled: enabled,
    audioTTLDays: 30,
    transcriptTTLDays: 30,
    meetingTypes: [],
    keywords: [],
    glossary: {},
    rules: [],
    outputs: [],
    labels: {},
  });
  await testGlobalPrismaClient.agencyConfig.upsert({
    where: { id_version: { id: "us_ne", version: 2 } },
    create: { id: "us_ne", parentId: "base", version: 2, config },
    update: { config },
  });
}

async function setUSNEAudioPlayback(enabled: boolean) {
  const config = stringify({
    baseVersion: 1,
    name: "Nebraska",
    stateCode: "US_NE",
    version: 2,
    showTranscriptions: true,
    showCNI: false,
    staffFeedbackEnabled: false,
    audioPlaybackEnabled: enabled,
    audioTTLDays: 30,
    transcriptTTLDays: 30,
    meetingTypes: [],
    keywords: [],
    glossary: {},
    rules: [],
    outputs: [],
    labels: {},
  });
  await testGlobalPrismaClient.agencyConfig.upsert({
    where: { id_version: { id: "us_ne", version: 2 } },
    create: { id: "us_ne", parentId: "base", version: 2, config },
    update: { config },
  });
}

async function getActionItemsEditedAt(meetingId: string) {
  const meeting = await testPrismaClient.meeting.findUnique({
    where: { id: meetingId },
    select: { actionItemsEditedAt: true },
  });
  return meeting?.actionItemsEditedAt;
}

// Seeds only a "base" row — no us_ne row by default, so tests opt in via
// the helpers above.
beforeEach(async () => {
  await testGlobalPrismaClient.agencyConfig.create({
    data: { id: "base", version: 1, parentId: null, config: "version: 1" },
  });
});

describe("meeting router", () => {
  describe("getDetails", () => {
    test("Should throw error if meeting does not exist", async () => {
      await expect(
        testTRPCClient.v1.meeting.getDetails.query({
          meetingId: "non-existent-meeting-id",
        }),
      ).rejects.toMatchObject({
        message: "Meeting with that id was not found",
        data: { code: "NOT_FOUND" },
      });
    });

    test("Should return meeting details if it exists", async () => {
      // No US_NE row is seeded by default, so showTranscriptions falls back to true.
      const result = await testTRPCClient.v1.meeting.getDetails.query({
        meetingId: fakeActiveMeeting.id,
      });

      expect(result).toEqual({
        id: fakeActiveMeeting.id,
        meetingType: pseudoMeetingType,
        meetingTypeCategory: null,
        startTime: fakeActiveMeeting.startTime,
        endTime: null,
        durationMs: null,
        postMeetingProcessingStatus: PostMeetingProcessingStatus.NOT_STARTED,
        userNotepadNotes: "Sample meeting notes.",
        caseNote: fakeActiveMeeting.caseNote,
        staffEmail: fakeActiveMeeting.staffEmail,
        actionItems: [],
        meetingActionItems: [],
        structuredActionItems: [],
        staffFeedback: null,
        currentOutputVotes: null,
        notetakingPipelineRunId: null,
        caseNoteEditedAt: null,
        actionItemsEditedAt: null,
        approvals: {
          caseNote: {
            isApproved: false,
            approverEmail: null,
            approvedAt: null,
          },
          actionItems: {
            isApproved: false,
            approverEmail: null,
            approvedAt: null,
          },
        },
        llmajGrades: null,
        caseNoteWriteback: null,
        validationErrorType: null,
        transcriptDeletedAt: null,
        audioUrl: null,
        transcription: {
          confidence: 0.95,
          summary: "This is a sample summary of the meeting.",
          // These should be ordered by startTimeMs
          utterances: [
            {
              confidence: 0.98,
              endTimeMs: 3000,
              speaker: "Speaker A",
              startTimeMs: 0,
              text: "Hello, this is a sample utterance.",
            },
            {
              confidence: 0.98,
              endTimeMs: 6000,
              speaker: "Speaker B",
              startTimeMs: 3000,
              text: "Hello, this is second a sample utterance.",
            },
          ],
        },
      });
    });

    test("Should return a null transcription once the transcript has been redacted at TTL", async () => {
      const transcriptDeletedAt = new Date("2026-01-01T00:00:00.000Z");
      // Mirror the artifact cleanup job: rows stay, text is nulled.
      await testPrismaClient.utterance.updateMany({
        where: { transcription: { meetingId: fakeActiveMeeting.id } },
        data: { text: null },
      });
      await testPrismaClient.meeting.update({
        where: { id: fakeActiveMeeting.id },
        data: { transcriptDeletedAt },
      });

      const result = await testTRPCClient.v1.meeting.getDetails.query({
        meetingId: fakeActiveMeeting.id,
      });

      expect(result.transcriptDeletedAt).toEqual(transcriptDeletedAt);
      expect(result.transcription).toBeNull();
    });

    test("Should return meeting details if it exists without transcription", async () => {
      // Set showTranscriptions: false for US_NE via the agency config
      await testGlobalPrismaClient.agencyConfig.create({
        data: {
          id: "us_ne",
          parentId: "base",
          version: 2,
          config: stringify({
            baseVersion: 1,
            name: "Nebraska",
            stateCode: "US_NE",
            version: 2,
            showTranscriptions: false,
            showCNI: false,
            staffFeedbackEnabled: false,
            audioPlaybackEnabled: false,
            audioTTLDays: 30,
            transcriptTTLDays: 30,
            meetingTypes: [],
            keywords: [],
            glossary: {},
            rules: [],
            outputs: [],
            labels: {},
          }),
        },
      });

      const result = await testTRPCClient.v1.meeting.getDetails.query({
        meetingId: fakeActiveMeeting.id,
      });

      expect(result).toEqual({
        id: fakeActiveMeeting.id,
        meetingType: pseudoMeetingType,
        meetingTypeCategory: null,
        startTime: fakeActiveMeeting.startTime,
        endTime: null,
        durationMs: null,
        postMeetingProcessingStatus: PostMeetingProcessingStatus.NOT_STARTED,
        userNotepadNotes: "Sample meeting notes.",
        caseNote: fakeActiveMeeting.caseNote,
        staffEmail: fakeActiveMeeting.staffEmail,
        actionItems: [],
        meetingActionItems: [],
        structuredActionItems: [],
        staffFeedback: null,
        currentOutputVotes: null,
        notetakingPipelineRunId: null,
        caseNoteEditedAt: null,
        actionItemsEditedAt: null,
        approvals: {
          caseNote: {
            isApproved: false,
            approverEmail: null,
            approvedAt: null,
          },
          actionItems: {
            isApproved: false,
            approverEmail: null,
            approvedAt: null,
          },
        },
        llmajGrades: null,
        caseNoteWriteback: null,
        validationErrorType: null,
        transcriptDeletedAt: null,
        audioUrl: null,
        transcription: undefined,
      });
    });

    test("Should return staffFeedback and currentOutputVotes tied to the latest feedback content", async () => {
      await setUSNEStaffFeedback(true);
      const generatedAt = new Date("2026-04-01T00:00:00.000Z");
      const currentPipelineRunId = "pipeline-run-current";
      const oldPipelineRunId = "pipeline-run-old";

      await testPrismaClient.meeting.update({
        where: { id: fakeActiveMeeting.id },
        data: {
          staffFeedback: {
            whatYouDidWell: [
              "You acknowledged the client's concern about housing.",
            ],
            growthOpportunities: ["A reflection might have helped here."],
          },
          staffFeedbackGeneratedAt: generatedAt,
          outputsPipelineRunId: currentPipelineRunId,
        },
      });

      // A vote against the *previous* feedback content - should be ignored.
      await testPrismaClient.outputVote.create({
        data: {
          meetingId: fakeActiveMeeting.id,
          voterEmail: fakeStaff[0].email,
          vote: OutputVoteValue.UP,
          tab: OutputVoteTab.STAFF_FEEDBACK,
          pipelineRunId: oldPipelineRunId,
        },
      });

      // Two votes against the current feedback. The most recent (DOWN) wins.
      await testPrismaClient.outputVote.create({
        data: {
          meetingId: fakeActiveMeeting.id,
          voterEmail: fakeStaff[0].email,
          vote: OutputVoteValue.UP,
          tab: OutputVoteTab.STAFF_FEEDBACK,
          pipelineRunId: currentPipelineRunId,
        },
      });
      await testPrismaClient.outputVote.create({
        data: {
          meetingId: fakeActiveMeeting.id,
          voterEmail: fakeStaff[0].email,
          vote: OutputVoteValue.DOWN,
          tab: OutputVoteTab.STAFF_FEEDBACK,
          pipelineRunId: currentPipelineRunId,
        },
      });

      const result = await testTRPCClient.v1.meeting.getDetails.query({
        meetingId: fakeActiveMeeting.id,
      });

      expect(result.staffFeedback).toEqual({
        whatYouDidWell: [
          "You acknowledged the client's concern about housing.",
        ],
        growthOpportunities: ["A reflection might have helped here."],
        generatedAt,
      });
      expect(result.currentOutputVotes).toEqual({
        [OutputVoteTab.STAFF_FEEDBACK]: {
          vote: OutputVoteValue.DOWN,
          message: null,
        },
      });
    });

    test("Should ignore votes from other users when reporting currentOutputVotes", async () => {
      await setUSNEStaffFeedback(true);
      const generatedAt = new Date("2026-04-01T00:00:00.000Z");
      const pipelineRunId = "pipeline-run-abc";

      await testPrismaClient.meeting.update({
        where: { id: fakeActiveMeeting.id },
        data: {
          staffFeedback: {
            whatYouDidWell: [],
            growthOpportunities: [],
          },
          staffFeedbackGeneratedAt: generatedAt,
          outputsPipelineRunId: pipelineRunId,
        },
      });

      // Another user voted, but the test client is fakeStaff[0].
      await testPrismaClient.outputVote.create({
        data: {
          meetingId: fakeActiveMeeting.id,
          voterEmail: "someone-else@example.com",
          vote: OutputVoteValue.UP,
          tab: OutputVoteTab.STAFF_FEEDBACK,
          pipelineRunId,
        },
      });

      const result = await testTRPCClient.v1.meeting.getDetails.query({
        meetingId: fakeActiveMeeting.id,
      });

      expect(result.currentOutputVotes).toBeNull();
    });

    test("Should return staffFeedback: null when staffFeedbackEnabled is false for the agency", async () => {
      await setUSNEStaffFeedback(false);
      const generatedAt = new Date("2026-04-01T00:00:00.000Z");
      const pipelineRunId = "pipeline-run-disabled";

      await testPrismaClient.meeting.update({
        where: { id: fakeActiveMeeting.id },
        data: {
          staffFeedback: {
            whatYouDidWell: ["This should be hidden."],
            growthOpportunities: [],
          },
          staffFeedbackGeneratedAt: generatedAt,
          outputsPipelineRunId: pipelineRunId,
        },
      });

      // A real vote exists for this user — should also be hidden when off.
      await testPrismaClient.outputVote.create({
        data: {
          meetingId: fakeActiveMeeting.id,
          voterEmail: fakeStaff[0].email,
          vote: OutputVoteValue.UP,
          tab: OutputVoteTab.STAFF_FEEDBACK,
          pipelineRunId,
        },
      });

      const result = await testTRPCClient.v1.meeting.getDetails.query({
        meetingId: fakeActiveMeeting.id,
      });

      expect(result.staffFeedback).toBeNull();
      expect(result.currentOutputVotes).toBeNull();
    });

    test("Should parse JSON-encoded actionItems from database", async () => {
      const result = await testTRPCClient.v1.meeting.getDetails.query({
        meetingId: fakeInactiveMeeting.id,
      });

      expect(result.actionItems).toEqual([
        "Follow up on employment status",
        "Schedule next check-in",
        "Review case file",
      ]);
    });

    describe("per-meeting authorization", () => {
      // fakeMeetingStaff1 is owned by fakeStaff[1]; the test client is fakeStaff[0].
      test("Should throw FORBIDDEN and not mint audioUrl for another staff member's unshared meeting", async () => {
        await setUSNEAudioPlayback(true);
        await testPrismaClient.meeting.update({
          where: { id: fakeMeetingStaff1.id },
          data: { finalRecordingGCSPath: "meeting-3/final.m4a" },
        });
        const signedUrlSpy = vi.spyOn(
          meetingsTasks,
          "getSignedUrlForRecording",
        );

        await expect(
          testTRPCClient.v1.meeting.getDetails.query({
            meetingId: fakeMeetingStaff1.id,
          }),
        ).rejects.toMatchObject({ data: { code: "FORBIDDEN" } });
        expect(signedUrlSpy).not.toHaveBeenCalled();
      });

      test("Should let a non-creator view a meeting once processing has started", async () => {
        await testPrismaClient.meeting.update({
          where: { id: fakeMeetingStaff1.id },
          data: {
            postMeetingProcessingStatus:
              PostMeetingProcessingStatus.TRANSCRIPTION_QUEUED,
          },
        });

        const result = await testTRPCClient.v1.meeting.getDetails.query({
          meetingId: fakeMeetingStaff1.id,
        });

        expect(result.id).toBe(fakeMeetingStaff1.id);
      });
    });

    describe("audioUrl", () => {
      test("Should return audioUrl: null when audioPlaybackEnabled is false", async () => {
        await setUSNEAudioPlayback(false);
        await testPrismaClient.meeting.update({
          where: { id: fakeActiveMeeting.id },
          data: { finalRecordingGCSPath: "meeting-1/final.m4a" },
        });

        const result = await testTRPCClient.v1.meeting.getDetails.query({
          meetingId: fakeActiveMeeting.id,
        });

        expect(result.audioUrl).toBeNull();
      });

      test("Should return audioUrl: null when finalRecordingGCSPath is null", async () => {
        await setUSNEAudioPlayback(true);

        const result = await testTRPCClient.v1.meeting.getDetails.query({
          meetingId: fakeActiveMeeting.id,
        });

        expect(result.audioUrl).toBeNull();
      });

      test("Should return audioUrl: null when audio has been deleted", async () => {
        await setUSNEAudioPlayback(true);
        await testPrismaClient.meeting.update({
          where: { id: fakeActiveMeeting.id },
          data: {
            finalRecordingGCSPath: "meeting-1/final.m4a",
            audioDeletedAt: new Date("2026-01-01"),
          },
        });

        const result = await testTRPCClient.v1.meeting.getDetails.query({
          meetingId: fakeActiveMeeting.id,
        });

        expect(result.audioUrl).toBeNull();
      });

      test("Should return a signed audioUrl when enabled and recording exists", async () => {
        await setUSNEAudioPlayback(true);
        await testPrismaClient.meeting.update({
          where: { id: fakeActiveMeeting.id },
          data: { finalRecordingGCSPath: "meeting-1/final.m4a" },
        });
        vi.spyOn(
          meetingsTasks,
          "getSignedUrlForRecording",
        ).mockResolvedValueOnce("https://signed.example.com/audio.m4a");

        const result = await testTRPCClient.v1.meeting.getDetails.query({
          meetingId: fakeActiveMeeting.id,
        });

        expect(result.audioUrl).toBe("https://signed.example.com/audio.m4a");
      });
    });

    test("Should reflect the latest NoteApproval per section tied to the active notetakingPipelineRunId", async () => {
      const currentPipelineRunId = "notes-run-current";
      const oldPipelineRunId = "notes-run-old";

      await testPrismaClient.meeting.update({
        where: { id: fakeActiveMeeting.id },
        data: { notetakingPipelineRunId: currentPipelineRunId },
      });

      // Stale approval against a prior run; should be ignored.
      await testPrismaClient.noteApproval.create({
        data: {
          meetingId: fakeActiveMeeting.id,
          approverEmail: fakeStaff[0].email,
          section: NoteSection.CASE_NOTE,
          value: ApprovalValue.APPROVED,
          pipelineRunId: oldPipelineRunId,
        },
      });

      // CASE_NOTE: APPROVED then UNAPPROVED, so not approved.
      await testPrismaClient.noteApproval.create({
        data: {
          meetingId: fakeActiveMeeting.id,
          approverEmail: fakeStaff[0].email,
          section: NoteSection.CASE_NOTE,
          value: ApprovalValue.APPROVED,
          pipelineRunId: currentPipelineRunId,
        },
      });
      await testPrismaClient.noteApproval.create({
        data: {
          meetingId: fakeActiveMeeting.id,
          approverEmail: fakeStaff[0].email,
          section: NoteSection.CASE_NOTE,
          value: ApprovalValue.UNAPPROVED,
          pipelineRunId: currentPipelineRunId,
        },
      });

      // ACTION_ITEMS: approved.
      await testPrismaClient.noteApproval.create({
        data: {
          meetingId: fakeActiveMeeting.id,
          approverEmail: fakeStaff[0].email,
          section: NoteSection.ACTION_ITEMS,
          value: ApprovalValue.APPROVED,
          pipelineRunId: currentPipelineRunId,
        },
      });

      const result = await testTRPCClient.v1.meeting.getDetails.query({
        meetingId: fakeActiveMeeting.id,
      });

      expect(result.notetakingPipelineRunId).toBe(currentPipelineRunId);
      expect(result.approvals).toEqual({
        caseNote: {
          isApproved: false,
          approverEmail: fakeStaff[0].email,
          approvedAt: expect.any(Date),
        },
        actionItems: {
          isApproved: true,
          approverEmail: fakeStaff[0].email,
          approvedAt: expect.any(Date),
        },
      });
    });

    test("Should return approvals: all false when notetakingPipelineRunId is null", async () => {
      // Even if there are stray NoteApproval rows from prior runs, none of
      // them should count when the meeting has no active pipeline run.
      await testPrismaClient.noteApproval.create({
        data: {
          meetingId: fakeActiveMeeting.id,
          approverEmail: fakeStaff[0].email,
          section: NoteSection.CASE_NOTE,
          value: ApprovalValue.APPROVED,
          pipelineRunId: "some-old-run",
        },
      });

      const result = await testTRPCClient.v1.meeting.getDetails.query({
        meetingId: fakeActiveMeeting.id,
      });

      expect(result.approvals).toEqual({
        caseNote: { isApproved: false, approverEmail: null, approvedAt: null },
        actionItems: {
          isApproved: false,
          approverEmail: null,
          approvedAt: null,
        },
      });
    });

    describe("llmajGrades", () => {
      const runId = "notes-run-current";
      const evaluatedAt = new Date("2026-10-01T00:00:00Z");

      type Grade = "GOOD" | "PARTIAL" | "BAD";

      const textScore = (grade: Grade) => ({
        rationale: "",
        grade,
        hallucinations: [],
        omissions: [],
      });

      async function evaluate(
        pipelineRunId: string,
        grades: { caseNote: Grade; actionItems: Grade; overall: Grade },
        createdAt = evaluatedAt,
      ) {
        await testPrismaClient.notetakingPipelineRun.upsert({
          where: { id: pipelineRunId },
          create: {
            id: pipelineRunId,
            meetingId: fakeActiveMeeting.id,
            personPseudonymizedId: "person-pid-1",
            status: NotetakingPipelineStatus.SUCCESS,
          },
          update: {},
        });
        await testPrismaClient.notetakingEvaluationRun.create({
          data: {
            pipelineRunId,
            evaluatorVersion: "v1",
            createdAt,
            scores: {
              transcriptComparison: null,
              caseNote: textScore(grades.caseNote),
              actionItems: textScore(grades.actionItems),
              overall: textScore(grades.overall),
            },
          },
        });
      }

      async function getGrades() {
        const result = await testTRPCClient.v1.meeting.getDetails.query({
          meetingId: fakeActiveMeeting.id,
        });
        return result.llmajGrades;
      }

      beforeEach(async () => {
        await testPrismaClient.meeting.update({
          where: { id: fakeActiveMeeting.id },
          data: { notetakingPipelineRunId: runId },
        });
      });

      test("Should be null until the active run is evaluated", async () => {
        await evaluate("notes-run-old", {
          caseNote: "BAD",
          actionItems: "BAD",
          overall: "BAD",
        });

        expect(await getGrades()).toBeNull();
      });

      test("Should return the newest evaluation of the active run", async () => {
        await evaluate(
          runId,
          { caseNote: "GOOD", actionItems: "GOOD", overall: "GOOD" },
          new Date("2026-09-01T00:00:00Z"),
        );
        await evaluate(runId, {
          caseNote: "BAD",
          actionItems: "PARTIAL",
          overall: "BAD",
        });

        expect(await getGrades()).toEqual({
          caseNote: "BAD",
          actionItems: "PARTIAL",
          overall: "BAD",
        });
      });
    });
  });

  describe("createSignedUrlForRecording", () => {
    test("Should throw error if meeting does not exist", async () => {
      await expect(
        testTRPCClient.v1.meeting.createSignedUrlForRecording.mutate({
          meetingId: "non-existent-meeting-id",
          contentType: AUDIO_FORMATS.m4a.contentType,
          fileExtension: AUDIO_FORMATS.m4a.extension,
        }),
      ).rejects.toMatchObject({
        message: "Meeting with that id was not found",
        data: { code: "NOT_FOUND" },
      });
    });

    test("Returns a signed URL for the meeting recording", async () => {
      const result =
        await testTRPCClient.v1.meeting.createSignedUrlForRecording.mutate({
          meetingId: fakeActiveMeeting.id,
          contentType: AUDIO_FORMATS.m4a.contentType,
          fileExtension: AUDIO_FORMATS.m4a.extension,
        });

      expect(result).toEqual(
        "storage.googleapis.com/test-audio-bucket/meeting-1/1.m4a",
      );
    });

    test("Should throw FORBIDDEN when the caller does not own the meeting", async () => {
      // fakeMeetingStaff1 is owned by fakeStaff[1]; the test client
      // authenticates as fakeStaff[0].
      await expect(
        testTRPCClient.v1.meeting.createSignedUrlForRecording.mutate({
          meetingId: fakeMeetingStaff1.id,
          contentType: AUDIO_FORMATS.m4a.contentType,
          fileExtension: AUDIO_FORMATS.m4a.extension,
        }),
      ).rejects.toMatchObject({
        data: { code: "FORBIDDEN" },
      });
    });

    test("Should reject a file extension that isn't a known audio format", async () => {
      await expect(
        testTRPCClient.v1.meeting.createSignedUrlForRecording.mutate({
          meetingId: fakeActiveMeeting.id,
          contentType: AUDIO_FORMATS.m4a.contentType,
          fileExtension: "../other-meeting/x",
        }),
      ).rejects.toMatchObject({ data: { code: "BAD_REQUEST" } });
    });
  });

  describe("deleteRecordings", () => {
    test("Should throw FORBIDDEN when the user did not create the meeting, and not delete the recordings", async () => {
      // fakeMeetingStaff1 is owned by fakeStaff[1]; test client authenticates
      // as fakeStaff[0].
      const deleteRecordingFilesSpy = vi
        .spyOn(meetingsTasks, "deleteRecordingFiles")
        .mockResolvedValueOnce();

      await expect(
        testTRPCClient.v1.meeting.deleteRecordings.mutate({
          meetingId: fakeMeetingStaff1.id,
        }),
      ).rejects.toMatchObject({
        data: { code: "FORBIDDEN" },
      });

      expect(deleteRecordingFilesSpy).not.toHaveBeenCalled();
    });

    test("Should delete the recordings when the caller owns the meeting", async () => {
      const deleteRecordingFilesSpy = vi
        .spyOn(meetingsTasks, "deleteRecordingFiles")
        .mockResolvedValueOnce();

      await testTRPCClient.v1.meeting.deleteRecordings.mutate({
        meetingId: fakeActiveMeeting.id,
      });

      expect(deleteRecordingFilesSpy).toHaveBeenCalledWith(
        fakeActiveMeeting.recordingsGCSBucket,
        `${fakeActiveMeeting.recordingsFolderPath}/`,
      );
    });
  });

  describe("discardMeeting", () => {
    test("Should succeed if meeting does not exist", async () => {
      await expect(
        testTRPCClient.v1.meeting.discardMeeting.mutate({
          meetingId: "non-existent-meeting-id",
        }),
      ).resolves.not.toThrow();
    });

    test("Should delete meeting if it exists", async () => {
      await testTRPCClient.v1.meeting.discardMeeting.mutate({
        meetingId: fakeActiveMeeting.id,
      });

      const meetingsInDb = await testPrismaClient.meeting.findMany({
        where: { id: fakeActiveMeeting.id },
      });

      expect(meetingsInDb).toEqual([]);
    });
  });

  describe("updateNotes", () => {
    test("Should throw error if meeting does not exist", async () => {
      await expect(
        testTRPCClient.v1.meeting.updateNotes.mutate({
          meetingId: "non-existent-meeting-id",
          userNotepadNotes: "These are some notes",
        }),
      ).rejects.toMatchObject({
        message: "Meeting with that id was not found",
        data: { code: "NOT_FOUND" },
      });
    });

    test("Should update notes if meeting exists", async () => {
      await testTRPCClient.v1.meeting.updateNotes.mutate({
        meetingId: fakeActiveMeeting.id,
        userNotepadNotes: "These are some notes",
      });

      const updatedMeeting = await testPrismaClient.meeting.findUnique({
        where: { id: fakeActiveMeeting.id },
      });

      expect(updatedMeeting).toEqual(
        expect.objectContaining({
          userNotepadNotes: "These are some notes",
        }),
      );
    });

    test("Should update all fields including actionItems", async () => {
      await testTRPCClient.v1.meeting.updateNotes.mutate({
        meetingId: fakeActiveMeeting.id,
        userNotepadNotes: "Updated notes",
        actionItems: ["New action item", "Another action"],
        caseNote: "Updated case note",
      });

      const updatedMeeting = await testPrismaClient.meeting.findUnique({
        where: { id: fakeActiveMeeting.id },
      });

      expect(updatedMeeting).toEqual(
        expect.objectContaining({
          userNotepadNotes: "Updated notes",
          actionItems: ["New action item", "Another action"],
          caseNote: "Updated case note",
        }),
      );
    });

    test("Should update only the specified field and leave other note fields unchanged", async () => {
      // Update only actionItems
      await testTRPCClient.v1.meeting.updateNotes.mutate({
        meetingId: fakeActiveMeeting.id,
        actionItems: ["1. New action item only"],
      });

      const updatedMeeting = await testPrismaClient.meeting.findUnique({
        where: { id: fakeActiveMeeting.id },
      });

      // actionItems should be updated
      expect(updatedMeeting?.actionItems).toEqual(["1. New action item only"]);

      // Other fields should remain unchanged from their original values
      expect(updatedMeeting?.userNotepadNotes).toEqual(
        fakeActiveMeeting.userNotepadNotes,
      );
      expect(updatedMeeting?.caseNote).toEqual(fakeActiveMeeting.caseNote);
    });

    test("Should set the matching *EditedAt only for fields that are included", async () => {
      await testTRPCClient.v1.meeting.updateNotes.mutate({
        meetingId: fakeActiveMeeting.id,
        caseNote: "Edited case note",
      });

      const after = await testPrismaClient.meeting.findUnique({
        where: { id: fakeActiveMeeting.id },
      });

      expect(after?.caseNoteEditedAt).toBeInstanceOf(Date);
      expect(after?.actionItemsEditedAt).toBeNull();
    });

    test("Should not change *EditedAt when the field is omitted, even if other fields are updated", async () => {
      // Seed a known caseNoteEditedAt, then update only actionItems.
      const seededEditedAt = new Date("2026-05-01T00:00:00.000Z");
      await testPrismaClient.meeting.update({
        where: { id: fakeActiveMeeting.id },
        data: { caseNoteEditedAt: seededEditedAt },
      });

      await testTRPCClient.v1.meeting.updateNotes.mutate({
        meetingId: fakeActiveMeeting.id,
        actionItems: ["x"],
      });

      const after = await testPrismaClient.meeting.findUnique({
        where: { id: fakeActiveMeeting.id },
      });

      expect(after?.caseNoteEditedAt).toEqual(seededEditedAt);
      expect(after?.actionItemsEditedAt).toBeInstanceOf(Date);
    });

    test("Should throw FORBIDDEN when the user did not create the meeting", async () => {
      // fakeMeetingStaff1 is owned by fakeStaff[1]; client authenticates as fakeStaff[0].
      await expect(
        testTRPCClient.v1.meeting.updateNotes.mutate({
          meetingId: fakeMeetingStaff1.id,
          caseNote: "Should not be written",
        }),
      ).rejects.toMatchObject({
        data: { code: "FORBIDDEN" },
      });

      const after = await testPrismaClient.meeting.findUnique({
        where: { id: fakeMeetingStaff1.id },
      });
      expect(after?.caseNote).not.toEqual("Should not be written");
    });
  });

  describe("voteFeedback", () => {
    beforeEach(async () => {
      await setUSNEStaffFeedback(true);
    });

    test("Should throw FORBIDDEN when staffFeedbackEnabled is false for the agency", async () => {
      await setUSNEStaffFeedback(false);

      await expect(
        testTRPCClient.v1.meeting.submitOutputVote.mutate({
          meetingId: fakeActiveMeeting.id,
          vote: OutputVoteValue.UP,
          tab: OutputVoteTab.STAFF_FEEDBACK,
        }),
      ).rejects.toMatchObject({
        message: "Staff feedback is not enabled for this agency",
        data: { code: "FORBIDDEN" },
      });

      const votes = await testPrismaClient.outputVote.findMany({
        where: { meetingId: fakeActiveMeeting.id },
      });
      expect(votes).toHaveLength(0);
    });

    test("Should throw NOT_FOUND when the meeting does not exist", async () => {
      await expect(
        testTRPCClient.v1.meeting.submitOutputVote.mutate({
          meetingId: "non-existent-meeting-id",
          vote: OutputVoteValue.UP,
          tab: OutputVoteTab.STAFF_FEEDBACK,
        }),
      ).rejects.toMatchObject({
        message: "Meeting with that id was not found",
        data: { code: "NOT_FOUND" },
      });
    });

    test("Should reject voting when no staff feedback has been generated yet", async () => {
      await expect(
        testTRPCClient.v1.meeting.submitOutputVote.mutate({
          meetingId: fakeActiveMeeting.id,
          vote: OutputVoteValue.UP,
          tab: OutputVoteTab.STAFF_FEEDBACK,
        }),
      ).rejects.toMatchObject({
        data: { code: "PRECONDITION_FAILED" },
      });

      const votes = await testPrismaClient.outputVote.findMany({
        where: { meetingId: fakeActiveMeeting.id },
      });
      expect(votes).toHaveLength(0);
    });

    test("Should throw FORBIDDEN when the user did not create the meeting", async () => {
      // fakeMeetingStaff1 was created by fakeStaff[1], but the test client
      // authenticates as fakeStaff[0].
      await testPrismaClient.meeting.update({
        where: { id: fakeMeetingStaff1.id },
        data: {
          staffFeedback: {
            whatYouDidWell: [],
            growthOpportunities: [],
          },
          staffFeedbackGeneratedAt: new Date("2026-04-01T00:00:00.000Z"),
        },
      });

      await expect(
        testTRPCClient.v1.meeting.submitOutputVote.mutate({
          meetingId: fakeMeetingStaff1.id,
          vote: OutputVoteValue.UP,
          tab: OutputVoteTab.STAFF_FEEDBACK,
        }),
      ).rejects.toMatchObject({
        data: { code: "FORBIDDEN" },
      });

      const votes = await testPrismaClient.outputVote.findMany({
        where: { meetingId: fakeMeetingStaff1.id },
      });
      expect(votes).toHaveLength(0);
    });

    test("Should append a row on every call (history-preserving)", async () => {
      const pipelineRunId = "pipeline-run-xyz";
      await testPrismaClient.meeting.update({
        where: { id: fakeActiveMeeting.id },
        data: {
          staffFeedback: {
            whatYouDidWell: [],
            growthOpportunities: [],
          },
          staffFeedbackGeneratedAt: new Date("2026-04-01T00:00:00.000Z"),
          outputsPipelineRunId: pipelineRunId,
        },
      });

      await testTRPCClient.v1.meeting.submitOutputVote.mutate({
        meetingId: fakeActiveMeeting.id,
        vote: OutputVoteValue.UP,
        tab: OutputVoteTab.STAFF_FEEDBACK,
      });
      await testTRPCClient.v1.meeting.submitOutputVote.mutate({
        meetingId: fakeActiveMeeting.id,
        vote: OutputVoteValue.DOWN,
        tab: OutputVoteTab.STAFF_FEEDBACK,
      });
      await testTRPCClient.v1.meeting.submitOutputVote.mutate({
        meetingId: fakeActiveMeeting.id,
        vote: OutputVoteValue.UP,
        tab: OutputVoteTab.STAFF_FEEDBACK,
      });

      const votes = await testPrismaClient.outputVote.findMany({
        where: { meetingId: fakeActiveMeeting.id },
        orderBy: { createdAt: "asc" },
      });

      expect(votes).toHaveLength(3);
      expect(votes.map((v) => v.vote)).toEqual([
        OutputVoteValue.UP,
        OutputVoteValue.DOWN,
        OutputVoteValue.UP,
      ]);
      expect(
        votes.every(
          (v) =>
            v.voterEmail === fakeStaff[0].email &&
            v.pipelineRunId === pipelineRunId,
        ),
      ).toBe(true);
    });
  });

  describe("submitOutputVoteMessage", () => {
    const pipelineRunId = "pipeline-run-feedback";

    beforeEach(async () => {
      await setUSNEStaffFeedback(true);
    });

    test("Should throw FORBIDDEN when staffFeedbackEnabled is false for the agency", async () => {
      await setUSNEStaffFeedback(false);

      await expect(
        testTRPCClient.v1.meeting.submitOutputVoteMessage.mutate({
          meetingId: fakeActiveMeeting.id,
          tab: OutputVoteTab.STAFF_FEEDBACK,
          message: "Great feedback!",
        }),
      ).rejects.toMatchObject({
        message: "Staff feedback is not enabled for this agency",
        data: { code: "FORBIDDEN" },
      });
    });

    test("Should throw NOT_FOUND when the meeting does not exist", async () => {
      await expect(
        testTRPCClient.v1.meeting.submitOutputVoteMessage.mutate({
          meetingId: "non-existent-meeting-id",
          tab: OutputVoteTab.STAFF_FEEDBACK,
          message: "Great feedback!",
        }),
      ).rejects.toMatchObject({
        message: "Meeting with that id was not found",
        data: { code: "NOT_FOUND" },
      });
    });

    test("Should throw FORBIDDEN when the user did not create the meeting", async () => {
      await expect(
        testTRPCClient.v1.meeting.submitOutputVoteMessage.mutate({
          meetingId: fakeMeetingStaff1.id,
          tab: OutputVoteTab.STAFF_FEEDBACK,
          message: "Great feedback!",
        }),
      ).rejects.toMatchObject({
        data: { code: "FORBIDDEN" },
      });
    });

    test("Should throw PRECONDITION_FAILED when no vote has been cast", async () => {
      await testPrismaClient.meeting.update({
        where: { id: fakeActiveMeeting.id },
        data: { outputsPipelineRunId: pipelineRunId },
      });

      await expect(
        testTRPCClient.v1.meeting.submitOutputVoteMessage.mutate({
          meetingId: fakeActiveMeeting.id,
          tab: OutputVoteTab.STAFF_FEEDBACK,
          message: "Great feedback!",
        }),
      ).rejects.toMatchObject({
        message:
          "Cannot submit a feedback message without casting a vote first",
        data: { code: "PRECONDITION_FAILED" },
      });
    });

    test("Should throw PRECONDITION_FAILED when the meeting has no feedback pipeline run", async () => {
      await testPrismaClient.meeting.update({
        where: { id: fakeActiveMeeting.id },
        data: { outputsPipelineRunId: null },
      });
      await testPrismaClient.outputVote.create({
        data: {
          meetingId: fakeActiveMeeting.id,
          voterEmail: fakeStaff[0].email,
          vote: OutputVoteValue.UP,
          tab: OutputVoteTab.STAFF_FEEDBACK,
          pipelineRunId,
        },
      });

      await expect(
        testTRPCClient.v1.meeting.submitOutputVoteMessage.mutate({
          meetingId: fakeActiveMeeting.id,
          tab: OutputVoteTab.STAFF_FEEDBACK,
          message: "Great feedback!",
        }),
      ).rejects.toMatchObject({
        data: { code: "PRECONDITION_FAILED" },
      });
    });

    test("Should throw PRECONDITION_FAILED when the only vote is against an older feedback version", async () => {
      await testPrismaClient.meeting.update({
        where: { id: fakeActiveMeeting.id },
        data: { outputsPipelineRunId: pipelineRunId },
      });
      await testPrismaClient.outputVote.create({
        data: {
          meetingId: fakeActiveMeeting.id,
          voterEmail: fakeStaff[0].email,
          vote: OutputVoteValue.UP,
          tab: OutputVoteTab.STAFF_FEEDBACK,
          pipelineRunId: "pipeline-run-old",
        },
      });

      await expect(
        testTRPCClient.v1.meeting.submitOutputVoteMessage.mutate({
          meetingId: fakeActiveMeeting.id,
          tab: OutputVoteTab.STAFF_FEEDBACK,
          message: "Great feedback!",
        }),
      ).rejects.toMatchObject({
        data: { code: "PRECONDITION_FAILED" },
      });
    });

    test("Should attach the message to the vote for the current feedback version", async () => {
      await testPrismaClient.meeting.update({
        where: { id: fakeActiveMeeting.id },
        data: { outputsPipelineRunId: pipelineRunId },
      });

      await testTRPCClient.v1.meeting.submitOutputVote.mutate({
        meetingId: fakeActiveMeeting.id,
        vote: OutputVoteValue.UP,
        tab: OutputVoteTab.STAFF_FEEDBACK,
      });

      await testTRPCClient.v1.meeting.submitOutputVoteMessage.mutate({
        meetingId: fakeActiveMeeting.id,
        tab: OutputVoteTab.STAFF_FEEDBACK,
        message: "The housing suggestion was spot on.",
      });

      const votes = await testPrismaClient.outputVote.findMany({
        where: { meetingId: fakeActiveMeeting.id },
      });
      expect(votes).toHaveLength(1);
      expect(votes[0]).toMatchObject({
        vote: OutputVoteValue.UP,
        tab: OutputVoteTab.STAFF_FEEDBACK,
        pipelineRunId,
        message: "The housing suggestion was spot on.",
      });
    });

    test("Should only attach the message to the most recent matching vote", async () => {
      await testPrismaClient.meeting.update({
        where: { id: fakeActiveMeeting.id },
        data: { outputsPipelineRunId: pipelineRunId },
      });

      const olderVote = await testPrismaClient.outputVote.create({
        data: {
          meetingId: fakeActiveMeeting.id,
          voterEmail: fakeStaff[0].email,
          vote: OutputVoteValue.UP,
          tab: OutputVoteTab.STAFF_FEEDBACK,
          pipelineRunId,
          createdAt: new Date("2026-04-01T00:00:00.000Z"),
        },
      });
      const newerVote = await testPrismaClient.outputVote.create({
        data: {
          meetingId: fakeActiveMeeting.id,
          voterEmail: fakeStaff[0].email,
          vote: OutputVoteValue.DOWN,
          tab: OutputVoteTab.STAFF_FEEDBACK,
          pipelineRunId,
          createdAt: new Date("2026-04-02T00:00:00.000Z"),
        },
      });

      await testTRPCClient.v1.meeting.submitOutputVoteMessage.mutate({
        meetingId: fakeActiveMeeting.id,
        tab: OutputVoteTab.STAFF_FEEDBACK,
        message: "Latest thoughts.",
      });

      const updatedOlder = await testPrismaClient.outputVote.findUnique({
        where: { id: olderVote.id },
      });
      const updatedNewer = await testPrismaClient.outputVote.findUnique({
        where: { id: newerVote.id },
      });
      expect(updatedOlder?.message).toBeNull();
      expect(updatedNewer?.message).toBe("Latest thoughts.");
    });

    test("Should match the vote for the requested tab only", async () => {
      await testPrismaClient.meeting.update({
        where: { id: fakeActiveMeeting.id },
        data: { outputsPipelineRunId: pipelineRunId },
      });

      await testPrismaClient.outputVote.create({
        data: {
          meetingId: fakeActiveMeeting.id,
          voterEmail: fakeStaff[0].email,
          vote: OutputVoteValue.UP,
          tab: OutputVoteTab.ACTION_ITEMS,
          pipelineRunId,
        },
      });

      await expect(
        testTRPCClient.v1.meeting.submitOutputVoteMessage.mutate({
          meetingId: fakeActiveMeeting.id,
          tab: OutputVoteTab.STAFF_FEEDBACK,
          message: "Great feedback!",
        }),
      ).rejects.toMatchObject({
        data: { code: "PRECONDITION_FAILED" },
      });
    });
  });

  describe("endMeeting", () => {
    beforeAll(() => {
      // // tell vitest we use mocked time
      vi.useFakeTimers();
      vi.setSystemTime(FAKE_DATE);
    });

    afterAll(() => {
      // restoring date after the tests are complete
      vi.useRealTimers();
    });

    test("Should throw error if meeting does not exist", async () => {
      await expect(
        testTRPCClient.v1.meeting.endMeeting.mutate({
          meetingId: "non-existent-meeting-id",
          userNotepadNotes: "These are some notes",
        }),
      ).rejects.toMatchObject({
        message: "Meeting with that id was not found",
        data: { code: "NOT_FOUND" },
      });
    });

    test("Should throw FORBIDDEN when the user did not create the meeting", async () => {
      // fakeMeetingStaff1 is owned by fakeStaff[1]; client authenticates as fakeStaff[0].
      await expect(
        testTRPCClient.v1.meeting.endMeeting.mutate({
          meetingId: fakeMeetingStaff1.id,
          startTime: new Date("2020-01-01T00:00:00.000Z"),
          endTime: new Date("2020-01-01T01:00:00.000Z"),
          userNotepadNotes: "Should not be written",
        }),
      ).rejects.toMatchObject({
        data: { code: "FORBIDDEN" },
      });

      const after = await testPrismaClient.meeting.findUnique({
        where: { id: fakeMeetingStaff1.id },
      });
      expect(after?.startTime).toEqual(fakeMeetingStaff1.startTime);
      expect(after?.endTime).toBeNull();
      expect(after?.userNotepadNotes).toEqual(
        fakeMeetingStaff1.userNotepadNotes,
      );
    });

    test("Should set meeting end time but set a transcription error if there is a cloud task error", async () => {
      mockCloudTasksClient.createTask.mockRejectedValueOnce(new Error());

      await testTRPCClient.v1.meeting.endMeeting.mutate({
        meetingId: fakeActiveMeeting.id,
        userNotepadNotes: "These are some notes",
        endTime: FAKE_DATE,
      });

      const updatedMeeting = await testPrismaClient.meeting.findUnique({
        where: { id: fakeActiveMeeting.id },
      });

      // Check that end date and post processing status were updated
      expect(updatedMeeting).toEqual(
        expect.objectContaining({
          endTime: FAKE_DATE,
          userNotepadNotes: "These are some notes",
          postMeetingProcessingStatus:
            PostMeetingProcessingStatus.TRANSCRIPTION_ERROR,
        }),
      );

      // The error should still be reported to Sentry
      expect(testkit.reports()).toHaveLength(1);
    });

    test("Should set meeting end time and queue transcription", async () => {
      await testTRPCClient.v1.meeting.endMeeting.mutate({
        meetingId: fakeActiveMeeting.id,
        userNotepadNotes: "These are some notes",
        endTime: FAKE_DATE,
      });

      const updatedMeeting = await testPrismaClient.meeting.findUnique({
        where: { id: fakeActiveMeeting.id },
      });

      // Check that end date and post processing status were updated
      expect(updatedMeeting).toEqual(
        expect.objectContaining({
          endTime: FAKE_DATE,
          userNotepadNotes: "These are some notes",
          postMeetingProcessingStatus:
            PostMeetingProcessingStatus.TRANSCRIPTION_QUEUED,
        }),
      );

      expect(mockCloudTasksClient.createTask).toHaveBeenCalledWith(
        expect.objectContaining({
          parent:
            "projects/test-project/locations/us-central1/queues/transcription-task-queue",
          task: {
            httpRequest: {
              headers: {
                "Content-Type": "application/json",
                "sentry-trace": expect.any(String),
                baggage: expect.any(String),
              },
              body: Buffer.from(
                JSON.stringify({
                  stateCode: "US_NE",
                  meetingId: fakeActiveMeeting.id,
                }),
              ),
              httpMethod: "POST",
              url: "https://test-server.app/transcribe-audio",
              oidcToken: {
                serviceAccountEmail:
                  "test-service-account-email@recidiviz-test.org",
              },
            },
          },
        }),
      );
    });

    test("Should store the duration the app reports", async () => {
      await testTRPCClient.v1.meeting.endMeeting.mutate({
        meetingId: fakeActiveMeeting.id,
        endTime: FAKE_DATE,
        durationMs: 1834000,
      });

      const updatedMeeting = await testPrismaClient.meeting.findUnique({
        where: { id: fakeActiveMeeting.id },
      });
      expect(updatedMeeting?.durationMs).toBe(1834000);
    });

    test("Should leave a stored duration alone when the app does not send one", async () => {
      await testPrismaClient.meeting.update({
        where: { id: fakeActiveMeeting.id },
        data: { durationMs: 1834000 },
      });

      await testTRPCClient.v1.meeting.endMeeting.mutate({
        meetingId: fakeActiveMeeting.id,
        endTime: FAKE_DATE,
      });

      const updatedMeeting = await testPrismaClient.meeting.findUnique({
        where: { id: fakeActiveMeeting.id },
      });
      expect(updatedMeeting?.durationMs).toBe(1834000);
    });

    test.each([0, -1000, 1834512.6])(
      "Should reject a duration of %s",
      async (durationMs) => {
        await expect(
          testTRPCClient.v1.meeting.endMeeting.mutate({
            meetingId: fakeActiveMeeting.id,
            endTime: FAKE_DATE,
            durationMs,
          }),
        ).rejects.toMatchObject({ data: { code: "BAD_REQUEST" } });
      },
    );
  });

  describe("approveSection", () => {
    test("Should throw NOT_FOUND when the meeting does not exist", async () => {
      await expect(
        testTRPCClient.v1.meeting.approveSection.mutate({
          meetingId: "non-existent-meeting-id",
          section: NoteSection.CASE_NOTE,
          value: ApprovalValue.APPROVED,
        }),
      ).rejects.toMatchObject({
        message: "Meeting with that id was not found",
        data: { code: "NOT_FOUND" },
      });
    });

    test("Should throw PRECONDITION_FAILED when no notes have been generated", async () => {
      // fakeActiveMeeting starts with notetakingPipelineRunId: null.
      await expect(
        testTRPCClient.v1.meeting.approveSection.mutate({
          meetingId: fakeActiveMeeting.id,
          section: NoteSection.CASE_NOTE,
          value: ApprovalValue.APPROVED,
        }),
      ).rejects.toMatchObject({
        data: { code: "PRECONDITION_FAILED" },
      });
    });

    test("Should throw FORBIDDEN when the user did not create the meeting", async () => {
      // fakeMeetingStaff1 is owned by fakeStaff[1]; test client authenticates
      // as fakeStaff[0].
      await testPrismaClient.meeting.update({
        where: { id: fakeMeetingStaff1.id },
        data: { notetakingPipelineRunId: "some-pipeline-run" },
      });

      await expect(
        testTRPCClient.v1.meeting.approveSection.mutate({
          meetingId: fakeMeetingStaff1.id,
          section: NoteSection.CASE_NOTE,
          value: ApprovalValue.APPROVED,
        }),
      ).rejects.toMatchObject({
        data: { code: "FORBIDDEN" },
      });

      const approvals = await testPrismaClient.noteApproval.findMany({
        where: { meetingId: fakeMeetingStaff1.id },
      });
      expect(approvals).toHaveLength(0);
    });

    test("Should append a row on every call (history-preserving)", async () => {
      const pipelineRunId = "notes-run-history";
      await testPrismaClient.meeting.update({
        where: { id: fakeActiveMeeting.id },
        data: { notetakingPipelineRunId: pipelineRunId },
      });

      await testTRPCClient.v1.meeting.approveSection.mutate({
        meetingId: fakeActiveMeeting.id,
        section: NoteSection.CASE_NOTE,
        value: ApprovalValue.APPROVED,
      });
      await testTRPCClient.v1.meeting.approveSection.mutate({
        meetingId: fakeActiveMeeting.id,
        section: NoteSection.CASE_NOTE,
        value: ApprovalValue.UNAPPROVED,
      });
      await testTRPCClient.v1.meeting.approveSection.mutate({
        meetingId: fakeActiveMeeting.id,
        section: NoteSection.CASE_NOTE,
        value: ApprovalValue.APPROVED,
      });

      const rows = await testPrismaClient.noteApproval.findMany({
        where: { meetingId: fakeActiveMeeting.id },
        orderBy: { createdAt: "asc" },
      });

      expect(rows).toHaveLength(3);
      expect(rows.map((r) => r.value)).toEqual([
        ApprovalValue.APPROVED,
        ApprovalValue.UNAPPROVED,
        ApprovalValue.APPROVED,
      ]);
      expect(
        rows.every(
          (r) =>
            r.approverEmail === fakeStaff[0].email &&
            r.pipelineRunId === pipelineRunId &&
            r.section === NoteSection.CASE_NOTE,
        ),
      ).toBe(true);
    });
  });

  describe("createActionItem", () => {
    test("Should throw NOT_FOUND when the meeting does not exist", async () => {
      await expect(
        testTRPCClient.v1.meeting.createActionItem.mutate({
          meetingId: "non-existent-meeting-id",
          task: "Follow up with client",
          assignee: "Staff",
        }),
      ).rejects.toMatchObject({
        message: "Meeting with that id was not found",
        data: { code: "NOT_FOUND" },
      });
    });

    test("Should throw FORBIDDEN when the caller does not own the meeting", async () => {
      await expect(
        testTRPCClient.v1.meeting.createActionItem.mutate({
          meetingId: fakeMeetingStaff1.id,
          task: "Follow up with client",
          assignee: "Staff",
        }),
      ).rejects.toMatchObject({
        data: { code: "FORBIDDEN" },
      });

      const items = await testPrismaClient.meetingActionItem.findMany({
        where: { meetingId: fakeMeetingStaff1.id },
      });
      expect(items).toHaveLength(0);
    });

    test("Should create and return the action item", async () => {
      const result = await testTRPCClient.v1.meeting.createActionItem.mutate({
        meetingId: fakeActiveMeeting.id,
        task: "Schedule follow-up appointment",
        assignee: fakeStaff[0].email,
      });

      expect(result).toMatchObject({
        assignee: fakeStaff[0].email,
        completed: false,
        deleted: false,
        editedTask: null,
        generatedTask: "Schedule follow-up appointment",
        context: null,
        evidenceQuotes: [],
      });
      expect(result.id).toBeDefined();
      expect(await getActionItemsEditedAt(fakeActiveMeeting.id)).toBeInstanceOf(
        Date,
      );
    });

    test("User-created items appear in getDetails even when a notetakingPipelineRunId is set", async () => {
      await testPrismaClient.meeting.update({
        where: { id: fakeActiveMeeting.id },
        data: { notetakingPipelineRunId: "some-pipeline-run" },
      });

      await testTRPCClient.v1.meeting.createActionItem.mutate({
        meetingId: fakeActiveMeeting.id,
        task: "Schedule follow-up appointment",
        assignee: fakeStaff[0].email,
      });

      const details = await testTRPCClient.v1.meeting.getDetails.query({
        meetingId: fakeActiveMeeting.id,
      });

      expect(details.meetingActionItems).toHaveLength(1);
      expect(details.meetingActionItems[0]).toMatchObject({
        assignee: fakeStaff[0].email,
        generatedTask: "Schedule follow-up appointment",
        completed: false,
        deleted: false,
      });
    });
  });

  describe("updateActionItem", () => {
    test("Should throw NOT_FOUND when the action item does not exist", async () => {
      await expect(
        testTRPCClient.v1.meeting.updateActionItem.mutate({
          actionItemId: "non-existent-id",
          task: "Updated task text",
        }),
      ).rejects.toMatchObject({
        message: "Action item with that id was not found",
        data: { code: "NOT_FOUND" },
      });
    });

    test("Should throw FORBIDDEN when the caller does not own the parent meeting", async () => {
      const item = await testPrismaClient.meetingActionItem.create({
        data: {
          meetingId: fakeMeetingStaff1.id,
          assignee: "Staff",
          generatedTask: "Original task",
          completed: false,
          deleted: false,
          pipelineRunId: null,
        },
      });

      await expect(
        testTRPCClient.v1.meeting.updateActionItem.mutate({
          actionItemId: item.id,
          task: "Attempted edit",
        }),
      ).rejects.toMatchObject({
        data: { code: "FORBIDDEN" },
      });

      const unchanged = await testPrismaClient.meetingActionItem.findUnique({
        where: { id: item.id },
      });
      expect(unchanged?.editedTask).toBeNull();
    });

    test("Should set editedTask on the action item", async () => {
      const item = await testPrismaClient.meetingActionItem.create({
        data: {
          meetingId: fakeActiveMeeting.id,
          assignee: "Staff",
          generatedTask: "Original task",
          completed: false,
          deleted: false,
          pipelineRunId: null,
        },
      });

      const result = await testTRPCClient.v1.meeting.updateActionItem.mutate({
        actionItemId: item.id,
        task: "Edited task text",
      });

      expect(result).toMatchObject({
        id: item.id,
        editedTask: "Edited task text",
        generatedTask: "Original task",
      });
      expect(await getActionItemsEditedAt(fakeActiveMeeting.id)).toBeInstanceOf(
        Date,
      );
    });
  });

  describe("completeActionItem", () => {
    test("Should throw NOT_FOUND when the action item does not exist", async () => {
      await expect(
        testTRPCClient.v1.meeting.completeActionItem.mutate({
          actionItemId: "non-existent-id",
        }),
      ).rejects.toMatchObject({
        message: "Action item with that id was not found",
        data: { code: "NOT_FOUND" },
      });
    });

    test("Should throw FORBIDDEN when the caller does not own the parent meeting", async () => {
      const item = await testPrismaClient.meetingActionItem.create({
        data: {
          meetingId: fakeMeetingStaff1.id,
          assignee: "Staff",
          generatedTask: "Some task",
          completed: false,
          deleted: false,
          pipelineRunId: null,
        },
      });

      await expect(
        testTRPCClient.v1.meeting.completeActionItem.mutate({
          actionItemId: item.id,
        }),
      ).rejects.toMatchObject({
        data: { code: "FORBIDDEN" },
      });

      const unchanged = await testPrismaClient.meetingActionItem.findUnique({
        where: { id: item.id },
      });
      expect(unchanged?.completed).toBe(false);
    });

    test("Should toggle completed from false to true", async () => {
      const item = await testPrismaClient.meetingActionItem.create({
        data: {
          meetingId: fakeActiveMeeting.id,
          assignee: "Staff",
          generatedTask: "Some task",
          completed: false,
          deleted: false,
          pipelineRunId: null,
        },
      });

      const result = await testTRPCClient.v1.meeting.completeActionItem.mutate({
        actionItemId: item.id,
      });

      expect(result.completed).toBe(true);
      expect(await getActionItemsEditedAt(fakeActiveMeeting.id)).toBeNull();
    });

    test("Should toggle completed from true back to false", async () => {
      const item = await testPrismaClient.meetingActionItem.create({
        data: {
          meetingId: fakeActiveMeeting.id,
          assignee: "Staff",
          generatedTask: "Some task",
          completed: true,
          deleted: false,
          pipelineRunId: null,
        },
      });

      const result = await testTRPCClient.v1.meeting.completeActionItem.mutate({
        actionItemId: item.id,
      });

      expect(result.completed).toBe(false);
    });
  });

  describe("deleteActionItem", () => {
    test("Should throw NOT_FOUND when the action item does not exist", async () => {
      await expect(
        testTRPCClient.v1.meeting.deleteActionItem.mutate({
          actionItemId: "non-existent-id",
        }),
      ).rejects.toMatchObject({
        message: "Action item with that id was not found",
        data: { code: "NOT_FOUND" },
      });
    });

    test("Should throw FORBIDDEN when the caller does not own the parent meeting", async () => {
      const item = await testPrismaClient.meetingActionItem.create({
        data: {
          meetingId: fakeMeetingStaff1.id,
          assignee: "Staff",
          generatedTask: "Some task",
          completed: false,
          deleted: false,
          pipelineRunId: null,
        },
      });

      await expect(
        testTRPCClient.v1.meeting.deleteActionItem.mutate({
          actionItemId: item.id,
        }),
      ).rejects.toMatchObject({
        data: { code: "FORBIDDEN" },
      });

      const unchanged = await testPrismaClient.meetingActionItem.findUnique({
        where: { id: item.id },
      });
      expect(unchanged?.deleted).toBe(false);
    });

    test("Should soft-delete the item and set deletedAt", async () => {
      const item = await testPrismaClient.meetingActionItem.create({
        data: {
          meetingId: fakeActiveMeeting.id,
          assignee: "Staff",
          generatedTask: "Some task",
          completed: false,
          deleted: false,
          pipelineRunId: null,
        },
      });

      await testTRPCClient.v1.meeting.deleteActionItem.mutate({
        actionItemId: item.id,
      });

      const deleted = await testPrismaClient.meetingActionItem.findUnique({
        where: { id: item.id },
      });
      expect(deleted?.deleted).toBe(true);
      expect(deleted?.deletedAt).toBeInstanceOf(Date);
      expect(await getActionItemsEditedAt(fakeActiveMeeting.id)).toBeInstanceOf(
        Date,
      );
    });

    test("Deleted items are excluded from getDetails", async () => {
      const item = await testPrismaClient.meetingActionItem.create({
        data: {
          meetingId: fakeActiveMeeting.id,
          assignee: "Staff",
          generatedTask: "Some task",
          completed: false,
          deleted: false,
          pipelineRunId: null,
        },
      });

      await testTRPCClient.v1.meeting.deleteActionItem.mutate({
        actionItemId: item.id,
      });

      const details = await testTRPCClient.v1.meeting.getDetails.query({
        meetingId: fakeActiveMeeting.id,
      });

      expect(details.meetingActionItems.some((i) => i.id === item.id)).toBe(
        false,
      );
    });
  });
});
