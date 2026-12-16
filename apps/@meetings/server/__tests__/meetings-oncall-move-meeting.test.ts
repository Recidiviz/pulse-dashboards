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

import {
  moveMeeting,
  PersonRef,
  previewMeetingMove,
} from "~@meetings/server/scripts/meetings-oncall/move-meeting";
import { testPrismaClient as prisma } from "~@meetings/server/test/setup";
import { fakeClient, fakeMeeting } from "~@meetings/server/test/setup/seed";

const person = (id: number) => ({
  personId: BigInt(id),
  stablePersonExternalId: `ext-${id}`,
  pseudonymizedId: `pid-${id}`,
  displayPersonExternalId: `display-ext-${id}`,
});
const otherClient = { ...fakeClient, ...person(2) };
const resident = {
  ...person(3),
  stateCode: fakeClient.stateCode,
  stablePersonExternalIdType: fakeClient.stablePersonExternalIdType,
  givenNames: "Test",
  surname: "Resident",
  facilityId: "facility-1",
  lastImportedAt: new Date(0),
};

const meetingId = fakeMeeting.id;
const endTime = new Date("2026-11-20T17:00:00Z");
const toOtherClient: PersonRef = { type: "client", personId: "2" };
const toResident: PersonRef = { type: "resident", personId: "3" };
const expected = {
  current: { type: "client", personId: "1" } as PersonRef,
  caseNoteEditedAt: null,
  actionItemsEditedAt: null,
};

const approval = (value: "APPROVED" | "UNAPPROVED", createdAt: string) =>
  prisma.noteApproval.create({
    data: {
      meetingId,
      pipelineRunId: "run-1",
      section: "CASE_NOTE",
      approverEmail: fakeMeeting.staffEmail,
      value,
      createdAt: new Date(createdAt),
    },
  });
const updateMeeting = (
  data: Parameters<typeof prisma.meeting.update>[0]["data"],
) => prisma.meeting.update({ where: { id: meetingId }, data });
const getMeeting = () =>
  prisma.meeting.findUniqueOrThrow({ where: { id: meetingId } });

beforeEach(async () => {
  await prisma.client.create({ data: otherClient });
  await prisma.resident.create({ data: resident });
  await updateMeeting({
    endTime,
    postMeetingProcessingStatus: "COMPLETED",
    notetakingPipelineRunId: "run-1",
  });
});

describe("previewMeetingMove", () => {
  test("describes the current and target person and the meeting's state", async () => {
    expect(await previewMeetingMove(prisma, meetingId, toResident)).toEqual({
      current: {
        type: "client",
        personId: "1",
        pseudonymizedId: fakeClient.pseudonymizedId,
        displayPersonExternalId: fakeClient.displayPersonExternalId,
      },
      target: {
        type: "resident",
        personId: "3",
        pseudonymizedId: "pid-3",
        displayPersonExternalId: "display-ext-3",
      },
      sameAsCurrent: false,
      endTime,
      postMeetingProcessingStatus: "COMPLETED",
      caseNoteEditedAt: null,
      actionItemsEditedAt: null,
      noteApproved: false,
      blocker: null,
      reprocessStep: "notetaking",
    });
  });

  test("flags a target that is the current person, or is missing", async () => {
    const same = await previewMeetingMove(prisma, meetingId, expected.current);
    expect(same.sameAsCurrent).toBe(true);

    const missing = await previewMeetingMove(prisma, meetingId, {
      type: "resident",
      personId: "2",
    });
    expect(missing.target).toBeNull();
  });
});

describe("moveMeeting", () => {
  test("moves a client meeting to another client, then to a resident", async () => {
    await approval("APPROVED", "2026-11-21T00:00:00Z");
    await approval("UNAPPROVED", "2026-11-22T00:00:00Z");
    await updateMeeting({
      caseNote: "Met with the old person.",
      actionItems: ["Call the old person"],
      staffFeedback: {
        whatYouDidWell: ["Built rapport"],
        growthOpportunities: [],
      },
    });
    await prisma.meetingActionItem.create({
      data: {
        meetingId,
        assignee: "officer",
        generatedTask: "Call the old person",
        evidenceQuotes: [],
        completed: false,
        deleted: false,
        pipelineRunId: "run-1",
      },
    });

    const moved = await moveMeeting(prisma, meetingId, toOtherClient, expected);
    expect(moved.from?.pseudonymizedId).toBe(fakeClient.pseudonymizedId);
    expect(moved.to.pseudonymizedId).toBe("pid-2");
    expect(await getMeeting()).toMatchObject({
      clientId: BigInt(2),
      residentId: null,
      postMeetingProcessingStatus: "NOTETAKING_QUEUED",
      caseNote: null,
      actionItems: null,
      staffFeedback: null,
    });
    expect(
      await prisma.meetingActionItem.findMany({ where: { meetingId } }),
    ).toEqual([expect.objectContaining({ deleted: true })]);

    await updateMeeting({ postMeetingProcessingStatus: "COMPLETED" });
    await moveMeeting(prisma, meetingId, toResident, {
      ...expected,
      current: toOtherClient,
    });
    expect(await getMeeting()).toMatchObject({
      clientId: null,
      residentId: BigInt(3),
    });
  });

  test("regenerates by transcription when the meeting has no transcript", async () => {
    await updateMeeting({ postMeetingProcessingStatus: "TRANSCRIPTION_ERROR" });
    const moved = await moveMeeting(prisma, meetingId, toOtherClient, expected);
    expect(moved.reprocessStep).toBe("transcription");
    expect((await getMeeting()).postMeetingProcessingStatus).toBe(
      "TRANSCRIPTION_QUEUED",
    );
  });

  test.each([
    [
      "a note section is approved",
      () => approval("APPROVED", "2026-11-21T00:00:00Z"),
      toOtherClient,
      /approved/,
    ],
    [
      "the case note was written to OMS",
      () =>
        prisma.caseNoteWriteback.create({
          data: {
            meetingId,
            status: "SUCCESS",
            submittedFields: {},
            requestedByEmail: fakeMeeting.staffEmail,
            requestedAt: new Date(),
          },
        }),
      toOtherClient,
      /written to OMS/,
    ],
    [
      "processing is in flight",
      () => updateMeeting({ postMeetingProcessingStatus: "NOTETAKING_QUEUED" }),
      toOtherClient,
      /still running/,
    ],
    [
      "the meeting has not ended",
      () => updateMeeting({ endTime: null }),
      toOtherClient,
      /has not ended/,
    ],
    [
      "the transcript was redacted",
      () => updateMeeting({ transcriptDeletedAt: new Date() }),
      toOtherClient,
      /redacted/,
    ],
    [
      "the target is missing",
      async () => undefined,
      { type: "resident", personId: "2" } as PersonRef,
      /not found/,
    ],
    [
      "the note was edited after the preview",
      () => updateMeeting({ caseNoteEditedAt: new Date() }),
      toOtherClient,
      /changed since the preview/,
    ],
    [
      "action items were edited after the preview",
      () => updateMeeting({ actionItemsEditedAt: new Date() }),
      toOtherClient,
      /changed since the preview/,
    ],
    [
      "the person changed after the preview",
      () => updateMeeting({ clientId: null, residentId: BigInt(3) }),
      toOtherClient,
      /changed since the preview/,
    ],
  ])("writes nothing when %s", async (_name, arrange, target, message) => {
    await arrange();
    const before = await getMeeting();

    await expect(
      moveMeeting(prisma, meetingId, target, expected),
    ).rejects.toThrow(message);
    expect(await getMeeting()).toEqual(before);
  });
});
