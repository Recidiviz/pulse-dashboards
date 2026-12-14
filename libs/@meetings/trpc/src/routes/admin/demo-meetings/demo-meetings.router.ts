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

import { TRPCError } from "@trpc/server";
import { createHash } from "crypto";
import { z } from "zod";

import {
  DEMO_SEED_MEETING_ID_PREFIXES,
  DEMO_SEED_STAFF_EMAIL,
  getPrismaClientForStateCode,
} from "~@meetings/prisma";
import { StateCode } from "~@meetings/prisma/client";
import { deleteRecordingFiles } from "~@meetings/tasks";
import { adminProcedure, router } from "~@meetings/trpc/init";
import { logger } from "~server-setup-plugin/logger";

const DEMO = StateCode.US_DEMO;

// Local dev and tests keep every state in one database, so the person's state
// decides whether a meeting is a demo meeting, not the database alone.
const WITH_DEMO_PERSON = {
  OR: [{ client: { stateCode: DEMO } }, { resident: { stateCode: DEMO } }],
};

// A sample has both the seed owner and a seed id, so a real meeting created
// by that account can still be listed and deleted.
const IS_SAMPLE = {
  staffEmail: DEMO_SEED_STAFF_EMAIL,
  OR: DEMO_SEED_MEETING_ID_PREFIXES.map((p) => ({ id: { startsWith: p } })),
};

const personName = { select: { givenNames: true, surname: true } };

export const demoMeetingsRouter = router({
  /** Every US_DEMO meeting except the built-in samples, newest first. */
  list: adminProcedure.query(async () => {
    const meetings = await getPrismaClientForStateCode(DEMO).meeting.findMany({
      where: {
        NOT: IS_SAMPLE,
        ...WITH_DEMO_PERSON,
      },
      orderBy: { startTime: "desc" },
      select: {
        id: true,
        startTime: true,
        meetingType: true,
        staffEmail: true,
        postMeetingProcessingStatus: true,
        client: personName,
        resident: personName,
      },
    });
    return meetings.map(
      ({ client, resident, postMeetingProcessingStatus, ...meeting }) => {
        const person = client ?? resident;
        return {
          ...meeting,
          personName: person ? `${person.givenNames} ${person.surname}` : null,
          processingFailed: postMeetingProcessingStatus.endsWith("_ERROR"),
        };
      },
    );
  }),

  /** Deletes a US_DEMO meeting, but never a built-in sample, and everything stored for it. */
  delete: adminProcedure
    .input(z.object({ meetingId: z.string().min(1) }))
    .mutation(async ({ ctx, input: { meetingId } }) => {
      const prisma = getPrismaClientForStateCode(DEMO);
      // The audit lines carry ids and a hash of the caller's email, never
      // names or record contents.
      const audit = {
        meetingId,
        actorHash: createHash("sha256").update(ctx.user.email).digest("hex"),
      };
      const deny = (reason: string, message: string) => {
        logger.warning("Demo meeting delete denied", { ...audit, reason });
        return new TRPCError({ code: "FORBIDDEN", message });
      };

      // The same filter as the list, plus a folder check that keeps the
      // storage delete below inside this meeting's own US_DEMO folder.
      const meeting = await prisma.meeting.findFirst({
        where: {
          id: meetingId,
          recordingsFolderPath: `${DEMO}/${meetingId}`,
          NOT: IS_SAMPLE,
          ...WITH_DEMO_PERSON,
        },
        select: {
          postMeetingProcessingStatus: true,
          recordingsGCSBucket: true,
          recordingsFolderPath: true,
          finalRecordingGCSPath: true,
        },
      });
      if (!meeting) {
        throw deny(
          "not_deletable",
          "Only US_DEMO meetings other than the built-in samples can be deleted",
        );
      }

      // A queued or running job would write rows for the meeting after it is
      // gone.
      if (/_(QUEUED|IN_PROGRESS)$/.test(meeting.postMeetingProcessingStatus)) {
        throw deny(
          "processing",
          "This meeting is still processing. Try again when it finishes.",
        );
      }

      // The storage delete below only covers the folder, so a final recording
      // kept anywhere else would outlive the meeting.
      if (
        meeting.finalRecordingGCSPath &&
        !meeting.finalRecordingGCSPath.startsWith(
          `${meeting.recordingsFolderPath}/`,
        )
      ) {
        throw deny(
          "recording_outside_folder",
          "This meeting's recording is stored outside its folder, so it can't be deleted here.",
        );
      }

      // Storage first: if it fails the meeting stays listed and the delete
      // can be retried, where the reverse order would orphan the files. The
      // trailing slash stops "US_DEMO/meeting-1" matching meeting-10's files.
      await deleteRecordingFiles(
        meeting.recordingsGCSBucket,
        `${meeting.recordingsFolderPath}/`,
      );

      // Rows keyed by meeting id without a foreign key go too; for a demo
      // meeting they are not history worth keeping.
      await prisma.$transaction([
        prisma.utterance.deleteMany({
          where: { transcription: { meetingId } },
        }),
        prisma.transcription.deleteMany({ where: { meetingId } }),
        prisma.meetingActionItem.deleteMany({ where: { meetingId } }),
        prisma.notetakingAgentExecution.deleteMany({
          where: { pipelineRun: { meetingId } },
        }),
        // Evaluation runs cascade from their pipeline run.
        prisma.notetakingPipelineRun.deleteMany({ where: { meetingId } }),
        prisma.outputVote.deleteMany({ where: { meetingId } }),
        prisma.noteApproval.deleteMany({ where: { meetingId } }),
        prisma.meetingReviewOutcome.deleteMany({ where: { meetingId } }),
        prisma.meeting.delete({ where: { id: meetingId } }),
      ]);

      logger.info("Demo meeting deleted", audit);
    }),
});
