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
  afterEach,
  beforeEach,
  describe,
  expect,
  type MockInstance,
  test,
  vi,
} from "vitest";

import { DEMO_SEED_STAFF_EMAIL } from "~@meetings/prisma";
import {
  NotetakingAgentType,
  NotetakingPipelineStatus,
  OutputVoteValue,
  PostMeetingProcessingStatus,
  Prisma,
  StateCode,
  TranscriptionProvider,
} from "~@meetings/prisma/client";
import * as meetingsTasks from "~@meetings/tasks";
import {
  initFastifyAndSetUser,
  testPrismaClient,
  testTRPCClient,
} from "~@meetings/trpc/test/setup";
import { fakeClients } from "~@meetings/trpc/test/setup/seed";
import { logger } from "~server-setup-plugin/logger";

const ADMIN_EMAIL = "demo-admin@example.com";
const DEMO_CLIENT_ID = BigInt(9001);

async function setUser(email: string, stateCode: "recidiviz" | "US_DEMO") {
  await initFastifyAndSetUser(
    {
      "https://dashboard.recidiviz.org/email_address": email,
      "https://dashboard.recidiviz.org/app_metadata": { stateCode },
    },
    { stateCode: StateCode.US_DEMO },
  );
}

async function createMeeting(
  id: string,
  overrides: Partial<Prisma.MeetingUncheckedCreateInput> = {},
) {
  return testPrismaClient.meeting.create({
    data: {
      id,
      staffEmail: ADMIN_EMAIL,
      startTime: new Date("2026-09-15T12:00:00Z"),
      recordingsGCSBucket: "test-bucket",
      recordingsFolderPath: `US_DEMO/${id}`,
      clientId: DEMO_CLIENT_ID,
      ...overrides,
    },
  });
}

function deleteMeeting(meetingId: string) {
  return testTRPCClient.v1.demoMeetings.delete.mutate({ meetingId });
}

describe("demoMeetings router", () => {
  let deleteRecordingFiles: MockInstance<
    typeof meetingsTasks.deleteRecordingFiles
  >;

  beforeEach(async () => {
    deleteRecordingFiles = vi
      .spyOn(meetingsTasks, "deleteRecordingFiles")
      .mockResolvedValue();
    await testPrismaClient.client.create({
      data: {
        ...fakeClients[0],
        stateCode: StateCode.US_DEMO,
        personId: DEMO_CLIENT_ID,
        stablePersonExternalId: "demo-client-ext-1",
        pseudonymizedId: "demo-client-pid-1",
      },
    });
    await setUser(ADMIN_EMAIL, "recidiviz");
  });

  afterEach(() => {
    deleteRecordingFiles.mockRestore();
  });

  test("deletes a demo meeting and everything stored for it", async () => {
    const meetingId = "demo-meeting-1";
    await createMeeting(meetingId, {
      caseNote: "a draft case note",
      finalRecordingGCSPath: `US_DEMO/${meetingId}/recording.m4a`,
    });
    await createMeeting("demo-meeting-other", {
      staffEmail: "other-admin@example.com",
    });
    await testPrismaClient.transcription.create({
      data: {
        meetingId,
        provider: TranscriptionProvider.ASSEMBLYAI,
        transcriptObject: {} as PrismaJson.TranscriptType,
        utterances: {
          create: {
            text: "synthetic utterance",
            speaker: "A",
            startTimeMs: 0,
            endTimeMs: 1000,
            confidence: 1,
          },
        },
      },
    });
    await testPrismaClient.meetingActionItem.create({
      data: {
        meetingId,
        assignee: "CLIENT",
        completed: false,
        deleted: false,
        generatedTask: "synthetic task",
      },
    });
    await testPrismaClient.notetakingPipelineRun.create({
      data: {
        id: "demo-run-1",
        meetingId,
        personPseudonymizedId: "demo-client-pid-1",
        status: NotetakingPipelineStatus.SUCCESS,
        agentExecutions: {
          create: {
            agentType: NotetakingAgentType.DRAFTING,
            outputData: {},
            validationResult: {},
          },
        },
        evaluationRuns: { create: { evaluatorVersion: "v1", scores: {} } },
      },
    });
    await testPrismaClient.outputVote.create({
      data: {
        meetingId,
        pipelineRunId: "demo-run-1",
        voterEmail: ADMIN_EMAIL,
        vote: OutputVoteValue.UP,
      },
    });
    const info = vi.spyOn(logger, "info");

    const listed = await testTRPCClient.v1.demoMeetings.list.query();
    expect(listed.map((m) => m.id).sort()).toEqual([
      meetingId,
      "demo-meeting-other",
    ]);

    await deleteMeeting(meetingId);

    const db = testPrismaClient;
    const byRun = { pipelineRunId: "demo-run-1" };
    expect(
      await Promise.all([
        db.meeting.count({ where: { id: meetingId } }),
        db.utterance.count({ where: { text: "synthetic utterance" } }),
        db.transcription.count({ where: { meetingId } }),
        db.meetingActionItem.count({ where: { meetingId } }),
        db.notetakingPipelineRun.count({ where: { meetingId } }),
        db.notetakingAgentExecution.count({ where: byRun }),
        db.notetakingEvaluationRun.count({ where: byRun }),
        db.outputVote.count({ where: { meetingId } }),
      ]),
    ).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    expect(
      await db.meeting.count({ where: { id: "demo-meeting-other" } }),
    ).toBe(1);
    expect(deleteRecordingFiles).toHaveBeenCalledExactlyOnceWith(
      "test-bucket",
      `US_DEMO/${meetingId}/`,
    );
    // The audit record names the meeting and never the caller's email.
    const logged = JSON.stringify(info.mock.calls);
    expect(logged).toContain(meetingId);
    expect(logged).not.toContain(ADMIN_EMAIL);
  });

  test("marks the meetings whose processing failed", async () => {
    await createMeeting("demo-meeting-failed", {
      postMeetingProcessingStatus:
        PostMeetingProcessingStatus.TRANSCRIPTION_ERROR,
    });
    await createMeeting("demo-meeting-ok", {
      postMeetingProcessingStatus: PostMeetingProcessingStatus.COMPLETED,
    });

    const listed = await testTRPCClient.v1.demoMeetings.list.query();
    expect(
      Object.fromEntries(listed.map((m) => [m.id, m.processingFailed])),
    ).toEqual({ "demo-meeting-failed": true, "demo-meeting-ok": false });
  });

  test("rejects a meeting that is not in US_DEMO", async () => {
    await createMeeting("ne-meeting-1", {
      clientId: fakeClients[0].personId,
      recordingsFolderPath: "US_NE/ne-meeting-1",
    });

    await expect(deleteMeeting("ne-meeting-1")).rejects.toMatchObject({
      data: { code: "FORBIDDEN" },
    });
    expect(await testTRPCClient.v1.demoMeetings.list.query()).toEqual([]);
    expect(
      await testPrismaClient.meeting.count({ where: { id: "ne-meeting-1" } }),
    ).toBe(1);
    expect(deleteRecordingFiles).not.toHaveBeenCalled();
  });

  test("deletes a demo meeting a teammate created", async () => {
    await createMeeting("demo-meeting-other", {
      staffEmail: "other-admin@example.com",
    });

    await deleteMeeting("demo-meeting-other");

    expect(
      await testPrismaClient.meeting.count({
        where: { id: "demo-meeting-other" },
      }),
    ).toBe(0);
    expect(deleteRecordingFiles).toHaveBeenCalledOnce();
  });

  test("rejects a built-in sample meeting", async () => {
    await createMeeting("meeting-901", { staffEmail: DEMO_SEED_STAFF_EMAIL });
    // The seed account's own meeting, with an ordinary id, is not a sample.
    await createMeeting("demo-meeting-seed-account", {
      staffEmail: DEMO_SEED_STAFF_EMAIL,
    });

    await expect(deleteMeeting("meeting-901")).rejects.toMatchObject({
      data: { code: "FORBIDDEN" },
    });
    const listed = await testTRPCClient.v1.demoMeetings.list.query();
    expect(listed.map((m) => m.id)).toEqual(["demo-meeting-seed-account"]);
    expect(
      await testPrismaClient.meeting.count({ where: { id: "meeting-901" } }),
    ).toBe(1);
    expect(deleteRecordingFiles).not.toHaveBeenCalled();

    await deleteMeeting("demo-meeting-seed-account");
    expect(
      await testPrismaClient.meeting.count({
        where: { id: "demo-meeting-seed-account" },
      }),
    ).toBe(0);
  });

  test("rejects a meeting that is still processing", async () => {
    await createMeeting("demo-meeting-processing", {
      postMeetingProcessingStatus:
        PostMeetingProcessingStatus.NOTETAKING_IN_PROGRESS,
    });

    await expect(
      deleteMeeting("demo-meeting-processing"),
    ).rejects.toMatchObject({ data: { code: "FORBIDDEN" } });
    expect(
      await testPrismaClient.meeting.count({
        where: { id: "demo-meeting-processing" },
      }),
    ).toBe(1);
    expect(deleteRecordingFiles).not.toHaveBeenCalled();
  });

  test("rejects a meeting whose final recording is outside its folder", async () => {
    await createMeeting("demo-meeting-stray", {
      finalRecordingGCSPath: "US_DEMO/elsewhere/recording.m4a",
    });

    await expect(deleteMeeting("demo-meeting-stray")).rejects.toMatchObject({
      data: { code: "FORBIDDEN" },
    });
    expect(
      await testPrismaClient.meeting.count({
        where: { id: "demo-meeting-stray" },
      }),
    ).toBe(1);
    expect(deleteRecordingFiles).not.toHaveBeenCalled();
  });

  test("rejects a caller without admin access, even for their own meeting", async () => {
    const staffEmail = "demo-staff@example.com";
    await createMeeting("demo-meeting-staff", { staffEmail });
    await setUser(staffEmail, "US_DEMO");

    await expect(deleteMeeting("demo-meeting-staff")).rejects.toMatchObject({
      data: { code: "FORBIDDEN" },
    });
    await expect(
      testTRPCClient.v1.demoMeetings.list.query(),
    ).rejects.toMatchObject({ data: { code: "FORBIDDEN" } });
    expect(
      await testPrismaClient.meeting.count({
        where: { id: "demo-meeting-staff" },
      }),
    ).toBe(1);
    expect(deleteRecordingFiles).not.toHaveBeenCalled();
  });
});
