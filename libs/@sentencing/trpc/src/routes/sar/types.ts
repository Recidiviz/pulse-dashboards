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

import { z } from "zod";

import type {
  Prisma,
  SAREventActorType,
  SAREventStaffRole,
} from "~@sentencing/prisma/client";
import { SARMetadataSchema } from "~@sentencing/trpc/routes/sar/sar.schema";

export type SARMetadata = z.infer<typeof SARMetadataSchema>;

// Who triggered a SAREvent, as stored in its actor columns.
export type SAREventActor = {
  actorType: SAREventActorType;
  staffId: string | null;
  staffName: string | null;
  staffRole: SAREventStaffRole | null;
};

export type GetSARInput = Pick<
  Prisma.SentencingAssessmentReportWhereUniqueInput,
  "id"
>;

export type UpsertSARInput = Pick<
  Prisma.SentencingAssessmentReportUpdateInput,
  | "status"
  | "reportType"
  | "address"
  | "requestingJudgeName"
  | "division"
  | "defendantDeclinedToParticipate"
  | "needsToBeAddressed"
  | "otherNeedToBeAddressed"
  | "mitigatingFactors"
  | "otherMitigatingFactor"
  | "levelOfEducation"
  | "defendantStatement"
  | "victimImpactStatement"
  | "criminalHistorySummary"
  | "employedAtOffense"
  | "employmentSummary"
  | "familyAndSocialSupportSummary"
  | "homePlan"
  | "housingSummary"
  | "drugHistorySummary"
  | "peerAssociatesSummary"
  | "criminalAttitudesSummary"
  | "responsivityAndBarriersSummary"
  | "sexualHistorySummary"
  | "priorTreatmentHistorySummary"
  | "communityStrategyRecommendation"
  | "institutionalStrategyRecommendation"
  | "mostSevereOffenseName"
  | "assessmentScore"
  | "assessmentType"
  | "assessmentRiskLevel"
  | "assessmentDate"
  | "assessmentAdministeredBy"
  | "noORASDomainReason"
  | "involvesSexCrime"
  | "static99RCompleted"
  | "static99RScore"
  | "isVictimImpactOnly"
  | "ORASDomainsAvailable"
  | "criminalHistoryLevel"
  | "ageLevel"
  | "educationLevelScore"
  | "neighborhoodLevel"
  | "substanceAbuseLevel"
  | "familySocialSupportLevel"
  | "peerAssociatesLevel"
  | "criminalBehaviorLevel"
  | "responsivityLevel"
  | "criminalHistoryRiskLevel"
  | "educationRiskLevel"
  | "neighborhoodRiskLevel"
  | "substanceAbuseRiskLevel"
  | "familySocialSupportRiskLevel"
  | "peerAssociatesRiskLevel"
  | "criminalBehaviorRiskLevel"
> & {
  motherName?: string | null;
  fatherName?: string | null;
  guardianName?: string | null;
  metadata?: Prisma.InputJsonValue;
  charges?: {
    id: string;
    prosecutingAttorney?: string | null;
    defenseAttorney?: string | null;
    pleaAgreement?: Prisma.ChargeUpdateInput["pleaAgreement"];
    pleaDate?: Date | null;
    sentencingDate?: Date | null;
  }[];
};
