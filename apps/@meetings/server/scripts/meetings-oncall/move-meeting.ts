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

/**
 * Moves a meeting recorded under the wrong client or resident to the right
 * one. The move clears the notes written for the old person; the caller then
 * reprocesses the meeting to write new ones.
 */

import {
  Client,
  NoteSection,
  PostMeetingProcessingStatus,
  Prisma,
  PrismaClient,
} from "~@meetings/prisma/client";

export const PERSON_TYPES = ["client", "resident"] as const;
export type PersonType = (typeof PERSON_TYPES)[number];

/** A Client or Resident row. personId is a decimal string, as JSON has no BigInt. */
export interface PersonRef {
  type: PersonType;
  personId: string;
}

export interface MovePerson extends PersonRef {
  pseudonymizedId: string;
  displayPersonExternalId: string;
}

/** What the move would change, shown to the operator before they apply it. */
export interface MeetingMovePreview {
  current: MovePerson | null;
  /** Null when no such person exists in this state's database. */
  target: MovePerson | null;
  sameAsCurrent: boolean;
  endTime: Date | null;
  postMeetingProcessingStatus: PostMeetingProcessingStatus;
  caseNoteEditedAt: Date | null;
  actionItemsEditedAt: Date | null;
  noteApproved: boolean;
  /** Why the move is refused, or null when it can go ahead. */
  blocker: string | null;
  /** The reprocess step that regenerates the notes after the move. */
  reprocessStep: "transcription" | "notetaking";
}

// Stitching no longer runs, so its statuses are stuck rather than in flight.
const IN_FLIGHT_STATUSES: PostMeetingProcessingStatus[] = [
  "TRANSCRIPTION_QUEUED",
  "TRANSCRIPTION_IN_PROGRESS",
  "NOTETAKING_QUEUED",
  "NOTETAKING_IN_PROGRESS",
  "EVALUATION_IN_PROGRESS",
];

const NO_TRANSCRIPT_STATUSES: PostMeetingProcessingStatus[] = [
  "NOT_STARTED",
  "STITCHING_QUEUED",
  "STITCHING_IN_PROGRESS",
  "STITCHING_ERROR",
  "TRANSCRIPTION_ERROR",
];

const personSelect = {
  personId: true,
  pseudonymizedId: true,
  displayPersonExternalId: true,
} as const;

function toMovePerson(
  type: PersonType,
  person: Pick<Client, keyof typeof personSelect> | null,
): MovePerson | null {
  return person && { ...person, type, personId: person.personId.toString() };
}

/**
 * Returns what moving meetingId to target would change, without writing
 * anything. Throws when the meeting is missing.
 */
export async function previewMeetingMove(
  prisma: Prisma.TransactionClient,
  meetingId: string,
  target: PersonRef,
): Promise<MeetingMovePreview> {
  const meeting = await prisma.meeting.findUnique({
    where: { id: meetingId },
    select: {
      endTime: true,
      postMeetingProcessingStatus: true,
      caseNoteEditedAt: true,
      actionItemsEditedAt: true,
      transcriptDeletedAt: true,
      notetakingPipelineRunId: true,
      client: { select: personSelect },
      resident: { select: personSelect },
    },
  });
  if (!meeting) {
    throw new Error(`Meeting ${meetingId} not found`);
  }

  const where = { personId: BigInt(target.personId) };
  const targetPerson =
    target.type === "client"
      ? await prisma.client.findUnique({ where, select: personSelect })
      : await prisma.resident.findUnique({ where, select: personSelect });

  // As in the app, the newest approval row per section for the current run decides.
  const approvals = meeting.notetakingPipelineRunId
    ? await prisma.noteApproval.findMany({
        where: {
          meetingId: { equals: meetingId },
          pipelineRunId: { equals: meeting.notetakingPipelineRunId },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { section: true, value: true },
      })
    : [];

  // Same test as isCaseNoteLocked: a note already written to OMS can't be cleared.
  const writeback = await prisma.caseNoteWriteback.findUnique({
    where: { meetingId },
    select: { status: true },
  });
  const sentToOms = !!writeback && writeback.status !== "FAILURE";

  const current =
    toMovePerson("client", meeting.client) ??
    toMovePerson("resident", meeting.resident);

  const status = meeting.postMeetingProcessingStatus;
  const sameAsCurrent =
    current?.type === target.type && current.personId === target.personId;
  const noteApproved = Object.values(NoteSection).some(
    (section) =>
      approvals.find((row) => row.section === section)?.value === "APPROVED",
  );

  return {
    current,
    target: toMovePerson(target.type, targetPerson),
    sameAsCurrent,
    endTime: meeting.endTime,
    postMeetingProcessingStatus: status,
    caseNoteEditedAt: meeting.caseNoteEditedAt,
    actionItemsEditedAt: meeting.actionItemsEditedAt,
    noteApproved,
    blocker:
      (!targetPerson && "the target was not found in this state's database") ||
      (sameAsCurrent && "it already belongs to that person") ||
      (noteApproved &&
        "the officer has approved its notes and must unapprove them first") ||
      (sentToOms && "its case note was already written to OMS") ||
      (!meeting.endTime && "it has not ended yet") ||
      (IN_FLIGHT_STATUSES.includes(status) &&
        "post-meeting processing is still running") ||
      (meeting.transcriptDeletedAt &&
        "its transcript was redacted, so its notes can't be regenerated") ||
      null,
    reprocessStep: NO_TRANSCRIPT_STATUSES.includes(status)
      ? "transcription"
      : "notetaking",
  };
}

/**
 * Points the meeting at target, setting one of clientId and residentId and
 * nulling the other, and returns the person it moved from and to and the
 * reprocess step that regenerates its notes.
 *
 * The notes name the old person, so this also clears the case note, staff
 * feedback and edit stamps, soft-deletes the action items, and marks the
 * meeting queued for the reprocess step. Until reprocessing writes new notes,
 * including when queueing it fails, nobody sees or approves the old ones. The
 * generated note stays on its notetaking run for restore-case-note.
 *
 * Args:
 *   prisma: client for the meeting's state database.
 *   meetingId: the meeting to move.
 *   target: the person the meeting belongs to.
 *   expected: the current person and note edit times from the preview the
 *     operator approved. This throws, writing nothing, if any has changed.
 *
 * Also throws, writing nothing, whenever the preview has a blocker.
 */
export async function moveMeeting(
  prisma: PrismaClient,
  meetingId: string,
  target: PersonRef,
  expected: {
    current: PersonRef | null;
    caseNoteEditedAt: Date | null;
    actionItemsEditedAt: Date | null;
  },
): Promise<{
  from: MovePerson | null;
  to: MovePerson;
  reprocessStep: MeetingMovePreview["reprocessStep"];
}> {
  return prisma.$transaction(async (tx) => {
    // Blocks new approvals until commit, so none lands between the check and the move.
    await tx.$executeRaw`LOCK TABLE "NoteApproval" IN SHARE MODE`;
    const preview = await previewMeetingMove(tx, meetingId, target);
    if (preview.blocker || !preview.target) {
      throw new Error(
        `Meeting ${meetingId} was not moved: ${preview.blocker}. Nothing was written.`,
      );
    }

    const personIdOf = (person: PersonRef | null, type: PersonType) =>
      person?.type === type ? BigInt(person.personId) : null;
    const { count } = await tx.meeting.updateMany({
      where: {
        id: { equals: meetingId },
        clientId: { equals: personIdOf(expected.current, "client") },
        residentId: { equals: personIdOf(expected.current, "resident") },
        caseNoteEditedAt: { equals: expected.caseNoteEditedAt },
        actionItemsEditedAt: { equals: expected.actionItemsEditedAt },
        postMeetingProcessingStatus: {
          equals: preview.postMeetingProcessingStatus,
        },
      },
      data: {
        clientId: personIdOf(target, "client"),
        residentId: personIdOf(target, "resident"),
        postMeetingProcessingStatus:
          preview.reprocessStep === "transcription"
            ? "TRANSCRIPTION_QUEUED"
            : "NOTETAKING_QUEUED",
        caseNote: null,
        actionItems: Prisma.DbNull,
        structuredActionItems: Prisma.DbNull,
        staffFeedback: Prisma.DbNull,
        staffFeedbackGeneratedAt: null,
        caseNoteEditedAt: null,
        actionItemsEditedAt: null,
      },
    });
    if (count !== 1) {
      throw new Error(
        `Meeting ${meetingId} changed since the preview loaded (its person, note edits, or processing status). Nothing was written; preview again.`,
      );
    }
    await tx.meetingActionItem.updateMany({
      where: { meetingId: { equals: meetingId }, deleted: { equals: false } },
      data: { deleted: true, deletedAt: new Date() },
    });

    return {
      from: preview.current,
      to: preview.target,
      reprocessStep: preview.reprocessStep,
    };
  });
}
