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
 * Builds the trustee columns of the CAF score export, which writes to the
 * us_tn_caf_edits Postgres table and loops back into our own ingest as
 * front_end_classification_scores.
 *
 * For a draft answered on the fifteen-criteria checklist, criteria 11 and 12
 * answered True and the rest unanswered produce (abridged):
 *
 *   Trustee_NoDetainersOrWarrants     T
 *   Trustee_NoPendingFelonyCharges    T
 *   Trustee_NotOnClinicalAlertStatus  (absent)
 *   TrusteeOutcome                    INCOMPLETE
 *   TrusteeEligible                   F
 *   TrusteeChecklistComplete          N
 *
 * An absent column exports as NULL, since each export run rewrites the row.
 */
import { parseUsTnFormDate } from "./formDate";
import {
  isEligibleForTrusteeStatus,
  isTrusteeAssessmentComplete,
  resolveAnnexOutcome,
  resolveTrusteeOutcome,
} from "./reclassificationScoreUtils";
import {
  TRUSTEE_ANNEX_SUB_QUESTION,
  TRUSTEE_CRITERIA,
  TRUSTEE_FORM_VERSION,
  trusteeCriterionExportColumn,
} from "./trusteeCriteria";
import { TRUSTEE_FORM_QUESTION_ORDER, TrusteeFormSchema } from "./utils";

type TrusteeFormData = Partial<TrusteeFormSchema>;

/** Renders a checklist answer as the "T"/"F" the loopback columns carry. */
function trusteeAnswer(value: string | null | undefined): string | undefined {
  switch (value) {
    case "true":
      return "T";
    case "false":
      return "F";
  }
  return undefined;
}

function removeNewlines(input: string | undefined): string | undefined {
  return input?.replaceAll("\n", "; ");
}

/** Returns the signature checkbox as "true"/"false", or undefined if unset. */
function signatureValue(value: boolean | undefined): string | undefined {
  return value === undefined ? undefined : String(value);
}

/**
 * The trustee columns for a draft written on the twelve-question checklist,
 * which is also what a draft with no version marker gets. Trustee_Question13
 * has no source, since the checklist only ever had twelve questions.
 */
function legacyTrusteeColumns(
  data: TrusteeFormData,
): Record<string, string | undefined> {
  const columns: Record<string, string | undefined> = {};

  TRUSTEE_FORM_QUESTION_ORDER.forEach((key, index) => {
    columns[`Trustee_Question${index + 1}`] = trusteeAnswer(data[key]);
  });

  columns["TrusteeEligible"] = isEligibleForTrusteeStatus(data) ? "T" : "F";

  columns["TrusteeChecklistComplete"] =
    data.trusteeNoFelonyDetainers !== undefined &&
    data.trusteeNoPendingFelonyCharges !== undefined &&
    data.trusteeNoPendingImmigrationActions !== undefined &&
    data.trusteeWardenHasApproved !== undefined
      ? "Y"
      : "N";

  columns["TrusteeApprovedOrDenied"] = data.trusteeCustodyApproved;
  columns["TrusteeDenialReasons"] = removeNewlines(data.trusteeDenialReasons);

  columns["Warden_TrusteeSignaturesAcquired"] = signatureValue(
    data.trusteeWardenSignature,
  );
  columns["Warden_TrusteeSignaturesAcquiredDate"] = parseUsTnFormDate(
    data.trusteeWardenSignatureDate,
  );
  columns["ContractMonitor_TrusteeSignaturesAcquired"] = signatureValue(
    data.trusteeCMSignature,
  );
  columns["ContractMonitor_TrusteeSignaturesAcquiredDate"] = parseUsTnFormDate(
    data.trusteeCMSignatureDate,
  );
  columns["AC_TrusteeSignaturesAcquired"] = signatureValue(
    data.trusteeACSignature,
  );
  columns["AC_TrusteeSignaturesAcquiredDate"] = parseUsTnFormDate(
    data.trusteeACSignatureDate,
  );

  return columns;
}

/**
 * The trustee columns for a draft written on the fifteen-criteria checklist.
 * Each criterion has its own named column, so reordering TRUSTEE_CRITERIA does
 * not change what a column means.
 */
function criteriaTrusteeColumns(
  data: TrusteeFormData,
): Record<string, string | undefined> {
  const columns: Record<string, string | undefined> = {};

  TRUSTEE_CRITERIA.forEach(({ key }) => {
    columns[trusteeCriterionExportColumn(key)] = trusteeAnswer(data[key]);
  });
  columns[trusteeCriterionExportColumn(TRUSTEE_ANNEX_SUB_QUESTION.key)] =
    trusteeAnswer(data[TRUSTEE_ANNEX_SUB_QUESTION.key]);

  const trusteeOutcome = resolveTrusteeOutcome(data);

  columns["TrusteeOutcome"] = trusteeOutcome.status;
  columns["TrusteeAnnexOutcome"] = resolveAnnexOutcome(data).status;

  // T for both eligible outcomes; TrusteeOutcome tells them apart.
  columns["TrusteeEligible"] =
    trusteeOutcome.status === "ELIGIBLE" ||
    trusteeOutcome.status === "ELIGIBLE_REQUIRES_AC_APPROVAL"
      ? "T"
      : "F";

  columns["TrusteeChecklistComplete"] = isTrusteeAssessmentComplete(data)
    ? "Y"
    : "N";

  columns["TrusteeDenialNotes"] = removeNewlines(data.trusteeDenialNotes);

  columns["Warden_TrusteeApproved"] = data.trusteeWardenTrusteeApproved;
  columns["Warden_AnnexApproved"] = data.trusteeWardenAnnexApproved;
  columns["ContractMonitor_TrusteeApproved"] =
    data.trusteeContractMonitorApproved;
  columns["AC_TrusteeApproved"] = data.trusteeACApproved;

  return columns;
}

/**
 * Returns the trustee columns for one draft, chosen by the trusteeFormVersion
 * the form stamped on it. A missing or unrecognized marker reads as the
 * twelve-question checklist.
 */
export function trusteeExportColumns(
  data: TrusteeFormData,
): Record<string, string | undefined> {
  return data.trusteeFormVersion === TRUSTEE_FORM_VERSION.criteria
    ? criteriaTrusteeColumns(data)
    : legacyTrusteeColumns(data);
}
