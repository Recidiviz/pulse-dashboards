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

import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { Prisma } from "~@meetings/prisma/client";
import env from "~@meetings/trpc/env";
import { auth0Procedure, router } from "~@meetings/trpc/init";
import {
  createMeetingInputSchema,
  getMeetingsInputSchema,
  listInputSchema,
  listSortSchema,
  submitCNIVoteInputSchema,
  submitCNIVoteMessageInputSchema,
} from "~@meetings/trpc/routes/client/client.schema";
import {
  createMeetingForPerson,
  enrichPersonWithMeetingInfo,
  getMeetingsForPerson,
  listPersonsWithMeetingInfo,
  resolvePersonId,
} from "~@meetings/trpc/routes/meeting.helpers";
import { AuthUser } from "~@meetings/trpc/types";

// Remember to bump the buster version in AuthenticatedApp when adding new fields
const querySelect = {
  givenNames: true,
  surname: true,
  displayPersonExternalId: true,
  personId: true,
  pseudonymizedId: true,
  supervisionType: true,
  staffEmails: true,
  meetings: {
    orderBy: {
      startTime: "desc",
    },
    select: {
      id: true,
      staffEmail: true,
      endTime: true,
      startTime: true,
      caseNote: true,
    },
  },
  caseNoteInsightsSummaries: true,
  supervisionLocation: true,
  supervisionLevel: true,
  expirationDate: true,
  lastRiskAssessmentDate: true,
  isSexOffenseCase: true,
} satisfies Prisma.ClientSelect;

function onMyCaseload(email: string): Prisma.Sql {
  return Prisma.sql`${email} = ANY(p."staffEmails")`;
}

function assertCanSubmitCNIFeedback(user: AuthUser) {
  if (
    env.DEPLOY_ENV === "production" &&
    (user.isRecidivizUser || user.impersonatedBy)
  ) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Recidiviz users may not give CNI feedback in production",
    });
  }
}

type ListSort = z.infer<typeof listSortSchema> | undefined;
function getSecondaryOrderBy(
  sortBy: NonNullable<ListSort>["sortBy"],
  sortDirection: NonNullable<ListSort>["sortDirection"],
): Prisma.Sql {
  const dirSql = sortDirection === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;

  switch (sortBy) {
    case "lastMeeting":
      return Prisma.sql`MAX(m."startTime") ${dirSql} NULLS LAST, p."personId" ASC`;
    case "id":
      return Prisma.sql`p."displayPersonExternalId" ${dirSql}`;
    case "supervisionType":
      return Prisma.sql`p."supervisionType" ${dirSql}`;
    case "name":
      return Prisma.sql`p."surname" ${dirSql}, p."givenNames" ${dirSql}`;
    default:
      return Prisma.sql`p."givenNames" ${dirSql}, p."surname" ${dirSql}`;
  }
}

export const clientRouter = router({
  createMeeting: auth0Procedure
    .input(createMeetingInputSchema)
    .mutation(
      async ({
        input: {
          clientId,
          startTime,
          timeZone,
          meetingId,
          meetingType,
          meetingTypeCategory,
          recordingSource,
        },
        ctx: { prisma, user, stateCode, req },
      }) => {
        return createMeetingForPerson({
          prisma,
          user,
          personId: await resolvePersonId({
            prisma,
            log: req.log,
            personType: "client",
            personId: clientId,
          }),
          meetingId,
          meetingType,
          meetingTypeCategory,
          recordingSource,
          startTime,
          timeZone,
          personType: "client",
          stateCode,
        });
      },
    ),
  getMeetings: auth0Procedure
    .input(getMeetingsInputSchema)
    .query(async ({ input: { clientId }, ctx: { prisma, user } }) => {
      return getMeetingsForPerson({
        prisma,
        user,
        personId: clientId,
        personType: "client",
      });
    }),

  list: auth0Procedure
    .input(listInputSchema)
    .query(async ({ input, ctx: { prisma, user } }) => {
      const { cursor, filters, sort, ...rest } = input ?? {};
      // `cursor` from the client is actually a page number (see schema). Map
      // it onto `page` so downstream code uses the accurate name.
      const effectiveInput = {
        ...rest,
        filters,
        sort,
        ...(cursor !== undefined ? { page: cursor } : {}),
      };

      const email = user.email.toLowerCase();

      const caseloadFilter = filters?.caseload ?? "all";
      let additionalWhere: Prisma.Sql | undefined;
      if (caseloadFilter === "mine") {
        additionalWhere = Prisma.sql`AND ${onMyCaseload(email)}`;
      } else if (caseloadFilter === "others") {
        additionalWhere = Prisma.sql`AND NOT (${onMyCaseload(email)})`;
      }

      const caseloadSort = sort?.caseload ?? "all";
      let additionalOrderBy: Prisma.Sql | undefined;
      if (caseloadSort === "mine") {
        additionalOrderBy = Prisma.sql`${onMyCaseload(email)} DESC`;
      } else if (caseloadSort === "others") {
        additionalOrderBy = Prisma.sql`${onMyCaseload(email)} ASC`;
      }

      const result = await listPersonsWithMeetingInfo({
        prisma,
        user,
        personType: "client",
        input: effectiveInput,
        getSecondaryOrderBy,
        additionalWhere,
        additionalOrderBy,
        findManyByIds: (personIds) =>
          prisma.client.findMany({
            select: querySelect,
            where: { personId: { in: personIds } },
          }),
      });

      // Returned as `nextCursor` to match the convention `useInfiniteQuery`
      // expects, but it's just the next page number.
      const nextCursor =
        result.page < result.totalPages ? result.page + 1 : undefined;

      return { ...result, nextCursor };
    }),

  get: auth0Procedure
    .input(z.object({ personId: z.bigint() }))
    .query(async ({ input: { personId }, ctx: { prisma, user } }) => {
      const client = await prisma.client.findUnique({
        select: {
          ...querySelect,
          lastCaseNoteDate: true,
          lastCaseNoteAuthor: true,
          lastCaseNoteText: true,
        },
        where: { personId },
      });

      if (!client) {
        throw new Error("Client not found or access denied");
      }

      return enrichPersonWithMeetingInfo({ prisma, user, person: client });
    }),

  submitCNIVote: auth0Procedure
    .input(submitCNIVoteInputSchema)
    .mutation(
      async ({
        input: { clientId, vote, snapshot },
        ctx: { prisma, user },
      }) => {
        assertCanSubmitCNIFeedback(user);

        // Reject snapshots that reference summaries not belonging to this client.
        const summaryIds = [
          ...new Set(
            snapshot.summarySnapshots.map(({ summaryId }) => summaryId),
          ),
        ];
        const matchingSummaries = await prisma.caseNoteInsightsSummary.count({
          where: { clientId, id: { in: summaryIds } },
        });
        if (matchingSummaries !== summaryIds.length) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "Snapshot references summaries that do not exist for this client",
          });
        }

        // Append a new row every time. We never update or delete so the full
        // vote history (including thumbs-flips) is preserved for analysis.
        const { id } = await prisma.caseNoteInsightsFeedback.create({
          select: { id: true },
          data: {
            authorEmail: user.email,
            vote,
            summariesSnapshot: snapshot,
            clientId,
          },
        });

        return { id };
      },
    ),

  submitCNIVoteMessage: auth0Procedure
    .input(submitCNIVoteMessageInputSchema)
    .mutation(
      async ({ input: { feedbackId, message }, ctx: { prisma, user } }) => {
        assertCanSubmitCNIFeedback(user);

        try {
          await prisma.caseNoteInsightsFeedback.update({
            where: { id: feedbackId, authorEmail: user.email },
            data: { message },
          });
        } catch (e) {
          if (
            e instanceof Prisma.PrismaClientKnownRequestError &&
            e.code === "P2025"
          ) {
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "No CNI feedback found for this id",
              cause: e,
            });
          }
          throw e;
        }
      },
    ),
});
