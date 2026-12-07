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

import { faker } from "@faker-js/faker";
import { createId } from "@paralleldrive/cuid2";
import { TRPCError } from "@trpc/server";

import {
  ApprovalValue,
  NoteSection,
  NotetakingPipelineStatus,
  OutputVoteValue,
  PostMeetingProcessingStatus,
  StateCode,
} from "~@meetings/prisma/client";
import { IMPERSONATED_EMAIL_HEADER_KEY } from "~@meetings/trpc/context";
import env from "~@meetings/trpc/env";
import {
  initFastifyAndSetUser,
  testGlobalPrismaClient,
  testPrismaClient,
  testTRPCClient,
} from "~@meetings/trpc/test/setup";
import {
  agencyConfigSeedRows,
  fakeActiveMeeting,
  fakeClients,
  fakeInactiveMeeting,
  fakeMeetingStaff1,
  fakeStaff,
  pseudoMeetingType,
} from "~@meetings/trpc/test/setup/seed";

const fakeCNIFeedbackSnapshot: PrismaJson.CNIFeedbackSnapshot = {
  displayText: "Client is employed full-time.",
  summarySnapshots: [
    {
      summaryId: "summary-1",
      cniSnapshot: {
        primaryStatus: {
          fieldValue: "Employed",
          quotes: ["I have a job"],
          lastVerifiedDate: "2026-01-01",
          documentId: "doc-1",
          extractorVersionId: "extractor-v1",
        },
        searchStatus: {
          fieldValue: "Not searching",
          quotes: ["I have a job"],
          lastVerifiedDate: "2026-01-01",
          documentId: "doc-1",
          extractorVersionId: "extractor-v1",
        },
        employers: [],
      },
    },
  ],
};

// Matches the summaryId in fakeCNIFeedbackSnapshot; submitCNIVote requires it to exist.
const seedFakeCNISummary = async () => {
  await testPrismaClient.caseNoteInsightsSummary.create({
    data: {
      id: fakeCNIFeedbackSnapshot.summarySnapshots[0].summaryId,
      stateCode: StateCode.US_NE,
      clientId: fakeClients[0].personId,
      category: "employment",
      cniFields: fakeCNIFeedbackSnapshot.summarySnapshots[0].cniSnapshot,
      lastImportedAt: new Date(0),
    },
  });
};

// createMeeting exercises createMeetingForPerson, which does an unguarded
// AgencyConfig lookup for the request's stateCode — seed a baseline so US_NE
// and US_DEMO configs exist.
beforeEach(async () => {
  await testGlobalPrismaClient.agencyConfig.createMany({
    data: agencyConfigSeedRows(),
  });
});

describe("client router", () => {
  describe("state user", () => {
    describe("createMeeting", () => {
      test.each([
        ["America/Denver", "America/Denver"],
        ["Not/AZone", null],
      ])("Stores time zone %s as %s", async (timeZone, stored) => {
        const result = await testTRPCClient.v1.client.createMeeting.mutate({
          clientId: fakeClients[0].personId,
          startTime: faker.date.future(),
          timeZone,
          meetingId: createId(),
          meetingType: pseudoMeetingType,
        });

        const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
          where: { id: result.id },
        });
        expect(meeting.timeZone).toBe(stored);
      });

      test("Creates a meeting", async () => {
        const startTime = faker.date.future();

        const result = await testTRPCClient.v1.client.createMeeting.mutate({
          clientId: fakeClients[0].personId,
          startTime,
          meetingId: createId(),
          meetingType: pseudoMeetingType,
        });

        // Check expected fields are returned
        expect(result).toEqual({
          id: expect.any(String),
          startTime,
        });

        // Check meeting was created in DB
        const meetings = await testPrismaClient.meeting.findMany({
          where: { clientId: fakeClients[0].personId },
        });
        expect(meetings.length).toBe(2);
        expect(meetings).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              id: result.id,
              clientId: fakeClients[0].personId,
              staffEmail: fakeStaff[0].email,
              startTime,
              endTime: null,
              recordingsGCSBucket: "test-audio-bucket",
              recordingsFolderPath: `US_NE/${result.id}`,
              postMeetingProcessingStatus:
                PostMeetingProcessingStatus.NOT_STARTED,
            }),
            expect.objectContaining({
              clientId: fakeClients[0].personId,
              staffEmail: fakeStaff[0].email,
              startTime: fakeActiveMeeting.startTime,
              endTime: null,
              postMeetingProcessingStatus:
                PostMeetingProcessingStatus.NOT_STARTED,
            }),
          ]),
        );
      });

      test("Persists recordingSource", async () => {
        const meetingId = createId();

        await testTRPCClient.v1.client.createMeeting.mutate({
          clientId: fakeClients[0].personId,
          startTime: faker.date.future(),
          meetingId,
          recordingSource: "UPLOADED",
        });

        const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
          where: { id: meetingId },
        });
        expect(meeting.recordingSource).toBe("UPLOADED");
      });

      test("Creates a meeting without meetingType", async () => {
        const startTime = faker.date.future();
        const meetingId = createId();

        const result = await testTRPCClient.v1.client.createMeeting.mutate({
          clientId: fakeClients[0].personId,
          startTime,
          meetingId,
        });

        expect(result).toEqual({
          id: meetingId,
          startTime,
        });

        const meeting = await testPrismaClient.meeting.findUnique({
          where: { id: meetingId },
        });
        expect(meeting).toEqual(
          expect.objectContaining({
            id: meetingId,
            meetingType: null,
            meetingTypeCategory: null,
          }),
        );
      });
    });

    describe("createMeeting with a number clientId", () => {
      // Above Number.MAX_SAFE_INTEGER, like production person ids.
      const LARGE_ID = 3111383482209170123n;

      const createClientWithId = (personId: bigint) =>
        testPrismaClient.client.create({
          data: {
            ...fakeClients[0],
            personId,
            stablePersonExternalId: `client-ext-${personId}`,
            pseudonymizedId: `client-pid-${personId}`,
            displayPersonExternalId: `client-display-ext-${personId}`,
          },
        });

      test("Resolves a safe-integer number to that client", async () => {
        const meetingId = createId();

        await testTRPCClient.v1.client.createMeeting.mutate({
          clientId: Number(fakeClients[0].personId),
          startTime: faker.date.future(),
          meetingId,
        });

        const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
          where: { id: meetingId },
        });
        expect(meeting.clientId).toBe(fakeClients[0].personId);
      });

      test("Resolves a rounded number to the one client it was rounded from", async () => {
        await createClientWithId(LARGE_ID);
        const meetingId = createId();

        await testTRPCClient.v1.client.createMeeting.mutate({
          clientId: Number(LARGE_ID),
          startTime: faker.date.future(),
          meetingId,
        });

        const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
          where: { id: meetingId },
        });
        expect(meeting.clientId).toBe(LARGE_ID);
      });

      test("Resolves a number parsed digit by digit to a double other than the nearest", async () => {
        // Synthetic pair: the id's nearest double is 2468013579246813696, but
        // parsing its digits one at a time lands on 2468013579246813184.
        const id = 2468013579246813500n;
        const sent = 2468013579246813184;
        expect(Number(id)).not.toBe(sent);
        await createClientWithId(id);
        const meetingId = createId();

        await testTRPCClient.v1.client.createMeeting.mutate({
          clientId: sent,
          startTime: faker.date.future(),
          meetingId,
        });

        const meeting = await testPrismaClient.meeting.findUniqueOrThrow({
          where: { id: meetingId },
        });
        expect(meeting.clientId).toBe(id);
      });

      test("Rejects a rounded number that matches no client", async () => {
        await expect(
          testTRPCClient.v1.client.createMeeting.mutate({
            clientId: Number(LARGE_ID),
            startTime: faker.date.future(),
            meetingId: createId(),
          }),
        ).rejects.toThrow("0 people match");
      });

      test("Rejects a rounded number that matches more than one client", async () => {
        const neighborId = LARGE_ID + 1n;
        expect(Number(neighborId)).toBe(Number(LARGE_ID));
        await createClientWithId(LARGE_ID);
        await createClientWithId(neighborId);

        await expect(
          testTRPCClient.v1.client.createMeeting.mutate({
            clientId: Number(LARGE_ID),
            startTime: faker.date.future(),
            meetingId: createId(),
          }),
        ).rejects.toThrow("2 people match");
      });
    });

    describe("getMeetings", () => {
      test("Does not return in-progress meetings", async () => {
        // fakeActiveMeeting belongs to fakeStaff[0] (the current user) but has no endTime
        const result = await testTRPCClient.v1.client.getMeetings.query({
          clientId: fakeClients[0].personId,
        });

        expect(result).toEqual([]);
      });

      test("Returns only completed meetings, excluding all in-progress meetings", async () => {
        // Create an in-progress meeting with a different staff member
        const otherStaffInProgressMeeting =
          await testPrismaClient.meeting.create({
            data: {
              clientId: fakeClients[0].personId,
              staffEmail: fakeStaff[1].email,
              startTime: faker.date.past(),
              recordingsGCSBucket: "test-audio-bucket",
              recordingsFolderPath: "test-folder",
              postMeetingProcessingStatus:
                PostMeetingProcessingStatus.NOT_STARTED,
            },
          });

        // Create a completed meeting with a different staff member
        const completedMeeting = await testPrismaClient.meeting.create({
          data: {
            clientId: fakeClients[0].personId,
            staffEmail: fakeStaff[1].email,
            startTime: faker.date.past(),
            endTime: faker.date.recent(),
            recordingsGCSBucket: "test-audio-bucket",
            recordingsFolderPath: "test-folder-2",
            postMeetingProcessingStatus: PostMeetingProcessingStatus.COMPLETED,
          },
        });

        const result = await testTRPCClient.v1.client.getMeetings.query({
          clientId: fakeClients[0].personId,
        });

        const resultIds = result.map((m) => m.id);
        expect(resultIds).toContain(completedMeeting.id);
        expect(resultIds).not.toContain(fakeActiveMeeting.id);
        expect(resultIds).not.toContain(otherStaffInProgressMeeting.id);
        expect(result.length).toBe(1);
      });

      test("Returns each meeting's case note approval from the latest approval of its current pipeline run", async () => {
        const createCompletedMeeting = (
          notetakingPipelineRunId: string | null,
        ) =>
          testPrismaClient.meeting.create({
            data: {
              clientId: fakeClients[0].personId,
              staffEmail: fakeStaff[1].email,
              startTime: faker.date.past(),
              endTime: faker.date.recent(),
              recordingsGCSBucket: "test-audio-bucket",
              recordingsFolderPath: createId(),
              postMeetingProcessingStatus:
                PostMeetingProcessingStatus.COMPLETED,
              notetakingPipelineRunId,
            },
          });
        const createApproval = (
          meetingId: string,
          pipelineRunId: string,
          section: NoteSection,
          value: ApprovalValue,
          createdAt = new Date(),
        ) =>
          testPrismaClient.noteApproval.create({
            data: {
              meetingId,
              pipelineRunId,
              section,
              value,
              createdAt,
              approverEmail: fakeStaff[1].email,
            },
          });

        const approved = await createCompletedMeeting("run-approved");
        await createApproval(
          approved.id,
          "run-approved",
          NoteSection.CASE_NOTE,
          ApprovalValue.APPROVED,
        );

        const reverted = await createCompletedMeeting("run-reverted");
        await createApproval(
          reverted.id,
          "run-reverted",
          NoteSection.CASE_NOTE,
          ApprovalValue.APPROVED,
          new Date("2026-01-01T00:00:00Z"),
        );
        await createApproval(
          reverted.id,
          "run-reverted",
          NoteSection.CASE_NOTE,
          ApprovalValue.UNAPPROVED,
          new Date("2026-01-02T00:00:00Z"),
        );

        const regenerated = await createCompletedMeeting("run-new");
        await createApproval(
          regenerated.id,
          "run-old",
          NoteSection.CASE_NOTE,
          ApprovalValue.APPROVED,
        );

        const actionItemsOnly = await createCompletedMeeting("run-actions");
        await createApproval(
          actionItemsOnly.id,
          "run-actions",
          NoteSection.ACTION_ITEMS,
          ApprovalValue.APPROVED,
        );

        const noRun = await createCompletedMeeting(null);
        await createApproval(
          noRun.id,
          "run-stray",
          NoteSection.CASE_NOTE,
          ApprovalValue.APPROVED,
        );

        const result = await testTRPCClient.v1.client.getMeetings.query({
          clientId: fakeClients[0].personId,
        });

        const approvalById = Object.fromEntries(
          result.map((m) => [m.id, m.approvals.caseNote.isApproved]),
        );
        expect(approvalById).toEqual({
          [approved.id]: true,
          [reverted.id]: false,
          [regenerated.id]: false,
          [actionItemsOnly.id]: false,
          [noRun.id]: false,
        });
        expect(result[0]).not.toHaveProperty("notetakingPipelineRunId");
      });

      test("Returns each meeting's LLMAJ grades from the newest evaluation of its current pipeline run", async () => {
        type Grade = "GOOD" | "PARTIAL" | "BAD";

        const textScore = (grade: Grade) => ({
          rationale: "",
          grade,
          hallucinations: [],
          omissions: [],
        });

        const createCompletedMeeting = (
          notetakingPipelineRunId: string | null,
          caseNoteEditedAt: Date | null = null,
        ) =>
          testPrismaClient.meeting.create({
            data: {
              clientId: fakeClients[0].personId,
              staffEmail: fakeStaff[1].email,
              startTime: faker.date.past(),
              endTime: faker.date.recent(),
              recordingsGCSBucket: "test-audio-bucket",
              recordingsFolderPath: createId(),
              postMeetingProcessingStatus:
                PostMeetingProcessingStatus.COMPLETED,
              notetakingPipelineRunId,
              caseNoteEditedAt,
            },
          });
        const evaluate = async (
          meetingId: string,
          pipelineRunId: string,
          grade: Grade,
          createdAt = new Date(),
        ) => {
          await testPrismaClient.notetakingPipelineRun.upsert({
            where: { id: pipelineRunId },
            create: {
              id: pipelineRunId,
              meetingId,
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
                caseNote: textScore(grade),
                actionItems: textScore(grade),
                overall: textScore(grade),
              },
            },
          });
        };

        const editedAt = new Date("2026-01-03T00:00:00Z");
        const reEvaluated = await createCompletedMeeting(
          "run-re-evaluated",
          editedAt,
        );
        await evaluate(
          reEvaluated.id,
          "run-re-evaluated",
          "GOOD",
          new Date("2026-01-01T00:00:00Z"),
        );
        await evaluate(
          reEvaluated.id,
          "run-re-evaluated",
          "BAD",
          new Date("2026-01-02T00:00:00Z"),
        );

        const regenerated = await createCompletedMeeting("run-not-evaluated");
        await evaluate(regenerated.id, "run-superseded", "BAD");

        const noRun = await createCompletedMeeting(null);

        const result = await testTRPCClient.v1.client.getMeetings.query({
          clientId: fakeClients[0].personId,
        });

        const byId = Object.fromEntries(
          result.map((m) => [
            m.id,
            {
              llmajGrades: m.llmajGrades,
              caseNoteEditedAt: m.caseNoteEditedAt,
              actionItemsEditedAt: m.actionItemsEditedAt,
            },
          ]),
        );
        expect(byId).toEqual({
          [reEvaluated.id]: {
            llmajGrades: {
              caseNote: "BAD",
              actionItems: "BAD",
              overall: "BAD",
            },
            caseNoteEditedAt: editedAt,
            actionItemsEditedAt: null,
          },
          [regenerated.id]: {
            llmajGrades: null,
            caseNoteEditedAt: null,
            actionItemsEditedAt: null,
          },
          [noRun.id]: {
            llmajGrades: null,
            caseNoteEditedAt: null,
            actionItemsEditedAt: null,
          },
        });
      });
    });

    describe("list", () => {
      test("returns list of all active clients", async () => {
        const result = await testTRPCClient.v1.client.list.query();

        // Should return all active clients (fakeClients[0], fakeClients[1], fakeClients[3])
        // but not fakeClients[2] which has isActive: false
        expect(result.data).toHaveLength(3);

        // Verify all expected clients are present with correct structure
        expect(result.data).toIncludeSameMembers([
          {
            personId: fakeClients[0].personId,
            givenNames: fakeClients[0].givenNames,
            surname: fakeClients[0].surname,
            displayPersonExternalId: fakeClients[0].displayPersonExternalId,
            supervisionType: fakeClients[0].supervisionType,
            supervisionLocation: fakeClients[0].supervisionLocation,
            supervisionLevel: fakeClients[0].supervisionLevel,
            expirationDate: fakeClients[0].expirationDate,
            lastRiskAssessmentDate: fakeClients[0].lastRiskAssessmentDate,
            isSexOffenseCase: fakeClients[0].isSexOffenseCase,
            activeMeetingId: fakeActiveMeeting.id,
            meetingDetails: {
              id: null,
              caseNote: null,
              lastCompletedMeetingTime: null,
              validationErrorType: null,
              staffEmail: null,
            },
            staffEmails: [fakeStaff[0].email],
            caseNoteInsightsSummaries: [],
            pseudonymizedId: fakeClients[0].pseudonymizedId,
          },
          {
            personId: fakeClients[1].personId,
            givenNames: fakeClients[1].givenNames,
            surname: fakeClients[1].surname,
            displayPersonExternalId: fakeClients[1].displayPersonExternalId,
            supervisionType: fakeClients[1].supervisionType,
            supervisionLocation: null,
            supervisionLevel: null,
            expirationDate: null,
            lastRiskAssessmentDate: null,
            isSexOffenseCase: null,
            activeMeetingId: null,
            meetingDetails: {
              id: null,
              caseNote: null,
              lastCompletedMeetingTime: null,
              validationErrorType: null,
              staffEmail: null,
            },
            staffEmails: [fakeStaff[1].email],
            caseNoteInsightsSummaries: [],
            pseudonymizedId: fakeClients[1].pseudonymizedId,
          },
          {
            personId: fakeClients[3].personId,
            givenNames: fakeClients[3].givenNames,
            surname: fakeClients[3].surname,
            displayPersonExternalId: fakeClients[3].displayPersonExternalId,
            supervisionType: fakeClients[3].supervisionType,
            supervisionLocation: null,
            supervisionLevel: null,
            expirationDate: null,
            lastRiskAssessmentDate: null,
            isSexOffenseCase: null,
            activeMeetingId: null,
            meetingDetails: {
              id: fakeInactiveMeeting.id,
              caseNote: null,
              lastCompletedMeetingTime: fakeInactiveMeeting.startTime,
              validationErrorType: null,
              staffEmail: fakeStaff[0].email,
            },
            staffEmails: [fakeStaff[0].email],
            caseNoteInsightsSummaries: [],
            pseudonymizedId: fakeClients[3].pseudonymizedId,
          },
        ]);
      });

      test("returns only active clients", async () => {
        const result = await testTRPCClient.v1.client.list.query();

        // Should not include fakeClients[2] which has isActive: false
        expect(
          result.data.every(
            (client) => client.personId !== fakeClients[2].personId,
          ),
        ).toBe(true);
      });

      describe("pagination", () => {
        test("returns pagination metadata", async () => {
          const result = await testTRPCClient.v1.client.list.query({ size: 2 });
          expect(result.page).toBe(1);
          expect(result.total).toBe(3);
          expect(result.totalPages).toBe(2);
          expect(result.nextCursor).toBe(2);
        });

        test("pages via cursor and omits nextCursor on last page", async () => {
          const page2 = await testTRPCClient.v1.client.list.query({
            size: 2,
            cursor: 2,
          });
          expect(page2.data).toHaveLength(1);
          expect(page2.page).toBe(2);
          expect(page2.nextCursor).toBeUndefined();
        });

        test("pages cover all active clients without overlap", async () => {
          const page1 = await testTRPCClient.v1.client.list.query({ size: 2 });
          const page2 = await testTRPCClient.v1.client.list.query({
            size: 2,
            cursor: 2,
          });
          const allIds = [
            ...page1.data.map((c) => c.personId),
            ...page2.data.map((c) => c.personId),
          ];
          expect(allIds).toIncludeSameMembers([
            fakeClients[0].personId,
            fakeClients[1].personId,
            fakeClients[3].personId,
          ]);
        });
      });

      describe("search", () => {
        test("filters by displayPersonExternalId", async () => {
          const result = await testTRPCClient.v1.client.list.query({
            filters: { search: fakeClients[1].displayPersonExternalId },
          });
          expect(result.total).toBe(1);
          expect(result.data[0].personId).toBe(fakeClients[1].personId);
          expect(result.nextCursor).toBeUndefined();
        });
      });

      describe("caseload filter", () => {
        test("caseload=mine returns only clients assigned to the current user", async () => {
          const result = await testTRPCClient.v1.client.list.query({
            filters: { caseload: "mine" },
          });
          const ids = result.data.map((c) => c.personId);
          expect(ids).toContain(fakeClients[0].personId);
          expect(ids).toContain(fakeClients[3].personId);
          expect(ids).not.toContain(fakeClients[1].personId);
          expect(result.total).toBe(2);
        });

        test("caseload=others returns only clients not assigned to the current user", async () => {
          const result = await testTRPCClient.v1.client.list.query({
            filters: { caseload: "others" },
          });
          const ids = result.data.map((c) => c.personId);
          expect(ids).toContain(fakeClients[1].personId);
          expect(ids).not.toContain(fakeClients[0].personId);
          expect(ids).not.toContain(fakeClients[3].personId);
          expect(result.total).toBe(1);
        });
      });

      describe("caseload sort", () => {
        // fakeClients[0] and [3] are on the current user's caseload,
        // fakeClients[1] is not.
        test("caseload=mine groups the current user's caseload first without dropping anyone", async () => {
          const result = await testTRPCClient.v1.client.list.query({
            sort: { caseload: "mine", sortBy: "id", sortDirection: "asc" },
          });
          const ids = result.data.map((c) => c.personId);
          // Without the caseload level, id ASC would give [0], [1], [3].
          expect(ids).toEqual([
            fakeClients[0].personId,
            fakeClients[3].personId,
            fakeClients[1].personId,
          ]);
          expect(result.total).toBe(3);
        });

        test("caseload=others groups other caseloads first without dropping anyone", async () => {
          const result = await testTRPCClient.v1.client.list.query({
            sort: { caseload: "others", sortBy: "id", sortDirection: "desc" },
          });
          const ids = result.data.map((c) => c.personId);
          // Without the caseload level, id DESC would give [3], [1], [0].
          expect(ids).toEqual([
            fakeClients[1].personId,
            fakeClients[3].personId,
            fakeClients[0].personId,
          ]);
          expect(result.total).toBe(3);
        });

        test("caseload=all applies no caseload grouping", async () => {
          const result = await testTRPCClient.v1.client.list.query({
            sort: { caseload: "all", sortBy: "id", sortDirection: "asc" },
          });
          const ids = result.data.map((c) => c.personId);
          expect(ids).toEqual([
            fakeClients[0].personId,
            fakeClients[1].personId,
            fakeClients[3].personId,
          ]);
          expect(result.total).toBe(3);
        });
      });

      describe("sortBy", () => {
        test("sortBy=id orders by displayPersonExternalId ascending", async () => {
          const result = await testTRPCClient.v1.client.list.query({
            sort: { sortBy: "id", sortDirection: "asc" },
          });
          const ids = result.data.map((c) => c.personId);
          expect(ids).toEqual([
            fakeClients[0].personId,
            fakeClients[1].personId,
            fakeClients[3].personId,
          ]);
        });

        test("sortBy=lastMeeting orders by most recent completed meeting, nulls last", async () => {
          const result = await testTRPCClient.v1.client.list.query({
            sort: { sortBy: "lastMeeting", sortDirection: "desc" },
          });
          const ids = result.data.map((c) => c.personId);
          // fakeClients[3]: has fakeInactiveMeeting (completed) → first
          // fakeClients[0], [1]: no completed meetings → last (NULLS LAST).
          // fakeClients[0]'s unfinished meeting doesn't pin it without
          // activeMeetingId.
          expect(ids).toEqual([
            fakeClients[3].personId,
            fakeClients[0].personId,
            fakeClients[1].personId,
          ]);
        });
      });

      describe("activeMeetingId", () => {
        test("pins the person whose unfinished meeting it names first", async () => {
          const result = await testTRPCClient.v1.client.list.query({
            sort: { sortBy: "lastMeeting", sortDirection: "desc" },
            activeMeetingId: fakeActiveMeeting.id,
          });
          const ids = result.data.map((c) => c.personId);
          expect(ids).toEqual([
            fakeClients[0].personId,
            fakeClients[3].personId,
            fakeClients[1].personId,
          ]);
        });

        test("ignores another staff member's meeting", async () => {
          const result = await testTRPCClient.v1.client.list.query({
            sort: { sortBy: "lastMeeting", sortDirection: "desc" },
            activeMeetingId: fakeMeetingStaff1.id,
          });
          const ids = result.data.map((c) => c.personId);
          expect(ids).toEqual([
            fakeClients[3].personId,
            fakeClients[0].personId,
            fakeClients[1].personId,
          ]);
        });
      });
    });

    describe("get", () => {
      test("returns a single client by personId", async () => {
        const result = await testTRPCClient.v1.client.get.query({
          personId: fakeClients[0].personId,
        });

        expect(result).toEqual({
          personId: fakeClients[0].personId,
          pseudonymizedId: fakeClients[0].pseudonymizedId,
          givenNames: fakeClients[0].givenNames,
          surname: fakeClients[0].surname,
          displayPersonExternalId: fakeClients[0].displayPersonExternalId,
          supervisionType: fakeClients[0].supervisionType,
          supervisionLocation: fakeClients[0].supervisionLocation,
          supervisionLevel: fakeClients[0].supervisionLevel,
          expirationDate: fakeClients[0].expirationDate,
          lastRiskAssessmentDate: fakeClients[0].lastRiskAssessmentDate,
          isSexOffenseCase: fakeClients[0].isSexOffenseCase,
          lastCaseNoteDate: fakeClients[0].lastCaseNoteDate,
          lastCaseNoteAuthor: fakeClients[0].lastCaseNoteAuthor,
          lastCaseNoteText: fakeClients[0].lastCaseNoteText,
          activeMeetingId: fakeActiveMeeting.id,
          meetingDetails: {
            id: null,
            caseNote: null,
            lastCompletedMeetingTime: null,
            validationErrorType: null,
            staffEmail: null,
          },
          staffEmails: [fakeStaff[0].email],
          caseNoteInsightsSummaries: [],
        });
      });

      test("throws error when client not found", async () => {
        await expect(
          testTRPCClient.v1.client.get.query({
            personId: BigInt(999),
          }),
        ).rejects.toThrow("Client not found or access denied");
      });
    });

    describe("submitCNIVote", () => {
      beforeEach(seedFakeCNISummary);

      test("Creates a CNI feedback record with no message", async () => {
        const result = await testTRPCClient.v1.client.submitCNIVote.mutate({
          clientId: fakeClients[0].personId,
          vote: OutputVoteValue.UP,
          snapshot: fakeCNIFeedbackSnapshot,
        });

        expect(result).toEqual({ id: expect.any(String) });

        const feedback =
          await testPrismaClient.caseNoteInsightsFeedback.findMany({
            where: { clientId: fakeClients[0].personId },
          });
        expect(feedback).toHaveLength(1);
        expect(feedback[0]).toEqual(
          expect.objectContaining({
            id: result.id,
            clientId: fakeClients[0].personId,
            authorEmail: fakeStaff[0].email,
            vote: OutputVoteValue.UP,
            message: null,
            summariesSnapshot: fakeCNIFeedbackSnapshot,
          }),
        );
      });

      test("Rejects a snapshot referencing a summary that is not the client's", async () => {
        await expect(
          testTRPCClient.v1.client.submitCNIVote.mutate({
            // summary-1 belongs to client 1, not client 2
            clientId: fakeClients[1].personId,
            vote: OutputVoteValue.UP,
            snapshot: fakeCNIFeedbackSnapshot,
          }),
        ).rejects.toMatchObject({ data: { code: "BAD_REQUEST" } });

        expect(await testPrismaClient.caseNoteInsightsFeedback.count()).toBe(0);
      });

      test("Rejects a snapshot with no summaries", async () => {
        await expect(
          testTRPCClient.v1.client.submitCNIVote.mutate({
            clientId: fakeClients[0].personId,
            vote: OutputVoteValue.UP,
            snapshot: { ...fakeCNIFeedbackSnapshot, summarySnapshots: [] },
          }),
        ).rejects.toMatchObject({ data: { code: "BAD_REQUEST" } });
      });

      test("Appends a new record for every vote instead of updating", async () => {
        const first = await testTRPCClient.v1.client.submitCNIVote.mutate({
          clientId: fakeClients[0].personId,
          vote: OutputVoteValue.UP,
          snapshot: fakeCNIFeedbackSnapshot,
        });
        const second = await testTRPCClient.v1.client.submitCNIVote.mutate({
          clientId: fakeClients[0].personId,
          vote: OutputVoteValue.DOWN,
          snapshot: fakeCNIFeedbackSnapshot,
        });

        expect(second.id).not.toBe(first.id);

        const feedback =
          await testPrismaClient.caseNoteInsightsFeedback.findMany({
            where: { clientId: fakeClients[0].personId },
          });
        expect(feedback).toHaveLength(2);
        expect(feedback.map(({ id, vote }) => ({ id, vote }))).toEqual(
          expect.arrayContaining([
            { id: first.id, vote: OutputVoteValue.UP },
            { id: second.id, vote: OutputVoteValue.DOWN },
          ]),
        );
      });
    });

    describe("submitCNIVoteMessage", () => {
      beforeEach(seedFakeCNISummary);

      test("Attaches a message to an existing vote", async () => {
        const message = "This summary was very helpful.";

        const { id } = await testTRPCClient.v1.client.submitCNIVote.mutate({
          clientId: fakeClients[0].personId,
          vote: OutputVoteValue.UP,
          snapshot: fakeCNIFeedbackSnapshot,
        });

        const result =
          await testTRPCClient.v1.client.submitCNIVoteMessage.mutate({
            feedbackId: id,
            message,
          });

        expect(result).toBeUndefined();

        const feedback =
          await testPrismaClient.caseNoteInsightsFeedback.findUniqueOrThrow({
            where: { id },
          });
        expect(feedback).toEqual(
          expect.objectContaining({
            message,
            // The vote the message attaches to is left untouched
            vote: OutputVoteValue.UP,
            summariesSnapshot: fakeCNIFeedbackSnapshot,
          }),
        );
      });

      test("throws error when no feedback exists for the id", async () => {
        await expect(
          testTRPCClient.v1.client.submitCNIVoteMessage.mutate({
            feedbackId: "cnonexistentfeedbackid",
            message: "This summary was very helpful.",
          }),
        ).rejects.toThrow("No CNI feedback found for this id");
      });

      test("throws error when the feedback belongs to another author", async () => {
        const { id } = await testPrismaClient.caseNoteInsightsFeedback.create({
          select: { id: true },
          data: {
            clientId: fakeClients[0].personId,
            authorEmail: fakeStaff[1].email,
            vote: OutputVoteValue.UP,
            summariesSnapshot: fakeCNIFeedbackSnapshot,
          },
        });

        await expect(
          testTRPCClient.v1.client.submitCNIVoteMessage.mutate({
            feedbackId: id,
            message: "Not my vote to comment on.",
          }),
        ).rejects.toThrow("No CNI feedback found for this id");

        const feedback =
          await testPrismaClient.caseNoteInsightsFeedback.findUniqueOrThrow({
            where: { id },
          });
        expect(feedback.message).toBeNull();
      });
    });
  });

  describe("recidiviz user", () => {
    beforeEach(async () => {
      await initFastifyAndSetUser({
        "https://dashboard.recidiviz.org/email_address": "test@recidiviz.org",
        "https://dashboard.recidiviz.org/app_metadata": {
          stateCode: "recidiviz",
          allowedStates: ["US_NE"],
        },
      });
    });

    describe("createMeeting", () => {
      test("Creates a meeting with staffEmail set to the recidiviz user's email", async () => {
        const startTime = faker.date.future();

        const result = await testTRPCClient.v1.client.createMeeting.mutate({
          clientId: fakeClients[0].personId,
          startTime,
          meetingId: createId(),
          meetingType: pseudoMeetingType,
        });

        expect(result).toEqual({
          id: expect.any(String),
          startTime,
        });

        const meeting = await testPrismaClient.meeting.findUnique({
          where: { id: result.id },
        });
        expect(meeting).toEqual(
          expect.objectContaining({
            id: result.id,
            clientId: fakeClients[0].personId,
            staffEmail: "test@recidiviz.org",
          }),
        );
      });

      test("Blocks recidiviz users from creating non-demo meetings in production", async () => {
        const originalDeployEnv = env.DEPLOY_ENV;
        env.DEPLOY_ENV = "production";

        try {
          await expect(
            testTRPCClient.v1.client.createMeeting.mutate({
              clientId: fakeClients[0].personId,
              startTime: faker.date.future(),
              meetingId: createId(),
              meetingType: pseudoMeetingType,
            }),
          ).rejects.toThrow(
            "Recidiviz users may not create non-demo meetings in production",
          );
        } finally {
          env.DEPLOY_ENV = originalDeployEnv;
        }
      });

      test("Throws if create meeting with meetingType that requires category but not provided", async () => {
        const originalDeployEnv = env.DEPLOY_ENV;
        env.DEPLOY_ENV = "production";

        await initFastifyAndSetUser(
          {
            "https://dashboard.recidiviz.org/email_address":
              "test@recidiviz.org",
            "https://dashboard.recidiviz.org/app_metadata": {
              stateCode: "recidiviz",
              allowedStates: ["US_DEMO"],
            },
          },
          { stateCode: "US_DEMO" },
        );

        try {
          await expect(
            testTRPCClient.v1.client.createMeeting.mutate({
              clientId: fakeClients[0].personId,
              startTime: faker.date.future(),
              meetingId: createId(),
              meetingType: "Collateral Contact",
              meetingTypeCategory: null,
            }),
          ).rejects.toThrow(
            new TRPCError({
              code: "BAD_REQUEST",
              message: `Meeting type category is required for Collateral Contact meeting type`,
            }),
          );
        } finally {
          env.DEPLOY_ENV = originalDeployEnv;
        }
      });

      test("Allows recidiviz users to create meetings in US_DEMO in production", async () => {
        const originalDeployEnv = env.DEPLOY_ENV;
        env.DEPLOY_ENV = "production";

        await initFastifyAndSetUser(
          {
            "https://dashboard.recidiviz.org/email_address":
              "test@recidiviz.org",
            "https://dashboard.recidiviz.org/app_metadata": {
              stateCode: "recidiviz",
              allowedStates: ["US_DEMO"],
            },
          },
          { stateCode: "US_DEMO" },
        );

        try {
          const startTime = faker.date.future();
          const result = await testTRPCClient.v1.client.createMeeting.mutate({
            clientId: fakeClients[0].personId,
            startTime,
            meetingId: createId(),
            meetingType: pseudoMeetingType,
          });

          expect(result).toEqual({
            id: expect.any(String),
            startTime,
          });
        } finally {
          env.DEPLOY_ENV = originalDeployEnv;
        }
      });
    });

    describe("getMeetings", () => {
      test("Does not return other staff's in-progress meetings", async () => {
        // fakeActiveMeeting belongs to fakeStaff[0], not the recidiviz user
        const result = await testTRPCClient.v1.client.getMeetings.query({
          clientId: fakeClients[0].personId,
        });

        expect(result).toEqual([]);
      });

      test("Returns only completed meetings, excluding all in-progress meetings", async () => {
        // Create an in-progress meeting owned by the recidiviz user
        const ownInProgressMeeting = await testPrismaClient.meeting.create({
          data: {
            clientId: fakeClients[0].personId,
            staffEmail: "test@recidiviz.org",
            startTime: faker.date.past(),
            recordingsGCSBucket: "test-audio-bucket",
            recordingsFolderPath: "test-folder",
            postMeetingProcessingStatus:
              PostMeetingProcessingStatus.NOT_STARTED,
          },
        });

        // Create a completed meeting with a different staff member
        const completedMeeting = await testPrismaClient.meeting.create({
          data: {
            clientId: fakeClients[0].personId,
            staffEmail: fakeStaff[1].email,
            startTime: faker.date.past(),
            endTime: faker.date.recent(),
            recordingsGCSBucket: "test-audio-bucket",
            recordingsFolderPath: "test-folder-2",
            postMeetingProcessingStatus: PostMeetingProcessingStatus.COMPLETED,
          },
        });

        const result = await testTRPCClient.v1.client.getMeetings.query({
          clientId: fakeClients[0].personId,
        });

        const resultIds = result.map((m) => m.id);
        expect(resultIds).toContain(completedMeeting.id);
        expect(resultIds).not.toContain(ownInProgressMeeting.id);
        expect(resultIds).not.toContain(fakeActiveMeeting.id);
        expect(result.length).toBe(1);
      });
    });

    describe("submitCNIVote", () => {
      beforeEach(seedFakeCNISummary);

      test("Allows recidiviz users to submit a CNI vote outside of production", async () => {
        const result = await testTRPCClient.v1.client.submitCNIVote.mutate({
          clientId: fakeClients[0].personId,
          vote: OutputVoteValue.DOWN,
          snapshot: fakeCNIFeedbackSnapshot,
        });

        expect(result).toEqual({ id: expect.any(String) });

        const feedback =
          await testPrismaClient.caseNoteInsightsFeedback.findMany({
            where: { clientId: fakeClients[0].personId },
          });
        expect(feedback).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              clientId: fakeClients[0].personId,
              authorEmail: "test@recidiviz.org",
              vote: OutputVoteValue.DOWN,
            }),
          ]),
        );
      });

      test("Blocks recidiviz users from submitting a CNI vote in production", async () => {
        const originalDeployEnv = env.DEPLOY_ENV;
        env.DEPLOY_ENV = "production";

        try {
          await expect(
            testTRPCClient.v1.client.submitCNIVote.mutate({
              clientId: fakeClients[0].personId,
              vote: OutputVoteValue.UP,
              snapshot: fakeCNIFeedbackSnapshot,
            }),
          ).rejects.toThrow(
            "Recidiviz users may not give CNI feedback in production",
          );
        } finally {
          env.DEPLOY_ENV = originalDeployEnv;
        }
      });
    });

    describe("submitCNIVoteMessage", () => {
      beforeEach(seedFakeCNISummary);

      test("Allows recidiviz users to submit a CNI message outside of production", async () => {
        const message = "This summary was inaccurate.";

        const { id } = await testTRPCClient.v1.client.submitCNIVote.mutate({
          clientId: fakeClients[0].personId,
          vote: OutputVoteValue.DOWN,
          snapshot: fakeCNIFeedbackSnapshot,
        });

        await testTRPCClient.v1.client.submitCNIVoteMessage.mutate({
          feedbackId: id,
          message,
        });

        const feedback =
          await testPrismaClient.caseNoteInsightsFeedback.findUniqueOrThrow({
            where: { id },
          });
        expect(feedback).toEqual(
          expect.objectContaining({
            authorEmail: "test@recidiviz.org",
            message,
          }),
        );
      });

      test("Blocks recidiviz users from submitting a CNI message in production", async () => {
        const { id } = await testTRPCClient.v1.client.submitCNIVote.mutate({
          clientId: fakeClients[0].personId,
          vote: OutputVoteValue.DOWN,
          snapshot: fakeCNIFeedbackSnapshot,
        });

        const originalDeployEnv = env.DEPLOY_ENV;
        env.DEPLOY_ENV = "production";

        try {
          await expect(
            testTRPCClient.v1.client.submitCNIVoteMessage.mutate({
              feedbackId: id,
              message: "This summary was helpful.",
            }),
          ).rejects.toThrow(
            "Recidiviz users may not give CNI feedback in production",
          );
        } finally {
          env.DEPLOY_ENV = originalDeployEnv;
        }
      });
    });
  });

  describe("impersonation", () => {
    describe("createMeeting", () => {
      test("Blocks recidiviz users from creating meetings in production even when impersonating", async () => {
        const originalDeployEnv = env.DEPLOY_ENV;
        env.DEPLOY_ENV = "production";

        await initFastifyAndSetUser(
          {
            "https://dashboard.recidiviz.org/email_address":
              "test@recidiviz.org",
            "https://dashboard.recidiviz.org/app_metadata": {
              stateCode: "recidiviz",
              allowedStates: ["US_NE"],
            },
          },
          {
            extraHeaders: {
              [IMPERSONATED_EMAIL_HEADER_KEY]: fakeStaff[0].email,
            },
          },
        );

        try {
          await expect(
            testTRPCClient.v1.client.createMeeting.mutate({
              clientId: fakeClients[0].personId,
              startTime: faker.date.future(),
              meetingId: createId(),
              meetingType: pseudoMeetingType,
            }),
          ).rejects.toThrow(
            "Recidiviz users may not create non-demo meetings in production",
          );
        } finally {
          env.DEPLOY_ENV = originalDeployEnv;
        }
      });
    });

    describe("list", () => {
      test("caseload=mine returns the impersonated user's clients, not the actual user's", async () => {
        // Recidiviz user impersonates fakeStaff[1], who owns fakeClients[1]
        await initFastifyAndSetUser(
          {
            "https://dashboard.recidiviz.org/email_address":
              "test@recidiviz.org",
            "https://dashboard.recidiviz.org/app_metadata": {
              stateCode: "recidiviz",
              allowedStates: ["US_NE"],
            },
          },
          {
            extraHeaders: {
              [IMPERSONATED_EMAIL_HEADER_KEY]: fakeStaff[1].email,
            },
          },
        );

        const result = await testTRPCClient.v1.client.list.query({
          filters: { caseload: "mine" },
        });

        const ids = result.data.map((c) => c.personId);
        // Should see fakeStaff[1]'s client
        expect(ids).toContain(fakeClients[1].personId);
        // Should NOT see fakeStaff[0]'s clients (those would be shown without impersonation)
        expect(ids).not.toContain(fakeClients[0].personId);
        expect(ids).not.toContain(fakeClients[3].personId);
        expect(result.total).toBe(1);
      });

      test("switching who is impersonated changes the client list", async () => {
        // Recidiviz user impersonates fakeStaff[0], who owns fakeClients[0] and fakeClients[3]
        await initFastifyAndSetUser(
          {
            "https://dashboard.recidiviz.org/email_address":
              "test@recidiviz.org",
            "https://dashboard.recidiviz.org/app_metadata": {
              stateCode: "recidiviz",
              allowedStates: ["US_NE"],
            },
          },
          {
            extraHeaders: {
              [IMPERSONATED_EMAIL_HEADER_KEY]: fakeStaff[0].email,
            },
          },
        );

        const result = await testTRPCClient.v1.client.list.query({
          filters: { caseload: "mine" },
        });

        const ids = result.data.map((c) => c.personId);
        expect(ids).toContain(fakeClients[0].personId);
        expect(ids).toContain(fakeClients[3].personId);
        expect(ids).not.toContain(fakeClients[1].personId);
        expect(result.total).toBe(2);
      });
    });
  });
});
