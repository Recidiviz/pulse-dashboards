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

import { deleteField } from "firebase/firestore";
import { maxBy } from "lodash";

import { isDemoMode } from "~client-env-utils";
import { UsIaEarlyDischargeCharge } from "~datatypes";

import { OpportunityFormComponentName } from "../../../core/WorkflowsLayouts";
import { getOfficerFullName } from "../../../core/WorkflowsOfficerName/getOfficerFullName";
import {
  formatNameFirstLast,
  formatWorkflowsDate,
  formatWorkflowsDateString,
} from "../../../utils";
import { UsIaEarlyDischargeOpportunity } from "../UsIa";
import {
  UsIaEarlyDischargeApproval,
  UsIaEarlyDischargeOfficerDetails,
  UsIaEarlyDischargeSubmission,
} from "../UsIa/UsIaEarlyDischargeOpportunity/types";
import { FormBase } from "./FormBase";
import { currentUserName, resolveCurrentUserName } from "./utils";

type PenaltyChargeExternalIdKey = `penaltyChargeExternalId${number}`;
type SentencePenaltyTypeKey = `sentencePenaltyType${number}`;
type PenaltyValueKey = `penaltyValue${number}`;
type SentencePenaltyModifierKey = `sentencePenaltyModifier${number}`;
type SentenceDateKey = `sentenceDate${number}`;
export type PenaltyRecords = Record<
  | PenaltyChargeExternalIdKey
  | SentencePenaltyTypeKey
  | PenaltyValueKey
  | SentencePenaltyModifierKey
  | SentenceDateKey,
  string
>;

type ChargeExternalIdKey = `chargeExternalId${number}`;
type CauseNumberKey = `causeNumber${number}`;
type JurisdictionKey = `jurisdiction${number}`;
type CountsKey = `counts${number}`;
type DescriptionKey = `description${number}`;
type StatuteKey = `statute${number}`;
type ClassificationTypeRawTextKey = `classificationTypeRawText${number}`;
type CrimeCdOffenseTypeKey = `crimeCdOffenseType${number}`;
type TddKey = `tdd${number}`;
type SddKey = `sdd${number}`;
export type ChargeRecords = Record<
  | ChargeExternalIdKey
  | CauseNumberKey
  | JurisdictionKey
  | CountsKey
  | DescriptionKey
  | StatuteKey
  | ClassificationTypeRawTextKey
  | CrimeCdOffenseTypeKey
  | TddKey
  | SddKey,
  string
>;

export type UsIaEarlyDischargeDraftData = {
  usCitizenshipStatus: string;
  todaysDate: string;
  iconNumber: string;
  clientFullName: string;
  supervisionType: string;
  supervisionStartDate: string;
  supervisionEndDate: string;

  numberOfCharges: number;
  numberOfPenalties: number;

  officerFullName: string;
  staffTitle: string;
  workUnit: string;

  dischargeDate: string;
  approverFullName: string;
  approverTitle: string;
  officerSignatureCbc: string;
  officerSignatureIdCbc: string;
  approverSignatureCbc: string;
  approverSignatureIdCbc: string;
  officerSignatureParole: string;
  officerSignatureIdParole: string;
  officerSignatureDateParole: string;
  approverSignatureParole: string;
  approverSignatureDateParole: string;
  approverSignatureIdParole: string;
  progressAndRecommendations: string;
  caseNumbers: string;

  hasCompletedProbation: boolean;
  clientStatusProbationForm: string;
  clientStatusDateProbationForm: string;
  remainsFinanciallyLiable: boolean;
  grantedDeferredJudgement: boolean;
  hasOtherProbationDischargeOrder: boolean;
  otherProbationDischargeOrderDetails: string;
} & PenaltyRecords &
  ChargeRecords &
  Record<NarrativeKey, string> &
  Record<DeselectedChargeKey, boolean>;

// One narrative per jurisdiction, such as "narrative-BLACK HAWK", because each
// jurisdiction becomes its own ICON discharge order.
export type NarrativeKey = `narrative-${string}`;

export function narrativeKey(jurisdiction: string): NarrativeKey {
  return `narrative-${jurisdiction}`;
}

// Charges start selected, so the draft records only the ones an officer
// deselects, such as "deselected-CHARGE-001": true.
export type DeselectedChargeKey = `deselected-${string}`;

export function deselectedChargeKey(
  chargeExternalId: string,
): DeselectedChargeKey {
  return `deselected-${chargeExternalId}`;
}

export function packDraftData(draftData: UsIaEarlyDischargeDraftData) {
  const {
    usCitizenshipStatus,
    todaysDate,
    iconNumber,
    clientFullName,
    supervisionType,
    supervisionStartDate,
    supervisionEndDate,
    officerFullName,
    staffTitle,
    workUnit,
    dischargeDate,
    approverSignatureDateParole,
    officerSignatureDateParole,
    hasCompletedProbation,
    clientStatusProbationForm,
    clientStatusDateProbationForm,
    caseNumbers,
    remainsFinanciallyLiable,
    grantedDeferredJudgement,
    hasOtherProbationDischargeOrder,
    otherProbationDischargeOrderDetails,
    progressAndRecommendations,
    approverTitle,
    approverFullName,
    officerSignatureCbc,
    officerSignatureParole,
    approverSignatureCbc,
    approverSignatureParole,
  } = draftData;

  const penalties = [];
  for (let i = 0; i < draftData.numberOfPenalties; i++) {
    penalties.push({
      penaltyValue: draftData[`penaltyValue${i}`],
      penaltyType: draftData[`sentencePenaltyType${i}`],
      penaltyModifier: draftData[`sentencePenaltyModifier${i}`],
      sentenceDate: draftData[`sentenceDate${i}`],
      chargeExternalId: draftData[`penaltyChargeExternalId${i}`],
    });
  }

  const charges = [];
  for (let i = 0; i < draftData.numberOfCharges; i++) {
    const chargePenalties = penalties.filter((p) => {
      return p.chargeExternalId === draftData[`chargeExternalId${i}`];
    });

    charges.push({
      causeNumber: draftData[`causeNumber${i}`],
      jurisdiction: draftData[`jurisdiction${i}`],
      counts: String(draftData[`counts${i}`]),
      description: draftData[`description${i}`],
      statute: draftData[`statute${i}`],
      classification: draftData[`classificationTypeRawText${i}`],
      tdd: draftData[`tdd${i}`],
      sdd: draftData[`sdd${i}`],
      chargePenalties,
    });
  }

  return {
    usCitizenshipStatus,
    todaysDate,
    iconNumber,
    clientFullName,
    supervisionType,
    supervisionStartDate,
    supervisionEndDate,
    officerFullName,
    staffTitle,
    workUnit,
    dischargeDate,
    approverSignatureDateParole,
    officerSignatureDateParole,
    officerSignatureCbc,
    officerSignatureParole,
    approverSignatureCbc,
    approverSignatureParole,
    approverTitle,
    approverFullName,
    progressAndRecommendations,
    hasCompletedProbation,
    clientStatusProbationForm,
    clientStatusDateProbationForm,
    caseNumbers,
    remainsFinanciallyLiable,
    grantedDeferredJudgement,
    hasOtherProbationDischargeOrder,
    otherProbationDischargeOrderDetails,
    charges,
    penalties,
  };
}

export class UsIaEarlyDischargeForm extends FormBase<
  UsIaEarlyDischargeDraftData,
  UsIaEarlyDischargeOpportunity
> {
  get isV2(): boolean {
    return !!this.rootStore.userStore.activeFeatureVariants
      .usIaEarlyDischargeV2;
  }

  get formContents(): OpportunityFormComponentName {
    if (this.isV2) {
      return "FormUsIaEarlyDischargeV2";
    }
    if (this.person.supervisionType === "PAROLE") {
      return "FormUsIaEarlyDischargeParole";
    }
    return "FormUsIaEarlyDischargeProbation";
  }

  /**
   * V2 never allows revert. Narratives live only in the draft, so reverting
   * would wipe narratives under review and the record of reports already
   * sent to ICON.
   */
  get allowRevert(): boolean {
    return !this.isV2;
  }

  staffAttributesFor(officerExternalId: string | undefined) {
    if (officerExternalId === undefined) return undefined;
    return this.opportunity.record.formInformation.staffAttributes.find(
      (s) => s.officerExternalId === officerExternalId,
    );
  }

  /**
   * Returns the full name of the given officer's supervisor, or undefined if
   * staffAttributes lists no supervisor for them or the staff list has no
   * record for that supervisor. staffAttributes carries only the supervisor's
   * ID, so the name comes from the staff list.
   */
  supervisorName(officerExternalId: string | undefined): string | undefined {
    const supervisorExternalId =
      this.staffAttributesFor(officerExternalId)?.supervisorExternalId;
    // getOfficerFullName matches by email when the ID is empty, and would
    // return a staff member with no email.
    if (!supervisorExternalId) return undefined;
    return getOfficerFullName(
      this.rootStore.workflowsStore.availableOfficersWithOrWithoutCaseloads,
      supervisorExternalId,
      undefined,
      undefined,
    );
  }

  /**
   * Returns the name of the supervisor of the officer who last sent the charge
   * for approval, or undefined if it was never sent or the name can't be found.
   */
  supervisorNameForCharge(chargeExternalId: string): string | undefined {
    const submission =
      this.opportunity.updates?.charges?.[chargeExternalId]
        ?.submittedForApproval;
    return this.supervisorName(submission?.officerDetails.externalId);
  }

  getCurrentUserFromFormRecord() {
    return this.staffAttributesFor(
      this.rootStore.userStore.userAppMetadata?.externalId,
    );
  }

  /**
   * Returns the signature details for the current user, who signs the report
   * when they submit it. The ID and name come from their login; the title
   * comes from staffAttributes, which lists only the client's supervising
   * officers. A Recidiviz user gets no ID, so approval never sends one to
   * ICON, except in demo and offline mode, where they sign as the staff
   * member they're viewing as.
   */
  get currentOfficerDetails(): UsIaEarlyDischargeOfficerDetails {
    const { userStore, workflowsStore } = this.rootStore;
    const { externalId } = userStore;
    const officerExternalId =
      externalId === "RECIDIVIZ" ? undefined : externalId;
    const staff = this.staffAttributesFor(officerExternalId);
    return {
      externalId: officerExternalId,
      name: currentUserName(userStore, workflowsStore.user?.info),
      title: staff?.staffTitle || undefined,
    };
  }

  /**
   * Returns the signature details for the current user, who signs as the
   * supervisor when they approve the report. The ID is the one approval sends
   * to ICON as the supervisor. The title comes from the staffAttributes entry
   * that names them as its officer's supervisor.
   */
  get currentApproverDetails(): UsIaEarlyDischargeOfficerDetails {
    const { userStore, workflowsStore } = this.rootStore;
    const { externalId } = userStore;
    const staff = this.opportunity.record.formInformation.staffAttributes.find(
      (s) => s.supervisorExternalId === externalId,
    );
    return {
      externalId,
      name: currentUserName(userStore, workflowsStore.user?.info),
      title: staff?.supervisorTitle || undefined,
    };
  }

  /**
   * Returns who sent the given charges to the supervisor and when, if all of
   * them have been sent. If they were sent at different times, returns the
   * most recent submission.
   */
  sentSubmission(
    charges: UsIaEarlyDischargeCharge[],
  ): UsIaEarlyDischargeSubmission | undefined {
    const { opportunity } = this;
    if (
      charges.some(({ chargeExternalId }) =>
        opportunity.isChargeSendable(chargeExternalId),
      )
    )
      return undefined;
    const submissions = charges.map(
      ({ chargeExternalId }) =>
        opportunity.updates?.charges?.[chargeExternalId]?.submittedForApproval,
    );
    if (!submissions.every(Boolean)) return undefined;
    const latest = maxBy(submissions, (submission) =>
      submission?.date.toMillis(),
    );
    if (!latest) return undefined;
    return {
      date: latest.date.toDate(),
      officerDetails: latest.officerDetails,
    };
  }

  /**
   * Returns who approved the given charges and when, if all of them have been
   * approved. If they were approved at different times, returns the most
   * recent approval.
   */
  approval(
    charges: UsIaEarlyDischargeCharge[],
  ): UsIaEarlyDischargeApproval | undefined {
    const { opportunity } = this;
    if (
      charges.some(
        ({ chargeExternalId }) =>
          opportunity.isChargeSendable(chargeExternalId) ||
          opportunity.chargeStatus(chargeExternalId) === "SUPERVISOR_REVIEW",
      )
    )
      return undefined;
    const approvals = charges.map(
      ({ chargeExternalId }) =>
        opportunity.updates?.charges?.[chargeExternalId]?.approved,
    );
    if (!approvals.every(Boolean)) return undefined;
    const latest = maxBy(approvals, (approved) => approved?.date.toMillis());
    if (!latest) return undefined;
    return {
      date: latest.date.toDate(),
      supervisorDetails: latest.supervisorDetails,
    };
  }

  /**
   * Returns whether the charge is chosen to go out with the next submission. A
   * charge in supervisor review is always selected, since the report under
   * review includes it. A charge already sent to ICON, or with an unknown
   * status, never is. A charge that could be sent isn't selected while the
   * report is in review, and the officer's saved choice applies again once
   * review ends.
   */
  isChargeSelected(chargeExternalId: string): boolean {
    if (this.opportunity.chargeStatus(chargeExternalId) === "SUPERVISOR_REVIEW")
      return true;
    if (
      !this.opportunity.isChargeSendable(chargeExternalId) ||
      this.opportunity.hasRecordChargesInReview
    )
      return false;
    return this.draftData[deselectedChargeKey(chargeExternalId)] !== true;
  }

  /**
   * Returns whether the officer can't choose the charge: every charge is
   * locked while the report is in review, and otherwise a charge with ICON or
   * with an unknown status is.
   */
  isChargeLocked(chargeExternalId: string): boolean {
    if (this.opportunity.hasRecordChargesInReview) return true;
    return (
      this.opportunity.chargeStatus(chargeExternalId) !== "SUPERVISOR_REVIEW" &&
      !this.opportunity.isChargeSendable(chargeExternalId)
    );
  }

  /**
   * Returns the jurisdictions with no charge chosen to send that already sent
   * something, keeping record order. Each maps to the charges in its most
   * recent ICON submission, which shows read-only.
   */
  get jurisdictionsSentToIcon(): Map<string, UsIaEarlyDischargeCharge[]> {
    const submitted = new Map<string, UsIaEarlyDischargeCharge[]>();
    const selected = this.selectedChargesByJurisdiction;
    this.opportunity.chargesByJurisdiction.forEach(
      (allCharges, jurisdiction) => {
        // A jurisdiction with nothing chosen to send shows what it already
        // sent, read-only, so its status, narrative and any ICON error stay on
        // the page even while its new charges are unchecked.
        const charges = allCharges.filter(
          ({ chargeExternalId }) =>
            !this.opportunity.isChargeSendable(chargeExternalId),
        );
        if (charges.length === 0 || selected.has(jurisdiction)) return;
        // Unknown statuses can't be placed in a submission, so they all show
        // and the block's status reads unknown. Otherwise the block shows the
        // most recent submission's charges.
        const hasUnknown = charges.some(
          ({ chargeExternalId }) =>
            this.opportunity.chargeStatus(chargeExternalId) === "UNKNOWN",
        );
        const submissionIds = new Set(
          this.opportunity.latestIconSubmissionChargeIds(jurisdiction),
        );
        submitted.set(
          jurisdiction,
          hasUnknown
            ? charges
            : charges.filter(({ chargeExternalId }) =>
                submissionIds.has(chargeExternalId),
              ),
        );
      },
    );
    return submitted;
  }

  /**
   * Returns whether Step 2 shows any jurisdiction block: a jurisdiction with
   * selected charges, or one already submitted.
   */
  get hasJurisdictionBlocks(): boolean {
    return (
      this.selectedChargesByJurisdiction.size > 0 ||
      this.jurisdictionsSentToIcon.size > 0
    );
  }

  /**
   * Returns whether any charge shows a checkbox, which the selection counts
   * need, since "selected" means a checked box.
   */
  get hasSelectableCharges(): boolean {
    return [...this.opportunity.chargesByJurisdiction.values()]
      .flat()
      .some(({ chargeExternalId }) => !this.isChargeLocked(chargeExternalId));
  }

  /** Returns whether any charge is eligible or sent back. */
  get hasSendableCharges(): boolean {
    return [...this.opportunity.chargesByJurisdiction.values()]
      .flat()
      .some(({ chargeExternalId }) =>
        this.opportunity.isChargeSendable(chargeExternalId),
      );
  }

  async setChargesSelected(chargeExternalIds: string[], selected: boolean) {
    return this.updateDraftDataFields(
      Object.fromEntries(
        chargeExternalIds.map((id) => [
          deselectedChargeKey(id),
          selected ? deleteField() : true,
        ]),
      ),
    );
  }

  /**
   * Returns the opportunity's charges grouped by jurisdiction, keeping only
   * selected charges and dropping jurisdictions with none left.
   */
  get selectedChargesByJurisdiction(): Map<string, UsIaEarlyDischargeCharge[]> {
    const selected = new Map<string, UsIaEarlyDischargeCharge[]>();
    this.opportunity.chargesByJurisdiction.forEach((charges, jurisdiction) => {
      const selectedCharges = charges.filter((charge) =>
        this.isChargeSelected(charge.chargeExternalId),
      );
      if (selectedCharges.length > 0) {
        selected.set(jurisdiction, selectedCharges);
      }
    });
    return selected;
  }

  /**
   * Returns how many of the opportunity's charges are selected, across all
   * jurisdictions.
   */
  get selectedChargeCount(): number {
    return [...this.selectedChargesByJurisdiction.values()].flat().length;
  }

  /**
   * Returns the selected jurisdictions whose narrative is empty after
   * trimming, in the order the form shows them.
   */
  get jurisdictionsMissingNarrative(): string[] {
    return [...this.selectedChargesByJurisdiction.keys()].filter(
      (jurisdiction) => !this.formData[narrativeKey(jurisdiction)]?.trim(),
    );
  }

  /**
   * Returns the jurisdictions in supervisor review whose narrative is empty
   * after trimming, in the order the form shows them.
   */
  get jurisdictionsInReviewMissingNarrative(): string[] {
    return [...this.opportunity.chargesInReviewByJurisdiction.keys()].filter(
      (jurisdiction) => !this.formData[narrativeKey(jurisdiction)]?.trim(),
    );
  }

  get currentUserIsSupervisingOfficer(): boolean {
    // isDemoMode allows Recidiviz users to demo signature functionality
    return isDemoMode() || !!this.getCurrentUserFromFormRecord();
  }

  currentUserCanSignApproverField(formType: "cbc" | "parole"): boolean {
    if (isDemoMode()) return true;

    const { userStore } = this.rootStore;
    const signatureField =
      formType === "cbc" ? "officerSignatureCbc" : "officerSignatureParole";

    if (!this.formData[signatureField]) return false;

    const idField =
      formType === "cbc" ? "officerSignatureIdCbc" : "officerSignatureIdParole";

    return userStore.userAppMetadata?.externalId !== this.formData[idField];
  }

  prefilledDataTransformer(): Partial<UsIaEarlyDischargeDraftData> {
    if (!this.opportunity.record || !this.person) return {};

    const {
      formInformation: { USCitizenshipStatus, charges, penalties },
    } = this.opportunity.record;

    const numberOfCharges = charges.length;
    const chargeData: ChargeRecords = {};

    for (let i = 0; i < numberOfCharges; i++) {
      const {
        chargeExternalId,
        causeNumber,
        jurisdiction,
        counts,
        description,
        classificationTypeRawText,
        statute,
        sdd,
        tdd,
      } = charges[i];

      chargeData[`chargeExternalId${i}`] = chargeExternalId;
      chargeData[`causeNumber${i}`] = causeNumber;
      chargeData[`jurisdiction${i}`] = jurisdiction;
      chargeData[`counts${i}`] = `${counts}`;
      chargeData[`description${i}`] = description;
      chargeData[`classificationTypeRawText${i}`] = classificationTypeRawText;
      chargeData[`statute${i}`] = statute;
      chargeData[`tdd${i}`] = formatWorkflowsDateString(tdd, "");
      chargeData[`sdd${i}`] = formatWorkflowsDateString(sdd, "");
    }

    const caseNumbers = charges.map((charge) => charge.causeNumber).join(", ");

    const numberOfPenalties = penalties.length;
    const penaltyData: PenaltyRecords = {};

    for (let i = 0; i < numberOfPenalties; i++) {
      const {
        chargeExternalId,
        sentencePenaltyType,
        sentencePenaltyModifier,
        sentenceDate,
        penaltyValue,
      } = penalties[i];

      penaltyData[`penaltyChargeExternalId${i}`] = chargeExternalId;
      penaltyData[`penaltyValue${i}`] = penaltyValue;
      penaltyData[`sentencePenaltyType${i}`] = sentencePenaltyType;
      penaltyData[`sentencePenaltyModifier${i}`] = sentencePenaltyModifier;
      penaltyData[`sentenceDate${i}`] = sentenceDate;
    }

    const {
      externalId,
      supervisionType,
      supervisionStartDate,
      expirationDate,
    } = this.person;

    const { userStore, workflowsStore } = this.rootStore;

    const staff = this.getCurrentUserFromFormRecord();

    const staffTitle = staff?.staffTitle || "";
    const workUnit = staff?.workUnit || "";
    const officerFullName = resolveCurrentUserName(
      userStore,
      workflowsStore.user?.info,
      staff,
    );

    const todaysDate = formatWorkflowsDate(new Date());

    return {
      usCitizenshipStatus: USCitizenshipStatus || "",
      todaysDate,
      iconNumber: externalId,
      clientFullName: formatNameFirstLast(this.person.fullName),
      supervisionType,
      supervisionStartDate: formatWorkflowsDate(supervisionStartDate),
      supervisionEndDate: formatWorkflowsDate(expirationDate),
      officerFullName,
      staffTitle,
      workUnit,
      caseNumbers,

      hasCompletedProbation: false,
      remainsFinanciallyLiable: false,
      grantedDeferredJudgement: false,
      hasOtherProbationDischargeOrder: false,

      numberOfCharges,
      ...chargeData,
      numberOfPenalties,
      ...penaltyData,
    };
  }
}
