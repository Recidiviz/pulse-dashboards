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

import { beforeEach, describe, expect, test } from "vitest";
import { stringify } from "yaml";

import {
  ApprovalValue,
  CaseNoteWritebackStatus,
  NoteSection,
  PostMeetingProcessingStatus,
} from "~@meetings/prisma/client";
import {
  Auth0User,
  IMPERSONATED_EMAIL_HEADER_KEY,
} from "~@meetings/trpc/context";
import env from "~@meetings/trpc/env";
import {
  initFastifyAndSetUser,
  testGlobalPrismaClient,
  testPrismaClient,
  testTRPCClient,
} from "~@meetings/trpc/test/setup";
import {
  fakeActiveMeeting,
  fakeClients,
  fakeMeetingStaff1,
  fakeResidentMeeting,
  fakeResidents,
  fakeStaff,
} from "~@meetings/trpc/test/setup/seed";

const PIPELINE_RUN_ID = "notes-run-current";
const SUBMITTED_FIELDS = {
  contactCodes: ["FACE_TO_FACE"],
  noteType: "GENERAL",
};

async function setUSNEOmsWriteback(enabled: boolean) {
  const config = stringify({
    baseVersion: 1,
    name: "Nebraska",
    stateCode: "US_NE",
    version: 2,
    omsWritebackEnabled: enabled,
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

const TOKEN_EXTERNAL_ID = "token-external-id";

const staffUser: Auth0User = {
  "https://dashboard.recidiviz.org/email_address": fakeStaff[0].email,
  "https://dashboard.recidiviz.org/app_metadata": {
    stateCode: "US_NE",
    externalId: TOKEN_EXTERNAL_ID,
  },
};

function impersonateStaff() {
  return initFastifyAndSetUser(
    {
      "https://dashboard.recidiviz.org/email_address": "test@recidiviz.org",
      "https://dashboard.recidiviz.org/app_metadata": {
        stateCode: "recidiviz",
        allowedStates: ["US_NE"],
        externalId: "recidiviz-external-id",
      },
    },
    { extraHeaders: { [IMPERSONATED_EMAIL_HEADER_KEY]: fakeStaff[0].email } },
  );
}

async function setCaseNoteApproval(
  value: ApprovalValue,
  meetingId = fakeActiveMeeting.id,
) {
  await testPrismaClient.noteApproval.create({
    data: {
      meetingId,
      approverEmail: fakeStaff[0].email,
      section: NoteSection.CASE_NOTE,
      value,
      pipelineRunId: PIPELINE_RUN_ID,
    },
  });
}

async function createWriteback(status: CaseNoteWritebackStatus) {
  await testPrismaClient.caseNoteWriteback.create({
    data: {
      meetingId: fakeActiveMeeting.id,
      status,
      submittedFields: { previous: true },
      requestedByEmail: fakeStaff[0].email,
      requestedAt: new Date("2026-11-01"),
      completedAt: new Date("2026-11-01"),
    },
  });
}

function startOmsWrite(meetingId = fakeActiveMeeting.id) {
  return testTRPCClient.v1.meeting.startOmsWrite.mutate({
    meetingId,
    submittedFields: SUBMITTED_FIELDS,
  });
}

function getWriteback() {
  return testPrismaClient.caseNoteWriteback.findUnique({
    where: { meetingId: fakeActiveMeeting.id },
  });
}

beforeEach(async () => {
  await testGlobalPrismaClient.agencyConfig.create({
    data: { id: "base", version: 1, parentId: null, config: "version: 1" },
  });
  await setUSNEOmsWriteback(true);
  await testPrismaClient.meeting.update({
    where: { id: fakeActiveMeeting.id },
    data: { notetakingPipelineRunId: PIPELINE_RUN_ID },
  });
  await setCaseNoteApproval(ApprovalValue.APPROVED);
  await initFastifyAndSetUser(staffUser);
});

describe("meeting.startOmsWrite", () => {
  test("locks the case note and returns what the case triage request needs", async () => {
    const result = await startOmsWrite();

    expect(result).toEqual({
      caseNote: fakeActiveMeeting.caseNote,
      personType: "client",
      person: {
        stableExternalId: {
          id: fakeClients[0].stablePersonExternalId,
          type: fakeClients[0].stablePersonExternalIdType,
        },
        displayExternalId: {
          id: fakeClients[0].displayPersonExternalId,
          type: null,
        },
      },
      staffExternalId: TOKEN_EXTERNAL_ID,
    });

    expect(await getWriteback()).toMatchObject({
      status: CaseNoteWritebackStatus.IN_PROGRESS,
      submittedFields: SUBMITTED_FIELDS,
      requestedByEmail: fakeStaff[0].email,
      completedAt: null,
    });
  });

  test("throws NOT_FOUND for an unknown meeting", async () => {
    await expect(startOmsWrite("no-such-meeting")).rejects.toMatchObject({
      data: { code: "NOT_FOUND" },
    });
  });

  test("throws FORBIDDEN when the caller did not create the meeting", async () => {
    await expect(startOmsWrite(fakeMeetingStaff1.id)).rejects.toMatchObject({
      data: { code: "FORBIDDEN" },
    });
  });

  test("uses the impersonated user's staff ID while impersonating outside production", async () => {
    await impersonateStaff();

    const result = await startOmsWrite();

    expect(result.staffExternalId).toBe(fakeStaff[0].stableStaffExternalId);
    expect((await getWriteback())?.requestedByEmail).toBe(fakeStaff[0].email);
  });

  test("throws FORBIDDEN while impersonating in production", async () => {
    const originalDeployEnv = env.DEPLOY_ENV;
    env.DEPLOY_ENV = "production";
    try {
      await impersonateStaff();

      await expect(startOmsWrite()).rejects.toThrow(
        "OMS writes are not allowed while impersonating in production",
      );
      expect(await getWriteback()).toBeNull();
    } finally {
      env.DEPLOY_ENV = originalDeployEnv;
    }
  });

  test("throws PRECONDITION_FAILED when a state user's token has no external ID", async () => {
    await initFastifyAndSetUser({
      ...staffUser,
      "https://dashboard.recidiviz.org/app_metadata": { stateCode: "US_NE" },
    });

    await expect(startOmsWrite()).rejects.toThrow(
      "This account has no OMS staff ID",
    );
    expect(await getWriteback()).toBeNull();
  });

  test("matches the impersonated staff email case-insensitively", async () => {
    await impersonateStaff();
    await testPrismaClient.staff.update({
      where: { staffId: fakeStaff[0].staffId },
      data: { email: fakeStaff[0].email.toUpperCase() },
    });

    const result = await startOmsWrite();

    expect(result.staffExternalId).toBe(fakeStaff[0].stableStaffExternalId);
  });

  test("throws FORBIDDEN when the agency has writeback turned off", async () => {
    await setUSNEOmsWriteback(false);

    await expect(startOmsWrite()).rejects.toThrow(
      "OMS writeback is not enabled for this agency",
    );
  });

  test("returns the resident for a resident meeting", async () => {
    await testPrismaClient.meeting.update({
      where: { id: fakeResidentMeeting.id },
      data: {
        caseNote: "resident case note",
        notetakingPipelineRunId: PIPELINE_RUN_ID,
      },
    });
    await setCaseNoteApproval(ApprovalValue.APPROVED, fakeResidentMeeting.id);

    const result = await startOmsWrite(fakeResidentMeeting.id);

    expect(result).toMatchObject({
      personType: "resident",
      person: {
        stableExternalId: {
          id: fakeResidents[0].stablePersonExternalId,
          type: fakeResidents[0].stablePersonExternalIdType,
        },
        displayExternalId: {
          id: fakeResidents[0].displayPersonExternalId,
          type: null,
        },
      },
    });
  });

  test("throws PRECONDITION_FAILED when the meeting has no case note", async () => {
    await testPrismaClient.meeting.update({
      where: { id: fakeActiveMeeting.id },
      data: { caseNote: null },
    });

    await expect(startOmsWrite()).rejects.toThrow(
      "The meeting has no case note to write to the OMS",
    );
  });

  test("rejects submitted fields over the size limit", async () => {
    await expect(
      testTRPCClient.v1.meeting.startOmsWrite.mutate({
        meetingId: fakeActiveMeeting.id,
        submittedFields: { text: "x".repeat(100001) },
      }),
    ).rejects.toThrow("Submitted fields are too large");
    expect(await getWriteback()).toBeNull();
  });

  test("throws PRECONDITION_FAILED when the latest approval was withdrawn", async () => {
    await setCaseNoteApproval(ApprovalValue.UNAPPROVED);

    await expect(startOmsWrite()).rejects.toThrow(
      "The case note must be reviewed before it is written to the OMS",
    );
  });

  test("throws PRECONDITION_FAILED when the approval is for an earlier notetaking run", async () => {
    await testPrismaClient.meeting.update({
      where: { id: fakeActiveMeeting.id },
      data: { notetakingPipelineRunId: "notes-run-regenerated" },
    });

    await expect(startOmsWrite()).rejects.toThrow(
      "The case note must be reviewed before it is written to the OMS",
    );
  });

  test.each([
    PostMeetingProcessingStatus.TRANSCRIPTION_QUEUED,
    PostMeetingProcessingStatus.TRANSCRIPTION_IN_PROGRESS,
    PostMeetingProcessingStatus.NOTETAKING_QUEUED,
    PostMeetingProcessingStatus.NOTETAKING_IN_PROGRESS,
    PostMeetingProcessingStatus.EVALUATION_IN_PROGRESS,
  ])(
    "throws PRECONDITION_FAILED while the meeting is %s",
    async (postMeetingProcessingStatus) => {
      await testPrismaClient.meeting.update({
        where: { id: fakeActiveMeeting.id },
        data: { postMeetingProcessingStatus },
      });

      await expect(startOmsWrite()).rejects.toMatchObject({
        data: { code: "PRECONDITION_FAILED" },
        message:
          "The case note is being regenerated. Try again when it's ready.",
      });
      expect(await getWriteback()).toBeNull();
    },
  );

  test("starts the write once processing is completed", async () => {
    await testPrismaClient.meeting.update({
      where: { id: fakeActiveMeeting.id },
      data: {
        postMeetingProcessingStatus: PostMeetingProcessingStatus.COMPLETED,
      },
    });

    await startOmsWrite();

    expect(await getWriteback()).toMatchObject({
      status: CaseNoteWritebackStatus.IN_PROGRESS,
    });
  });

  test("throws PRECONDITION_FAILED when no staff record has the impersonated user's email", async () => {
    await impersonateStaff();
    await testPrismaClient.staff.update({
      where: { staffId: fakeStaff[0].staffId },
      data: { email: null },
    });

    await expect(startOmsWrite()).rejects.toThrow(
      "This account has no OMS staff ID",
    );
    expect(await getWriteback()).toBeNull();
  });

  test("throws PRECONDITION_FAILED when the impersonated user's staff record is inactive", async () => {
    await impersonateStaff();
    await testPrismaClient.staff.update({
      where: { staffId: fakeStaff[0].staffId },
      data: { isActive: false },
    });

    await expect(startOmsWrite()).rejects.toThrow(
      "This account has no OMS staff ID",
    );
    expect(await getWriteback()).toBeNull();
  });

  test.each([
    CaseNoteWritebackStatus.IN_PROGRESS,
    CaseNoteWritebackStatus.SUCCESS,
  ])("throws CONFLICT when a write is already %s", async (status) => {
    await createWriteback(status);

    await expect(startOmsWrite()).rejects.toMatchObject({
      data: { code: "CONFLICT" },
    });
    expect((await getWriteback())?.status).toBe(status);
  });

  test("takes over a FAILURE write for a retry", async () => {
    await createWriteback(CaseNoteWritebackStatus.FAILURE);

    await startOmsWrite();

    expect(await getWriteback()).toMatchObject({
      status: CaseNoteWritebackStatus.IN_PROGRESS,
      submittedFields: SUBMITTED_FIELDS,
      completedAt: null,
    });
  });

  test("lets only one of two simultaneous sends through", async () => {
    const results = await Promise.allSettled([
      startOmsWrite(),
      startOmsWrite(),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);
    expect(results.find((r) => r.status === "rejected")).toMatchObject({
      reason: { data: { code: "CONFLICT" } },
    });
  });
});

describe("meeting.reportOmsWriteResult", () => {
  const COMPLETED_AT = new Date("2026-11-02T14:02:00Z");

  function reportOmsWriteResult(
    status: "SUCCESS" | "FAILURE",
    { meetingId = fakeActiveMeeting.id } = {},
  ) {
    return testTRPCClient.v1.meeting.reportOmsWriteResult.mutate({
      meetingId,
      status,
      completedAt: COMPLETED_AT,
    });
  }

  test("records a successful write", async () => {
    await startOmsWrite();

    await reportOmsWriteResult(CaseNoteWritebackStatus.SUCCESS);

    expect(await getWriteback()).toMatchObject({
      status: CaseNoteWritebackStatus.SUCCESS,
      completedAt: COMPLETED_AT,
    });
  });

  test("records a failed write", async () => {
    await startOmsWrite();

    await reportOmsWriteResult(CaseNoteWritebackStatus.FAILURE);

    expect(await getWriteback()).toMatchObject({
      status: CaseNoteWritebackStatus.FAILURE,
      completedAt: COMPLETED_AT,
    });
  });

  test("throws CONFLICT when the meeting was never sent", async () => {
    await expect(
      reportOmsWriteResult(CaseNoteWritebackStatus.SUCCESS),
    ).rejects.toMatchObject({ data: { code: "CONFLICT" } });
  });

  test.each([CaseNoteWritebackStatus.SUCCESS, CaseNoteWritebackStatus.FAILURE])(
    "throws CONFLICT and keeps the write unchanged when it is already %s",
    async (status) => {
      await createWriteback(status);
      const before = await getWriteback();

      await expect(
        reportOmsWriteResult(CaseNoteWritebackStatus.FAILURE),
      ).rejects.toMatchObject({ data: { code: "CONFLICT" } });
      expect(await getWriteback()).toEqual(before);
    },
  );

  test("throws NOT_FOUND for an unknown meeting", async () => {
    await expect(
      reportOmsWriteResult(CaseNoteWritebackStatus.SUCCESS, {
        meetingId: "no-such-meeting",
      }),
    ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
  });

  test("throws FORBIDDEN when the caller did not create the meeting", async () => {
    await expect(
      reportOmsWriteResult(CaseNoteWritebackStatus.SUCCESS, {
        meetingId: fakeMeetingStaff1.id,
      }),
    ).rejects.toMatchObject({ data: { code: "FORBIDDEN" } });
  });

  test("throws FORBIDDEN while impersonating in production", async () => {
    await startOmsWrite();
    const originalDeployEnv = env.DEPLOY_ENV;
    env.DEPLOY_ENV = "production";
    try {
      await impersonateStaff();

      await expect(
        reportOmsWriteResult(CaseNoteWritebackStatus.FAILURE),
      ).rejects.toThrow(
        "OMS writes are not allowed while impersonating in production",
      );
      expect((await getWriteback())?.status).toBe(
        CaseNoteWritebackStatus.IN_PROGRESS,
      );
    } finally {
      env.DEPLOY_ENV = originalDeployEnv;
    }
  });

  test("records the result while impersonating outside production", async () => {
    await impersonateStaff();
    await startOmsWrite();

    await reportOmsWriteResult(CaseNoteWritebackStatus.SUCCESS);

    expect((await getWriteback())?.status).toBe(
      CaseNoteWritebackStatus.SUCCESS,
    );
  });

  test("still records the result after writeback is turned off mid-write", async () => {
    await startOmsWrite();
    await setUSNEOmsWriteback(false);

    await reportOmsWriteResult(CaseNoteWritebackStatus.SUCCESS);

    expect((await getWriteback())?.status).toBe(
      CaseNoteWritebackStatus.SUCCESS,
    );
  });
});

describe("meeting.updateNotes while the case note is written to the OMS", () => {
  function updateNotes(fields: {
    caseNote?: string;
    userNotepadNotes?: string;
    actionItems?: string[];
  }) {
    return testTRPCClient.v1.meeting.updateNotes.mutate({
      meetingId: fakeActiveMeeting.id,
      ...fields,
    });
  }

  function getMeeting() {
    return testPrismaClient.meeting.findUniqueOrThrow({
      where: { id: fakeActiveMeeting.id },
      select: { caseNote: true, userNotepadNotes: true, actionItems: true },
    });
  }

  test.each([
    CaseNoteWritebackStatus.IN_PROGRESS,
    CaseNoteWritebackStatus.SUCCESS,
  ])(
    "throws CONFLICT for a changed case note when the write is %s",
    async (status) => {
      await createWriteback(status);

      await expect(updateNotes({ caseNote: "edited" })).rejects.toMatchObject({
        data: { code: "CONFLICT" },
      });
      expect((await getMeeting()).caseNote).toBe(fakeActiveMeeting.caseNote);
    },
  );

  test.each([
    CaseNoteWritebackStatus.IN_PROGRESS,
    CaseNoteWritebackStatus.SUCCESS,
  ])(
    "accepts the unchanged case note and edits the rest when the write is %s",
    async (status) => {
      await createWriteback(status);

      await updateNotes({
        caseNote: fakeActiveMeeting.caseNote,
        userNotepadNotes: "new notepad",
        actionItems: ["new action item"],
      });

      expect(await getMeeting()).toEqual({
        caseNote: fakeActiveMeeting.caseNote,
        userNotepadNotes: "new notepad",
        actionItems: ["new action item"],
      });
    },
  );

  test("lets the case note be edited again after a FAILURE write", async () => {
    await createWriteback(CaseNoteWritebackStatus.FAILURE);

    await updateNotes({ caseNote: "edited after failure" });

    expect((await getMeeting()).caseNote).toBe("edited after failure");
  });
});

describe("meeting.getDetails", () => {
  function getDetails() {
    return testTRPCClient.v1.meeting.getDetails.query({
      meetingId: fakeActiveMeeting.id,
    });
  }

  test("returns null before the case note is sent", async () => {
    expect((await getDetails()).caseNoteWriteback).toBeNull();
  });

  test("returns the write record once the case note is sent", async () => {
    await createWriteback(CaseNoteWritebackStatus.FAILURE);

    expect((await getDetails()).caseNoteWriteback).toEqual({
      status: CaseNoteWritebackStatus.FAILURE,
      submittedFields: { previous: true },
      requestedByEmail: fakeStaff[0].email,
      requestedAt: new Date("2026-11-01"),
      completedAt: new Date("2026-11-01"),
    });
  });
});
