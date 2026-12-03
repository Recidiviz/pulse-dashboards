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

import {
  Prisma,
  SAREventActorType,
  SAREventStaffRole,
} from "~@sentencing/prisma/client";
import { getSARInsight } from "~@sentencing/trpc/routes/common/utils";
import type { SAREventActor } from "~@sentencing/trpc/routes/sar/types";
import type { StaffInfo } from "~@sentencing/trpc/routes/staff/staff.helpers";

type SARInsight = NonNullable<Awaited<ReturnType<typeof getSARInsight>>>;

// The SAR fields needed to look up its insight. The import reads them too, to
// find each SAR's insight.
export const SAR_INSIGHT_LOOKUP_SELECT = {
  assessmentDate: true,
  assessmentRiskLevel: true,
  mostSevereOffenseName: true,
  client: { select: { gender: true } },
} satisfies Prisma.SentencingAssessmentReportSelect;

// The SAR fields needed to look up its insight or read its snapshot.
export const SAR_INSIGHT_SELECT = {
  id: true,
  lockedAt: true,
  ...SAR_INSIGHT_LOOKUP_SELECT,
  insightSnapshot: {
    include: {
      dispositionData: {
        omit: { id: true, sarInsightSnapshotId: true },
      },
    },
  },
} satisfies Prisma.SentencingAssessmentReportSelect;

type SARWithInsightInputs = Prisma.SentencingAssessmentReportGetPayload<{
  select: typeof SAR_INSIGHT_SELECT;
}>;

/**
 * Returns the insight a snapshot recorded, in the same shape as a live
 * lookup, or undefined if no insight existed when the snapshot was taken.
 */
export function snapshotToInsight(
  snapshot: NonNullable<SARWithInsightInputs["insightSnapshot"]>,
): SARInsight | undefined {
  const { gender, assessmentRiskLevel, dispositionNumRecords, offenseName } =
    snapshot;

  // Every Insight has these fields, so a snapshot missing any of them was
  // taken when no insight existed for this offense.
  if (
    gender === null ||
    assessmentRiskLevel === null ||
    dispositionNumRecords === null ||
    offenseName === null
  ) {
    return undefined;
  }

  return {
    gender,
    assessmentRiskLevel,
    dispositionNumRecords,
    offense: offenseName,
    dispositionData: snapshot.dispositionData,
    avgSentenceLengthYears: snapshot.avgSentenceLengthYears,
    avgPctServed: snapshot.avgPctServed,
    timeServedNumRecords: snapshot.timeServedNumRecords,
  };
}

type SARInsightLookupInputs = Prisma.SentencingAssessmentReportGetPayload<{
  select: typeof SAR_INSIGHT_LOOKUP_SELECT;
}>;

/**
 * Returns the offense, gender, and assessment risk level the SAR's insight is
 * looked up by, or undefined if the SAR is missing any of them or hasn't been
 * assessed. The import uses it too, to find the SARs an insight change affects.
 */
export function sarInsightLookup(sar: SARInsightLookupInputs) {
  const offenseName = sar.mostSevereOffenseName;
  const assessmentRiskLevel = sar.assessmentRiskLevel;
  if (!sar.assessmentDate || !offenseName || !assessmentRiskLevel) {
    return undefined;
  }
  return { offenseName, gender: sar.client.gender, assessmentRiskLevel };
}

/**
 * Returns the current Insight for the SAR's offense, gender, and assessment
 * risk level, or undefined if the SAR is missing any of them or no insight
 * matches.
 */
export async function lookUpSARInsight(
  sar: SARInsightLookupInputs,
  prisma: Prisma.TransactionClient,
): Promise<SARInsight | undefined> {
  const lookup = sarInsightLookup(sar);
  if (!lookup) return undefined;

  return getSARInsight(
    lookup.offenseName,
    lookup.gender,
    lookup.assessmentRiskLevel,
    prisma,
  );
}

/**
 * Saves insight as the SAR's snapshot, replacing any earlier snapshot and its
 * dispositions, and returns the snapshot's updatedAt. With no insight, every
 * data field is saved as null, which snapshotToInsight reads as "no insight
 * existed".
 */
export async function saveInsightSnapshot(
  prisma: Prisma.TransactionClient,
  sarId: string,
  insight: SARInsight | undefined,
) {
  const snapshotData = {
    gender: insight?.gender ?? null,
    assessmentRiskLevel: insight?.assessmentRiskLevel ?? null,
    offenseName: insight?.offense ?? null,
    dispositionNumRecords: insight?.dispositionNumRecords ?? null,
    avgSentenceLengthYears: insight?.avgSentenceLengthYears ?? null,
    avgPctServed: insight?.avgPctServed ?? null,
    timeServedNumRecords: insight?.timeServedNumRecords ?? null,
  };
  const dispositions = insight?.dispositionData ?? [];

  const { updatedAt } = await prisma.sARInsightSnapshot.upsert({
    where: { sentencingAssessmentReportId: sarId },
    select: { updatedAt: true },
    create: {
      ...snapshotData,
      sentencingAssessmentReport: { connect: { id: sarId } },
      dispositionData: { createMany: { data: dispositions } },
    },
    update: {
      ...snapshotData,
      dispositionData: {
        deleteMany: {},
        createMany: { data: dispositions },
      },
    },
  });
  return updatedAt;
}

/**
 * Returns the actor for an event the caller triggered, acting as staffRole
 * (for example, which signature they added). A Recidiviz user has no Staff
 * row, so their event records only that a Recidiviz user did it. Throws
 * FORBIDDEN for any other caller without a Staff row, so their events never
 * go unattributed.
 */
export function sarEventActor(
  isRecidivizUser: boolean,
  staff: Pick<StaffInfo, "externalId" | "fullName"> | undefined,
  staffRole: SAREventStaffRole | null,
): SAREventActor {
  if (isRecidivizUser) {
    return {
      actorType: SAREventActorType.Recidiviz,
      staffId: null,
      staffName: null,
      staffRole,
    };
  }
  if (!staff) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You do not have permission to change this report.",
    });
  }
  return {
    actorType: SAREventActorType.Staff,
    staffId: staff.externalId,
    staffName: staff.fullName,
    staffRole,
  };
}
