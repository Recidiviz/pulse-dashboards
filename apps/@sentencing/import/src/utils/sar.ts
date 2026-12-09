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

import _ from "lodash";
import { z } from "zod";

import { SARImportSchema } from "~@sentencing/import/models";
import { logDataUpdatedEvents } from "~@sentencing/import/utils/events";
import { selectFields } from "~@sentencing/import/utils/helpers";
import {
  AssessmentType,
  DomainRiskLevel,
  Prisma,
  PrismaClient,
  SAREventType,
  SARReportType,
} from "~@sentencing/prisma/client";

const EXTERNAL_REPORT_TYPE_TO_INTERNAL_REPORT_TYPE: Record<
  string,
  AssessmentType
> = {
  ORAS_COMMUNITY_SUPERVISION: AssessmentType.ORAS_CST,
  ORAS_COMMUNITY_SUPERVISION_SCREENING: AssessmentType.Other,
  ORAS_PRISON_INTAKE: AssessmentType.ORAS_PIT,
  ORAS_PRISON_SCREENING: AssessmentType.Other,
  ORAS_REENTRY: AssessmentType.ORAS_RT,
  ORAS_SUPPLEMENTAL_REENTRY: AssessmentType.ORAS_SRT,
};

// The ORAS domain score fields, which the import sets from assessment_metadata
const ORAS_DOMAIN_SCORE_FIELDS = [
  "criminalHistoryLevel",
  "ageLevel",
  "educationLevelScore",
  "neighborhoodLevel",
  "substanceAbuseLevel",
  "familySocialSupportLevel",
  "peerAssociatesLevel",
  "criminalBehaviorLevel",
] as const satisfies readonly (keyof Prisma.SentencingAssessmentReportSelect)[];

// The ORAS domain risk level fields, which the import sets from
// assessment_metadata
const ORAS_DOMAIN_RISK_LEVEL_FIELDS = [
  "criminalHistoryRiskLevel",
  "educationRiskLevel",
  "neighborhoodRiskLevel",
  "substanceAbuseRiskLevel",
  "familySocialSupportRiskLevel",
  "peerAssociatesRiskLevel",
  "criminalBehaviorRiskLevel",
] as const satisfies readonly (keyof Prisma.SentencingAssessmentReportSelect)[];

type ORASDomainScoreField = (typeof ORAS_DOMAIN_SCORE_FIELDS)[number];
type ORASDomainRiskLevelField = (typeof ORAS_DOMAIN_RISK_LEVEL_FIELDS)[number];

// Maps ORAS section names (from assessment_metadata) to database field names
// Section names vary slightly across different ORAS assessment types
const ORAS_SECTION_TO_DB_FIELD: Record<string, ORASDomainScoreField> = {
  // Criminal History (same across all types)
  "Criminal History": "criminalHistoryLevel",

  // ORAS-SRT only: age at assessment is its own section in MO's data, but it
  // counts toward the Criminal History total on the official score sheet
  Age: "ageLevel",

  // Criminal Attitudes (varies: "and" vs "&")
  "Criminal Attitudes and Behavioral Patterns": "criminalBehaviorLevel",
  "Criminal Attitudes & Behavioral Patterns": "criminalBehaviorLevel",

  // Education/Employment (varies: "Situations" vs "Situation", "and" vs "&")
  "Education, Employment and Financial Situations": "educationLevelScore",
  "Education, Employment and Financial Situation": "educationLevelScore",
  "Education, Employment & Financial Situation": "educationLevelScore",
  "Education, Employment & Social Support": "educationLevelScore",
  "Education, Employment and Social Support": "educationLevelScore",

  // Family & Social Support (varies: "and" vs "&")
  "Family and Social Support": "familySocialSupportLevel",
  "Family & Social Support": "familySocialSupportLevel",

  // Neighborhood Problems
  "Neighborhood Problems": "neighborhoodLevel",

  // Substance (varies: "Abuse" vs "Use", with/without "Mental Health")
  "Substance Abuse": "substanceAbuseLevel",
  "Substance Use": "substanceAbuseLevel",
  "Substance Abuse and Mental Health": "substanceAbuseLevel",
  "Substance Use and Mental Health": "substanceAbuseLevel",
  "Substance Use & Mental Health": "substanceAbuseLevel",

  // Peer Associations (varies: "Associations" vs "Associates")
  "Peer Associations": "peerAssociatesLevel",
  "Peer Associates": "peerAssociatesLevel",
};

// Maps score field names to their corresponding risk level field names.
// responsivityLevel is intentionally excluded — Responsivity is not numerically
// scored in the source data (it is a case planning checklist, not a risk domain).
const SCORE_FIELD_TO_RISK_LEVEL_FIELD: Partial<
  Record<ORASDomainScoreField, ORASDomainRiskLevelField>
> = {
  criminalHistoryLevel: "criminalHistoryRiskLevel",
  educationLevelScore: "educationRiskLevel",
  neighborhoodLevel: "neighborhoodRiskLevel",
  substanceAbuseLevel: "substanceAbuseRiskLevel",
  familySocialSupportLevel: "familySocialSupportRiskLevel",
  peerAssociatesLevel: "peerAssociatesRiskLevel",
  criminalBehaviorLevel: "criminalBehaviorRiskLevel",
};

// Maps raw domain_risk_level values (1/2/3) to DomainRiskLevel enum
const RAW_RISK_LEVEL_TO_ENUM: Record<string, DomainRiskLevel> = {
  "1": DomainRiskLevel.LOW,
  "2": DomainRiskLevel.MODERATE,
  "3": DomainRiskLevel.HIGH,
};

// Maps the overall assessment_level to DomainRiskLevel. LOW_MEDIUM only
// appears for women on the ORAS-CST and falls in the Moderate score range.
// VERY_HIGH counts as High, since insights have no higher level.
const ASSESSMENT_LEVEL_TO_ENUM: Record<string, DomainRiskLevel> = {
  LOW: DomainRiskLevel.LOW,
  LOW_MEDIUM: DomainRiskLevel.MODERATE,
  MEDIUM: DomainRiskLevel.MODERATE,
  HIGH: DomainRiskLevel.HIGH,
  VERY_HIGH: DomainRiskLevel.HIGH,
};

// The ORAS fields the import writes. A change to any of them logs a
// DataUpdatedORAS event and moves ORASLastUpdatedAt.
const ORAS_FIELDS = [
  "assessmentScore",
  "assessmentType",
  "assessmentRiskLevel",
  "assessmentDate",
  "assessmentAdministeredBy",
  ...ORAS_DOMAIN_SCORE_FIELDS,
  ...ORAS_DOMAIN_RISK_LEVEL_FIELDS,
] as const satisfies readonly (keyof Prisma.SentencingAssessmentReportSelect)[];

// The OPII fields the import writes. A change to any of them logs a
// DataUpdatedOPII event.
const OPII_FIELDS = [
  "externalId",
  "reportType",
  "dueDate",
  "courtDate",
  "completionDate",
  "clientId",
  "staffId",
  "dateRequested",
  "division",
  "address",
] as const satisfies readonly (keyof Prisma.SentencingAssessmentReportSelect)[];

// A field the import writes that doesn't count as a data change.
// isReportTypeLocked only records the report's original type.
type UntrackedSARField = "isReportTypeLocked";

type SARFieldsOf<
  Field extends keyof Prisma.SentencingAssessmentReportCreateInput,
> = Partial<Pick<Prisma.SentencingAssessmentReportCreateInput, Field>>;

// The OPII fields the import writes, each either in OPII_FIELDS or
// UntrackedSARField, so a new field can't skip the change check unnoticed.
// staffId and clientId are written through the staff and client relations.
type OPIIFields = SARFieldsOf<
  | Exclude<(typeof OPII_FIELDS)[number], "staffId" | "clientId">
  | UntrackedSARField
>;

// The ORAS fields the import writes, each in ORAS_FIELDS
type ORASFields = SARFieldsOf<(typeof ORAS_FIELDS)[number]>;

// Returns whether any of fields differs between before and after
function fieldsChanged(
  before: object,
  after: object,
  fields: readonly string[],
) {
  return !_.isEqual(_.pick(before, fields), _.pick(after, fields));
}

type SARImportRow = z.infer<typeof SARImportSchema>;

// The stored SAR fields the import compares against and decides writes by
const EXISTING_SAR_SELECT = {
  ...selectFields(OPII_FIELDS),
  ...selectFields(ORAS_FIELDS),
  isReportTypeLocked: true,
  ORASEnteredManually: true,
  lockedAt: true,
  isManuallyUnlocked: true,
} satisfies Prisma.SentencingAssessmentReportSelect;

type ExistingSAR = Prisma.SentencingAssessmentReportGetPayload<{
  select: typeof EXISTING_SAR_SELECT;
}>;

/**
 * Returns the OPII fields to write for sarData. The report type is only set on
 * a new SAR, or one without isReportTypeLocked yet, so a type the user changed
 * isn't overwritten.
 */
function buildOPIIFields(
  sarData: SARImportRow,
  existingSAR: ExistingSAR | undefined,
): OPIIFields {
  const opiiFields: OPIIFields = {
    externalId: sarData.external_id,
    dueDate: sarData.due_date ?? null,
    courtDate: sarData.court_date ?? null,
    completionDate: sarData.completion_date ?? null,
    dateRequested: sarData.assigned_date,
  };

  if (
    existingSAR?.isReportTypeLocked === undefined ||
    existingSAR.isReportTypeLocked === null
  ) {
    const reportType = sarData.report_type ?? SARReportType.SAR;
    opiiFields.reportType = reportType;
    opiiFields.isReportTypeLocked = reportType === SARReportType.SAR;
  }

  return opiiFields;
}

/**
 * Returns the lock fields to write for sarData, or undefined if the SAR is
 * locked and the import mustn't write to it. A SAR locks when MO completes it,
 * unless the user unlocked it to edit, in which case it stays unlocked until
 * it's downloaded again.
 */
function resolveLockFields(
  sarData: SARImportRow,
  existingSAR: ExistingSAR | undefined,
): SARFieldsOf<"lockedAt"> | undefined {
  if (existingSAR?.lockedAt) {
    // A locked SAR was reopened in MO when MO clears the completion date we
    // had stored. A SAR locked without a completion date stays locked.
    const isReopened = !!existingSAR.completionDate && !sarData.completion_date;
    return isReopened ? { lockedAt: null } : undefined;
  }

  if (existingSAR?.isManuallyUnlocked || !sarData.completion_date) return {};
  return { lockedAt: sarData.completion_date };
}

/**
 * Returns the ORAS fields to write for sarData, and whether its assessment
 * level is one we don't recognize. writeORASFields writes them only to an
 * unlocked SAR.
 */
function buildORASFields(sarData: SARImportRow): {
  orasFields: ORASFields;
  hasUnexpectedAssessmentLevel: boolean;
} {
  const assessmentRiskLevel = sarData.assessment_level
    ? ASSESSMENT_LEVEL_TO_ENUM[sarData.assessment_level] ?? null
    : null;
  const orasFields: ORASFields = {
    assessmentScore: parseInt(sarData.assessment_score ?? "0", 10),
    assessmentRiskLevel,
    assessmentAdministeredBy: sarData.assessment_administered_by,
    assessmentDate: sarData.assessment_date,
    assessmentType: sarData.assessment_type
      ? EXTERNAL_REPORT_TYPE_TO_INTERNAL_REPORT_TYPE[sarData.assessment_type]
      : undefined,
  };

  // Map ORAS domain scores and risk levels from assessment_metadata to database fields
  // domain_score comes as a string from BigQuery, parse to int
  for (const domain of sarData.assessment_metadata ?? []) {
    const dbField = ORAS_SECTION_TO_DB_FIELD[domain.domain_name];
    if (dbField && domain.domain_score) {
      const score = parseInt(domain.domain_score, 10);
      if (!isNaN(score)) {
        orasFields[dbField] = score;
      }
    }
    if (dbField && domain.domain_risk_level) {
      // Guard handles any future dbField that lacks a corresponding risk level entry
      const riskLevelField = SCORE_FIELD_TO_RISK_LEVEL_FIELD[dbField];
      const riskLevel = RAW_RISK_LEVEL_TO_ENUM[domain.domain_risk_level];
      if (riskLevelField && riskLevel) {
        orasFields[riskLevelField] = riskLevel;
      }
    }
  }

  // A SAR without a level has no insight, so a new level from MO, or a
  // score sent without one, would otherwise hide insights silently.
  const hasUnexpectedAssessmentLevel =
    !assessmentRiskLevel &&
    Boolean(sarData.assessment_level || sarData.assessment_score);

  return { orasFields, hasUnexpectedAssessmentLevel };
}

// Returns whether the import writes ORAS data to sar: it's unlocked, and its
// ORAS data wasn't entered by the officer
function canImportORAS(sar: ExistingSAR) {
  return sar.lockedAt === null && !sar.ORASEnteredManually;
}

/**
 * Writes orasFields to sar, the SAR as writeSAR just wrote it, if they change
 * its stored ORAS data, and returns the updated SAR, or undefined if nothing
 * was written.
 */
async function writeORASFields(
  tx: Prisma.TransactionClient,
  sarData: SARImportRow,
  sar: ExistingSAR,
  orasFields: ORASFields,
) {
  if (!canImportORAS(sar)) return undefined;

  // The ORAS fields this row writes. Prisma skips undefined values, so they
  // leave the stored value as it is.
  const writtenORASFields = _.omitBy(orasFields, _.isUndefined);
  if (!fieldsChanged(writtenORASFields, sar, Object.keys(writtenORASFields))) {
    return undefined;
  }

  // ORASLastUpdatedAt moves only when the ORAS data changes, not on every ORAS
  // sync. It's the date-only sync date from ORAS, which the score card shows
  // in UTC.
  const [orasUpdatedSAR] =
    await tx.sentencingAssessmentReport.updateManyAndReturn({
      where: {
        externalId: sarData.external_id,
        ORASEnteredManually: false,
        lockedAt: null,
      },
      data: { ...orasFields, ORASLastUpdatedAt: sarData.oras_last_updated },
    });
  return orasUpdatedSAR;
}

/**
 * Stores MO's completion date on a locked SAR, the only field the import
 * writes to one, and returns the updated SAR, or undefined if the date didn't
 * change. A report counts as archived in OPII once it has a completion date,
 * and the import can only tell that MO reopened it from a stored one, so this
 * matters for a report locked on download before MO completed it.
 */
async function writeLockedSARCompletionDate(
  prismaClient: PrismaClient,
  sarData: SARImportRow,
  existingSAR: ExistingSAR,
) {
  const completionDate = sarData.completion_date ?? null;
  if (_.isEqual(completionDate, existingSAR.completionDate)) return undefined;

  const [updatedSAR] =
    await prismaClient.sentencingAssessmentReport.updateManyAndReturn({
      where: {
        externalId: sarData.external_id,
        lockedAt: existingSAR.lockedAt,
      },
      data: { completionDate },
    });
  return updatedSAR;
}

/**
 * Writes one SAR in a transaction: first its lock fields with its OPII fields,
 * then its ORAS fields if it's unlocked once that write lands. A locked SAR
 * gets only its completion date. Returns the SAR as written, or undefined if
 * nothing was written, and whether its OPII or ORAS data changed. A new SAR
 * and a locked SAR's completion date don't count as changes.
 */
async function writeSAR(
  prismaClient: PrismaClient,
  sarData: SARImportRow,
  existingSAR: ExistingSAR | undefined,
  staffExists: boolean,
) {
  const skipped = {
    updatedSAR: undefined,
    opiiChanged: false,
    orasChanged: false,
    hasUnexpectedAssessmentLevel: false,
  };

  const lockFields = resolveLockFields(sarData, existingSAR);
  if (!lockFields) {
    return {
      ...skipped,
      updatedSAR:
        existingSAR &&
        (await writeLockedSARCompletionDate(
          prismaClient,
          sarData,
          existingSAR,
        )),
    };
  }

  const opiiFields = buildOPIIFields(sarData, existingSAR);
  const { orasFields, hasUnexpectedAssessmentLevel } = buildORASFields(sarData);

  const written = await prismaClient.$transaction(async (tx) => {
    let updatedSAR;
    if (existingSAR) {
      // The lock fields go in the same write as the OPII fields, so a SAR that
      // locks in this row still stores the completion date that locked it. The
      // where guards against the SAR locking or being unlocked since the
      // snapshot was read.
      [updatedSAR] = await tx.sentencingAssessmentReport.updateManyAndReturn({
        where: {
          externalId: sarData.external_id,
          lockedAt: existingSAR.lockedAt,
          isManuallyUnlocked: existingSAR.isManuallyUnlocked,
        },
        data: {
          ...opiiFields,
          ...lockFields,
          staffId: staffExists ? sarData.staff_id : null,
          clientId: sarData.client_id,
        },
      });
    } else {
      updatedSAR = await tx.sentencingAssessmentReport.create({
        data: {
          ...opiiFields,
          ...lockFields,
          staff: staffExists
            ? { connect: { externalId: sarData.staff_id } }
            : undefined,
          client: { connect: { externalId: sarData.client_id } },
          externalId: sarData.external_id,
        },
      });
    }
    if (!updatedSAR) return undefined;

    const orasUpdatedSAR = await writeORASFields(
      tx,
      sarData,
      updatedSAR,
      orasFields,
    );
    if (orasUpdatedSAR) updatedSAR = orasUpdatedSAR;

    if (!existingSAR) {
      return { updatedSAR, opiiChanged: false, orasChanged: false };
    }

    return {
      updatedSAR,
      opiiChanged: fieldsChanged(existingSAR, updatedSAR, OPII_FIELDS),
      orasChanged: orasUpdatedSAR !== undefined,
    };
  });

  if (!written) return skipped;

  // Only a SAR that takes the import's ORAS data can be left without a level
  return {
    ...written,
    hasUnexpectedAssessmentLevel:
      hasUnexpectedAssessmentLevel && canImportORAS(written.updatedSAR),
  };
}

export async function transformAndLoadSARData(
  prismaClient: PrismaClient,
  data: AsyncGenerator<SARImportRow>,
) {
  // SARs are written one at a time instead of with Promise.all to avoid a
  // Prisma connection pool error.

  const staffExternalIds = new Set(
    (
      await prismaClient.staff.findMany({
        select: { externalId: true },
      })
    ).map(({ externalId }) => externalId),
  );

  const clientExternalIds = new Set(
    (
      await prismaClient.client.findMany({
        select: { externalId: true },
      })
    ).map(({ externalId }) => externalId),
  );

  const existingSARMap = new Map<string, ExistingSAR>(
    (
      await prismaClient.sentencingAssessmentReport.findMany({
        select: EXISTING_SAR_SELECT,
      })
    ).map((sar) => [sar.externalId, sar] as const),
  );

  // SARs whose assessment level we couldn't map, reported once the loop is done
  const unexpectedAssessmentLevels: string[] = [];

  // SARs whose OPII or ORAS data this import changed. Logged even if a later
  // row fails, so the SARs already written still get their events. New SARs
  // aren't logged.
  const opiiChangedSarIds: string[] = [];
  const orasChangedSarIds: string[] = [];
  const logEvents = () =>
    Promise.all([
      logDataUpdatedEvents(
        prismaClient,
        opiiChangedSarIds,
        SAREventType.DataUpdatedOPII,
      ),
      logDataUpdatedEvents(
        prismaClient,
        orasChangedSarIds,
        SAREventType.DataUpdatedORAS,
      ),
    ]);

  try {
    for await (const sarData of data) {
      // Client is required for SAR - skip if client doesn't exist yet
      if (!clientExternalIds.has(sarData.client_id)) {
        console.warn(
          `Skipping SAR ${sarData.external_id}: client ${sarData.client_id} not found`,
        );
        continue;
      }

      const {
        updatedSAR,
        opiiChanged,
        orasChanged,
        hasUnexpectedAssessmentLevel,
      } = await writeSAR(
        prismaClient,
        sarData,
        existingSARMap.get(sarData.external_id),
        staffExternalIds.has(sarData.staff_id),
      );

      if (hasUnexpectedAssessmentLevel) {
        unexpectedAssessmentLevels.push(
          `${sarData.external_id} (assessment_level: ${sarData.assessment_level ?? "missing"})`,
        );
      }

      if (!updatedSAR) continue;

      // Updated only once the transaction commits, so a later row for the same
      // SAR is compared against what this row wrote, and a rolled-back SAR
      // gets no event
      existingSARMap.set(sarData.external_id, updatedSAR);
      if (opiiChanged) opiiChangedSarIds.push(updatedSAR.id);
      if (orasChanged) orasChangedSarIds.push(updatedSAR.id);
    }
  } catch (error) {
    // Logs events for the SARs already written, then raises the error that
    // ended the loop. A failure to log can't replace that error.
    await logEvents().catch((logError) =>
      console.error("Failed to log data update events for SARs", logError),
    );
    throw error;
  }

  await logEvents();

  // Thrown after every SAR is written, so the rest of the import still runs and
  // the run is marked failed.
  if (unexpectedAssessmentLevels.length > 0) {
    throw new Error(
      `These SARs have an assessment level we don't recognize, so they were saved without one and won't show insights: ${unexpectedAssessmentLevels.join(", ")}`,
    );
  }
}
