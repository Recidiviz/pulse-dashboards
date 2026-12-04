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
import type { FastifyBaseLogger } from "fastify";
import compact from "lodash/compact";
import groupBy from "lodash/groupBy";
import keyBy from "lodash/keyBy";
import omit from "lodash/omit";
import uniqBy from "lodash/uniqBy";

import {
  ApprovalValue,
  NoteApproval,
  NoteSection,
  PostMeetingProcessingStatus,
  Prisma,
  PrismaClient,
  RecordingSource,
  StateCode,
} from "~@meetings/prisma/client";
import { ValidationError } from "~@meetings/tasks";
import env from "~@meetings/trpc/env";
import { getAgencyConfig } from "~@meetings/trpc/routes/config/utils";
import type { LlmajGrades } from "~@meetings/trpc/routes/meeting/meeting.schema";
import { AuthUser } from "~@meetings/trpc/types";

// Pipeline runs from before PR #12855 don't have validationErrorType in
// errorDetails — for "transcript too short" failures, infer it from the
// message produced by validateWordCount in libs/@meetings/tasks/llm/guards.ts.
const LEGACY_TRANSCRIPT_TOO_SHORT_PREFIX = "Transcript too short";

type PipelineErrorDetails = {
  message?: unknown;
  validationErrorType?: ValidationError | null;
};

export function deriveValidationErrorType(
  errorDetails: PipelineErrorDetails | null | undefined,
): ValidationError | null {
  if (!errorDetails) return null;
  if (errorDetails.validationErrorType) return errorDetails.validationErrorType;
  if (
    typeof errorDetails.message === "string" &&
    errorDetails.message.startsWith(LEGACY_TRANSCRIPT_TOO_SHORT_PREFIX)
  ) {
    return ValidationError.LENGTH;
  }
  return null;
}

/**
 * Returns the JS number a digit-by-digit parse of the decimal string gives. The
 * rounding error builds up with each digit, so for ids above
 * Number.MAX_SAFE_INTEGER the result can land up to a few doubles away from
 * the nearest one. Ids that older native builds sent match this parse.
 */
function parseDigitByDigit(digits: string): number {
  let value = 0;
  for (const digit of digits) value = value * 10 + Number(digit);
  return value;
}

/**
 * Returns whether a person id, after the precision loss older native builds
 * applied, comes out as personId. Either the nearest double or the result of
 * a digit-by-digit parse counts; across production ids, no two people in a
 * state share either value.
 */
function roundsTo(id: bigint, personId: number): boolean {
  return (
    Number(id) === personId || parseDigitByDigit(id.toString()) === personId
  );
}

/**
 * Returns the person id a createMeeting request names. Older native app builds
 * stored their offline queue as JSON, which turned bigint person ids into
 * numbers and rounded any id above Number.MAX_SAFE_INTEGER. A rounded id
 * resolves to the one person in the state whose id rounds to the same number;
 * the request is rejected if no person or more than one person matches.
 */
// TODO(MM-768): Remove once no client sends a person id as a JS number.
export async function resolvePersonId({
  prisma,
  log,
  personType,
  personId,
}: {
  prisma: PrismaClient;
  log: FastifyBaseLogger;
  personType: "client" | "resident";
  personId: bigint | number;
}): Promise<bigint> {
  if (typeof personId === "bigint") return personId;

  if (Number.isSafeInteger(personId)) {
    log.info({ personType, rounded: false }, "createMeeting.personIdAsNumber");
    return BigInt(personId);
  }

  // Across production ids, a digit-by-digit parse lands at most 4 doubles from
  // the nearest one, so searching 8 doubles each way covers both kinds of
  // rounding in roundsTo.
  const center = BigInt(personId);
  const magnitude = center < 0n ? -center : center;
  const doubleSpacing = 2n ** BigInt(magnitude.toString(2).length - 53);
  const window = 8n * doubleSpacing;
  const args = {
    where: { personId: { gte: center - window, lte: center + window } },
    select: { personId: true },
  };
  const candidates =
    personType === "client"
      ? await prisma.client.findMany(args)
      : await prisma.resident.findMany(args);
  const matches = candidates.filter((c) => roundsTo(c.personId, personId));

  log.info(
    { personType, rounded: true, matchCount: matches.length },
    "createMeeting.personIdAsNumber",
  );
  if (matches.length !== 1) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Could not resolve a rounded ${personType} id: ${matches.length} people match`,
    });
  }
  return matches[0].personId;
}

export async function createMeetingForPerson({
  prisma,
  user,
  personId,
  startTime,
  timeZone,
  personType,
  meetingId,
  meetingType,
  meetingTypeCategory,
  recordingSource,
  stateCode,
}: {
  prisma: PrismaClient;
  user: AuthUser;
  personId: bigint;
  startTime: Date;
  timeZone?: string;
  personType: "client" | "resident";
  meetingId: string;
  meetingType?: string | null;
  meetingTypeCategory?: string | null;
  recordingSource?: RecordingSource;
  stateCode: StateCode;
}) {
  if (
    env.DEPLOY_ENV === "production" &&
    (user.isRecidivizUser || user.impersonatedBy) &&
    stateCode !== "US_DEMO"
  ) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Recidiviz users may not create non-demo meetings in production",
    });
  }

  const currentAgencyConfig = await getAgencyConfig(stateCode);
  if (!currentAgencyConfig) {
    throw new Error(`No agency config found for state code: ${stateCode}`);
  }
  const agencyConfigMeetingType = currentAgencyConfig.meetingTypes.find(
    (item) => item.type === meetingType,
  );
  if (
    agencyConfigMeetingType &&
    agencyConfigMeetingType.isCategoryRequired &&
    !meetingTypeCategory
  ) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Meeting type category is required for ${meetingType} meeting type`,
    });
  }

  return await prisma.meeting.create({
    data: {
      id: meetingId,
      meetingType,
      meetingTypeCategory,
      recordingSource,
      [personType]: {
        connect: {
          personId,
        },
      },
      staffEmail: user.email,
      startTime,
      timeZone,
      recordingsGCSBucket: env.AUDIO_RECORDINGS_BUCKET_NAME,
      recordingsFolderPath: `${stateCode}/${meetingId}`,
    },
    select: {
      id: true,
      startTime: true,
    },
  });
}

type ApprovalRow = Pick<
  NoteApproval,
  "section" | "value" | "approverEmail" | "createdAt"
>;

export function createGetSectionApproval(approvalRows: ApprovalRow[]) {
  const latestApprovalBySection = new Map<NoteSection, ApprovalRow>();
  for (const row of approvalRows) {
    if (!latestApprovalBySection.has(row.section)) {
      latestApprovalBySection.set(row.section, row);
    }
  }

  return (section: NoteSection) => {
    const latest = latestApprovalBySection.get(section);
    return {
      isApproved: latest?.value === ApprovalValue.APPROVED,
      approverEmail: latest?.approverEmail ?? null,
      approvedAt: latest?.createdAt ?? null,
    };
  };
}

/** The judge's grades for each notetaking run, from its newest evaluation. Runs that haven't been evaluated yet are left out. */
export async function getLlmajGradesByRunId(
  prisma: PrismaClient,
  pipelineRunIds: string[],
): Promise<Map<string, LlmajGrades>> {
  if (pipelineRunIds.length === 0) return new Map();

  const evaluations = await prisma.notetakingEvaluationRun.findMany({
    where: { pipelineRunId: { in: pipelineRunIds } },
    orderBy: { createdAt: "desc" },
    select: { pipelineRunId: true, scores: true },
  });

  return new Map(
    uniqBy(evaluations, "pipelineRunId").map(({ pipelineRunId, scores }) => [
      pipelineRunId,
      {
        caseNote: scores.caseNote?.grade ?? null,
        actionItems: scores.actionItems?.grade ?? null,
        overall: scores.overall?.grade ?? null,
      },
    ]),
  );
}

/** The judge's grades for a notetaking run, or null if it hasn't been evaluated yet. */
export async function getLlmajGrades(
  prisma: PrismaClient,
  pipelineRunId: string | null,
): Promise<LlmajGrades | null> {
  if (!pipelineRunId) return null;

  const gradesByRunId = await getLlmajGradesByRunId(prisma, [pipelineRunId]);
  return gradesByRunId.get(pipelineRunId) ?? null;
}

export async function getMeetingsForPerson({
  prisma,
  user,
  personId,
  personType,
}: {
  prisma: PrismaClient;
  user: AuthUser;
  personId: bigint;
  personType: "client" | "resident";
}) {
  const meetings = await prisma.meeting.findMany({
    where: {
      [`${personType}Id`]: personId,
      OR: [
        {
          postMeetingProcessingStatus: {
            not: PostMeetingProcessingStatus.NOT_STARTED,
          },
        },
        {
          endTime: { not: null },
          staffEmail: user.email,
        },
      ],
    },
    select: {
      id: true,
      meetingType: true,
      meetingTypeCategory: true,
      startTime: true,
      endTime: true,
      postMeetingProcessingStatus: true,
      caseNote: true,
      durationMs: true,
      staffEmail: true,
      notetakingPipelineRunId: true,
      caseNoteEditedAt: true,
      actionItemsEditedAt: true,
    },
  });

  const currentRunIds = compact(meetings.map((m) => m.notetakingPipelineRunId));

  const pipelineRuns = await prisma.notetakingPipelineRun.findMany({
    where: { meetingId: { in: meetings.map((m) => m.id) } },
    orderBy: { createdAt: "desc" },
    select: { meetingId: true, errorDetails: true },
  });

  const latestRunByMeetingId = keyBy(
    uniqBy(pipelineRuns, "meetingId"),
    "meetingId",
  );

  const approvalRows = await prisma.noteApproval.findMany({
    where: {
      meetingId: { in: meetings.map((m) => m.id) },
      pipelineRunId: { in: currentRunIds },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      meetingId: true,
      pipelineRunId: true,
      section: true,
      value: true,
      approverEmail: true,
      createdAt: true,
    },
  });

  const approvalRowsByMeetingId = groupBy(approvalRows, "meetingId");

  const llmajGradesByRunId = await getLlmajGradesByRunId(prisma, currentRunIds);

  return meetings.map((meeting) => {
    const getSectionApproval = createGetSectionApproval(
      (approvalRowsByMeetingId[meeting.id] ?? []).filter(
        (row) => row.pipelineRunId === meeting.notetakingPipelineRunId,
      ),
    );

    return {
      ...omit(meeting, "notetakingPipelineRunId"),
      validationErrorType: deriveValidationErrorType(
        latestRunByMeetingId[meeting.id]?.errorDetails,
      ),
      approvals: {
        caseNote: getSectionApproval(NoteSection.CASE_NOTE),
        actionItems: getSectionApproval(NoteSection.ACTION_ITEMS),
      },
      llmajGrades: meeting.notetakingPipelineRunId
        ? llmajGradesByRunId.get(meeting.notetakingPipelineRunId) ?? null
        : null,
    };
  });
}

type PersonMeeting = {
  id: string;
  endTime: Date | null;
  startTime: Date;
  staffEmail: string;
  caseNote: string | null;
};

function extractActiveMeetingId({
  user,
  meetingsOrderedByDateDesc,
}: {
  user: AuthUser;
  meetingsOrderedByDateDesc: PersonMeeting[];
}) {
  const activeMeeting = meetingsOrderedByDateDesc.find(
    (meeting) => meeting.endTime == null && meeting.staffEmail == user.email,
  );
  return activeMeeting?.id ?? null;
}

async function extractLastCompletedMeetingInfo({
  prisma,
  meetingsOrderedByDateDesc,
}: {
  prisma: PrismaClient;
  meetingsOrderedByDateDesc: PersonMeeting[];
}) {
  const latestMeeting = meetingsOrderedByDateDesc.find(
    (meeting) => meeting.endTime != null,
  );

  if (!latestMeeting) {
    return {
      id: null,
      lastCompletedMeetingTime: null,
      caseNote: null,
      validationErrorType: null,
      staffEmail: null,
    };
  }

  const latestPipelineRun = await prisma.notetakingPipelineRun.findFirst({
    where: { meetingId: latestMeeting.id },
    orderBy: { createdAt: "desc" },
    select: { meetingId: true, errorDetails: true },
  });

  return {
    id: latestMeeting.id,
    lastCompletedMeetingTime: latestMeeting.startTime,
    caseNote: latestMeeting?.caseNote ?? null,
    validationErrorType: deriveValidationErrorType(
      latestPipelineRun?.errorDetails,
    ),
    staffEmail: latestMeeting.staffEmail,
  };
}

export async function enrichPersonWithMeetingInfo<
  T extends { meetings: PersonMeeting[] },
>({
  prisma,
  user,
  person,
}: {
  prisma: PrismaClient;
  user: AuthUser;
  person: T;
}) {
  const { meetings, ...rest } = person;
  return {
    ...rest,
    activeMeetingId: extractActiveMeetingId({
      user,
      meetingsOrderedByDateDesc: meetings,
    }),
    meetingDetails: await extractLastCompletedMeetingInfo({
      prisma,
      meetingsOrderedByDateDesc: meetings,
    }),
  };
}

export async function listPersonsWithMeetingInfo<
  T extends { personId: bigint; meetings: PersonMeeting[] },
  F extends { search?: string } = { search?: string },
  S extends { sortBy?: string; sortDirection?: string } = {
    sortBy?: string;
    sortDirection?: string;
  },
>({
  prisma,
  user,
  personType,
  input,
  getSecondaryOrderBy,
  findManyByIds,
  additionalWhere,
  additionalOrderBy,
}: {
  prisma: PrismaClient;
  user: AuthUser;
  personType: "client" | "resident";
  input:
    | {
        page?: number;
        size?: number;
        filters?: F;
        sort?: S;
        activeMeetingId?: string;
      }
    | undefined;
  getSecondaryOrderBy: (
    sortBy: S["sortBy"] | undefined,
    sortDirection: S["sortDirection"] | undefined,
  ) => Prisma.Sql;
  findManyByIds: (personIds: bigint[]) => Promise<T[]>;
  additionalWhere?: Prisma.Sql;
  additionalOrderBy?: Prisma.Sql;
}) {
  const { page = 1, size = 20, filters, sort, activeMeetingId } = input ?? {};
  const { search } = filters ?? {};
  const { sortBy, sortDirection } = sort ?? {};

  const tableSql = Prisma.raw(
    personType === "client" ? `"Client"` : `"Resident"`,
  );
  const fkSql = Prisma.raw(
    personType === "client" ? `"clientId"` : `"residentId"`,
  );

  // Pin only the meeting the calling device is recording (see listInputSchema).
  const activeMeetingJoin = activeMeetingId
    ? Prisma.sql`LEFT JOIN "Meeting" am
        ON am.${fkSql} = p."personId"
        AND am."id" = ${activeMeetingId}
        AND am."endTime" IS NULL
        AND am."staffEmail" = ${user.email}`
    : Prisma.empty;

  const lastMeetingJoin =
    sortBy === "lastMeeting"
      ? Prisma.sql`LEFT JOIN "Meeting" m ON m.${fkSql} = p."personId" AND m."endTime" IS NOT NULL`
      : Prisma.empty;

  const searchFilter = search
    ? Prisma.sql`AND (
        (p."givenNames" || ' ' || p."surname") ILIKE ${`%${search}%`}
        OR p."displayPersonExternalId" ILIKE ${`%${search}%`}
      )`
    : Prisma.empty;

  const extraWhere = additionalWhere ?? Prisma.empty;

  const orderByLevels = [
    ...(activeMeetingId ? [Prisma.sql`BOOL_OR(am."id" IS NOT NULL) DESC`] : []),
    ...(additionalOrderBy ? [additionalOrderBy] : []),
    getSecondaryOrderBy(sortBy, sortDirection),
  ];

  // We use raw SQL to compute the page of person IDs (paginated, sorted, and
  // filtered) plus a windowed total in a single round-trip, then hydrate those
  // IDs through Prisma to keep the rest of the result type-safe. Doing the
  // full query through Prisma would require expressing things like
  // `BOOL_OR(activeMeeting IS NOT NULL) DESC` and a windowed COUNT, which
  // Prisma doesn't support cleanly; doing the full query through raw SQL
  // would lose type safety on every selected field. This split keeps each
  // half doing what it's good at.
  const orderedIds = await prisma.$queryRaw<
    { personId: bigint; total: bigint }[]
  >`
    SELECT p."personId", COUNT(*) OVER() AS total
    FROM ${tableSql} p
    ${activeMeetingJoin}
    ${lastMeetingJoin}
    WHERE p."isActive" = true
    ${searchFilter}
    ${extraWhere}
    GROUP BY p."personId"
    ORDER BY ${Prisma.join(orderByLevels, ", ")}
    LIMIT ${size}
    OFFSET ${(page - 1) * size}
  `;

  const total = orderedIds.length > 0 ? Number(orderedIds[0].total) : 0;
  const personIds = orderedIds.map((r) => r.personId);

  // Raw SQL handles the complex sorting and filtering logic (e.g. "has active meeting"
  // priority, search, secondary sort), but we use Prisma for the full person fetch to
  // keep type safety. We then re-order by the SQL-returned IDs to restore the sort.
  const unordered = await findManyByIds(personIds);

  const byId = new Map(unordered.map((p) => [p.personId, p]));
  const persons = personIds.map((id) => {
    const person = byId.get(id);
    if (!person) {
      throw new Error(`${personType} ${id} not found during sort`);
    }
    return person;
  });

  const data = await Promise.all(
    persons.map((person) =>
      enrichPersonWithMeetingInfo({ prisma, user, person }),
    ),
  );

  return {
    data,
    page,
    total,
    totalPages: Math.ceil(total / size),
  };
}

type PersonWithNames = {
  givenNames: string;
  middleNames?: string | null;
  surname: string;
};

export function getPersonNameTokens(person: PersonWithNames): string[] {
  return [
    ...person.givenNames.split(" "),
    ...(person.middleNames?.split(" ") ?? []),
    person.surname,
  ].filter(Boolean);
}
