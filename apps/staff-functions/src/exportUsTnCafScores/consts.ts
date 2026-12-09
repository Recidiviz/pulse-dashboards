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

import type { Timestamp } from "firebase/firestore";

import {
  deriveRcafFormDataV2,
  TRUSTEE_ANNEX_SUB_QUESTION,
  TRUSTEE_CRITERIA,
  trusteeCriterionExportColumn,
  UsTnInitialClassification2026DraftData,
  UsTnReclassification2026DraftData,
} from "~datatypes";

export type FormUpdateData = {
  data?: Partial<UsTnReclassification2026DraftData>;
  updated: {
    date: Timestamp;
    by: string;
  };
};

export type OpportunityUpdateData = {
  submitted: {
    date: Timestamp;
    by: string;
  };
};

export const OPP_TYPE_TO_COLLECTION = {
  usTnInitialClassification2026Policy:
    "US_TN-initialClassification2026PolicyReferrals",

  usTnSpecialCustodyLevelUpgrade2026PolicyV2:
    "US_TN-specialCustodyLevelUpgrade2026PolicyV2Referrals",
  usTnAnnualReclassification2026PolicyV2:
    "US_TN-annualReclassification2026PolicyV2Referrals",
  usTnCustodyLevelDowngrade2026PolicyV2:
    "US_TN-custodyLevelDowngrade2026PolicyV2Referrals",
  usTnTrusteeTransferV2: "US_TN-custodyLevelDowngrade2026PolicyV2Referrals",
  usTnSeriousMisconductUpgradeV2:
    "US_TN-custodyLevelDowngrade2026PolicyV2Referrals",
  usTnBiannualOtherV2: "US_TN-custodyLevelDowngrade2026PolicyV2Referrals",
} as const;

// We can combine the RCAF and DCAF fields into one list since we are
// just checking to see if any of these are populated, not all.
export const allScoredQuestionFields = [
  "q1Selection",
  "q2Selection",
  "q3Selection",
  "q4Selection",
  "q5Selection",
  "q3Selection_0_6",
  "q3Selection_6_12",
  "q4Selection_0_6",
  "q4Selection_6_12",
  "q5Selection_0_6",
  "q5Selection_6_12",
  "q5Selection_12_18",
  "q5Selection_18_36",
  "q5Selection_36_60",
  "q6Selection",
  "q7Selection",
] as const;

// This record maps output fields to their source field in the derived data blob
// as well as which fields affect that field. This allows us to determine
// when a field was changed by the update record and record the output
export type DerivedDataMapping = Record<
  string,
  {
    sourceField: keyof ReturnType<typeof deriveRcafFormDataV2>;
    relevantFields: readonly (keyof (UsTnReclassification2026DraftData &
      UsTnInitialClassification2026DraftData))[];
  }
>;

export const DERIVED_DATA_MAPPING_DCAF: DerivedDataMapping = {
  Question1: { sourceField: "q1Score", relevantFields: ["q1Selection"] },
  Question2: { sourceField: "q2Score", relevantFields: ["q2Selection"] },
  Question3: { sourceField: "q3Score", relevantFields: ["q3Selection"] },
  Question4: { sourceField: "q4Score", relevantFields: ["q4Selection"] },
  Question5: { sourceField: "q5Score", relevantFields: ["q5Selection"] },
  Question6: { sourceField: "q6Score", relevantFields: ["q6Selection"] },
  Question7: { sourceField: "q7Score", relevantFields: ["q7Selection"] },
  OverallScore: {
    sourceField: "totalScore",
    relevantFields: allScoredQuestionFields,
  },
  ScoredCustodyLevel: {
    sourceField: "totalText",
    relevantFields: allScoredQuestionFields,
  },
};

export const DERIVED_DATA_MAPPING_RCAF: DerivedDataMapping = {
  ...DERIVED_DATA_MAPPING_DCAF,
  Question3: {
    sourceField: "q3Score",
    relevantFields: ["q3Selection_0_6", "q3Selection_6_12"],
  },
  Question4: {
    sourceField: "q4Score",
    relevantFields: ["q4Selection_0_6", "q4Selection_6_12"],
  },
  Question5: {
    sourceField: "q5Score",
    relevantFields: [
      "q5Selection_0_6",
      "q5Selection_6_12",
      "q5Selection_12_18",
      "q5Selection_18_36",
      "q5Selection_36_60",
    ],
  },
};

/**
 * The us_tn_caf_edits columns the export INSERTs, each of which must already
 * exist in Postgres. The loopback file's column order is set elsewhere, by
 * tennessee_transfer_caf_data_to_ingest.yaml in recidiviz-data.
 */
export const CSV_COLUMN_ORDER = [
  "state_code",
  "OFFENDERID",
  "ClassificationType",
  "ClassificationFormType",
  "AssessmentDate",
  "LastClassificationDate",
  "LastModifiedBy",
  "Question1",
  "Question1_notes",
  "Question2",
  "Question2_notes",
  "Question3",
  "Question3_notes",
  "Question4",
  "Question4_notes",
  "Question5",
  "Question5_notes",
  "Question6",
  "Question6_notes",
  "Question7",
  "Question7_notes",
  "OverallScore",
  "ScoredCustodyLevel",
  "CounselorRecommendedOverride",
  "CounselorRecommendedCustodyLevel",
  "FinalOverrideCode",
  "FinalCustodyLevel",
  "DateOfApprovalAndEntry_CAF",
  "TrusteeFlag",
  "TrusteeFormVersion",

  // Version 1: the twelve-question checklist, positional.
  "Trustee_Question1",
  "Trustee_Question2",
  "Trustee_Question3",
  "Trustee_Question4",
  "Trustee_Question5",
  "Trustee_Question6",
  "Trustee_Question7",
  "Trustee_Question8",
  "Trustee_Question9",
  "Trustee_Question10",
  "Trustee_Question11",
  "Trustee_Question12",
  "Trustee_Question13",

  // Version 2: one column per criterion, named by trusteeCriterionExportColumn.
  ...TRUSTEE_CRITERIA.map(({ key }) => trusteeCriterionExportColumn(key)),
  trusteeCriterionExportColumn(TRUSTEE_ANNEX_SUB_QUESTION.key),

  "DateOfApprovalAndEntry_Trustee",
  "TrusteeApprovedOrDenied",
  "TrusteeEligible",
  "TrusteeOutcome",
  "TrusteeAnnexOutcome",
  "TrusteeDenialReasons",
  "TrusteeDenialNotes",
  "TrusteeNotesForWarden",

  // Version 1 signatures.
  "Warden_TrusteeSignaturesAcquired",
  "Warden_TrusteeSignaturesAcquiredDate",
  "ContractMonitor_TrusteeSignaturesAcquired",
  "ContractMonitor_TrusteeSignaturesAcquiredDate",
  "AC_TrusteeSignaturesAcquired",
  "AC_TrusteeSignaturesAcquiredDate",

  // Version 2 approvals.
  "Warden_TrusteeApproved",
  "Warden_AnnexApproved",
  "ContractMonitor_TrusteeApproved",
  "AC_TrusteeApproved",

  "ChiefCounselorFinalizingForm",
  "TrusteeChecklistComplete",
  "DateOfFinalApprovalAndEntry",
  "LastModifiedDate",
  "UpdatedFields",
];
