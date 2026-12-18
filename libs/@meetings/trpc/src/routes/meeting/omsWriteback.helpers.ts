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
  ApprovalValue,
  CaseNoteWritebackStatus,
  NoteSection,
  PostMeetingProcessingStatus,
  Prisma,
  PrismaClient,
} from "~@meetings/prisma/client";

const PROCESSING_STATUSES: ReadonlySet<PostMeetingProcessingStatus> = new Set([
  PostMeetingProcessingStatus.STITCHING_QUEUED,
  PostMeetingProcessingStatus.STITCHING_IN_PROGRESS,
  PostMeetingProcessingStatus.TRANSCRIPTION_QUEUED,
  PostMeetingProcessingStatus.TRANSCRIPTION_IN_PROGRESS,
  PostMeetingProcessingStatus.NOTETAKING_QUEUED,
  PostMeetingProcessingStatus.NOTETAKING_IN_PROGRESS,
  PostMeetingProcessingStatus.EVALUATION_IN_PROGRESS,
]);

export function isMeetingProcessing(
  status: PostMeetingProcessingStatus,
): boolean {
  return PROCESSING_STATUSES.has(status);
}

const personExternalIdSelect = {
  stablePersonExternalId: true,
  stablePersonExternalIdType: true,
  displayPersonExternalId: true,
} as const;

export async function getMeetingForOmsWrite(
  prisma: PrismaClient,
  meetingId: string,
) {
  return prisma.meeting.findUnique({
    where: { id: meetingId },
    select: {
      staffEmail: true,
      caseNote: true,
      notetakingPipelineRunId: true,
      postMeetingProcessingStatus: true,
      client: { select: personExternalIdSelect },
      resident: { select: personExternalIdSelect },
    },
  });
}

export async function getCaseNoteWriteback(
  prisma: PrismaClient,
  meetingId: string,
) {
  return prisma.caseNoteWriteback.findUnique({
    where: { meetingId },
    select: {
      status: true,
      submittedFields: true,
      requestedByEmail: true,
      requestedAt: true,
      completedAt: true,
    },
  });
}

export async function getStaffExternalId(
  prisma: PrismaClient,
  email: string,
): Promise<string | null> {
  const staff = await prisma.staff.findFirst({
    where: { email: { equals: email, mode: "insensitive" }, isActive: true },
    orderBy: { staffId: "asc" },
    select: { stableStaffExternalId: true },
  });
  return staff?.stableStaffExternalId ?? null;
}

export async function isCaseNoteLocked(
  prisma: PrismaClient,
  meetingId: string,
): Promise<boolean> {
  const writeback = await prisma.caseNoteWriteback.findUnique({
    where: { meetingId },
    select: { status: true },
  });
  return !!writeback && writeback.status !== CaseNoteWritebackStatus.FAILURE;
}

export async function isCaseNoteApproved(
  prisma: PrismaClient,
  meetingId: string,
  pipelineRunId: string,
): Promise<boolean> {
  const latest = await prisma.noteApproval.findFirst({
    where: { meetingId, pipelineRunId, section: NoteSection.CASE_NOTE },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { value: true },
  });
  return latest?.value === ApprovalValue.APPROVED;
}

export async function claimCaseNoteWriteback(
  prisma: PrismaClient,
  {
    meetingId,
    submittedFields,
    requestedByEmail,
  }: {
    meetingId: string;
    submittedFields: PrismaJson.OmsWritebackSubmittedFields;
    requestedByEmail: string;
  },
): Promise<boolean> {
  const claim = {
    status: CaseNoteWritebackStatus.IN_PROGRESS,
    submittedFields,
    requestedByEmail,
    requestedAt: new Date(),
    completedAt: null,
  };

  // Create rather than check-then-create, so the unique index on
  // meetingId decides which of two simultaneous calls wins.
  try {
    await prisma.caseNoteWriteback.create({
      data: { meetingId, ...claim },
    });
    return true;
  } catch (e) {
    // P2002 is the unique constraint violation: the meeting already has a record.
    if (
      !(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
    ) {
      throw e;
    }
  }

  // The meeting has been sent before. Only a FAILURE write may be retried; IN_PROGRESS and SUCCESS
  // don't match the filter, so count is 0. The status check and the update run as one statement,
  // so of two simultaneous retries only the first sees FAILURE.
  const { count } = await prisma.caseNoteWriteback.updateMany({
    where: { meetingId, status: CaseNoteWritebackStatus.FAILURE },
    data: claim,
  });
  return count > 0;
}

export async function completeCaseNoteWriteback(
  prisma: PrismaClient,
  {
    meetingId,
    status,
    completedAt,
  }: {
    meetingId: string;
    status:
      | typeof CaseNoteWritebackStatus.SUCCESS
      | typeof CaseNoteWritebackStatus.FAILURE;
    completedAt: Date;
  },
): Promise<boolean> {
  const { count } = await prisma.caseNoteWriteback.updateMany({
    where: { meetingId, status: CaseNoteWritebackStatus.IN_PROGRESS },
    data: {
      status,
      completedAt,
    },
  });
  return count > 0;
}
