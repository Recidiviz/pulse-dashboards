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

import { DocumentData } from "@google-cloud/firestore";
import { captureException, captureMessage } from "@sentry/react";
import { isAxiosError } from "axios";
import { Timestamp } from "firebase/firestore";

import {
  UsIaEarlyDischargeCharge,
  UsIaEarlyDischargeRecord,
  usIaEarlyDischargeSchema,
} from "~datatypes";

import { OPPORTUNITY_STATUS_COLORS } from "../../../../core/utils/workflowsUtils";
import { workflowsUrl } from "../../../../core/views";
import {
  OfficerApprovalRequest,
  OfficerDenialRequest,
  SupervisorResponse,
} from "../../../../FirestoreStore";
import { UsIaEarlyDischargeActionsMetadata } from "../../../../RootStore/AnalyticsStore/AnalyticsStore";
import { Client } from "../../../Client";
import {
  narrativeKey,
  UsIaEarlyDischargeForm,
} from "../../Forms/UsIaEarlyDischargeForm";
import { OpportunityBase } from "../../OpportunityBase";
import {
  ActedOnTextAddition,
  OpportunityBannerInfo,
  OpportunityRequirement,
  OpportunityTab,
  RevertConfirmationCopy,
} from "../../types";
import { RELEVANT_ED_DENIAL_REASONS } from "..";
import { UsIaSupervisionLevelDowngradeOpportunity } from "../UsIaSupervisionLevelDowngradeOpportunity";
import {
  US_IA_EARLY_DISCHARGE_CHARGE_STATUSES,
  UsIaEarlyDischargeChargeEntry,
  UsIaEarlyDischargeChargeStatus,
  UsIaEarlyDischargeClientStatus,
  UsIaEarlyDischargeOfficerDetails,
  UsIaEarlyDischargeOpportunityUpdate,
  UsIaEarlyDischargeStatus,
  UsIaEarlyDischargeStatusDetails,
} from "./types";

export const PUBLIC_SAFETY_KEY = "PUBLIC SAFETY";

// A jurisdiction takes the first of these that any of its charges has.
// UNKNOWN leads so a bad value is never hidden behind a known one.
const JURISDICTION_STATUS_PRECEDENCE: UsIaEarlyDischargeStatus[] = [
  "UNKNOWN",
  "SUPERVISOR_REVIEW",
  "REVISIONS_REQUESTED",
  "ELIGIBLE",
  "FAILURE",
  "IN_PROGRESS",
  "SUCCESS",
];

// Returns when the charge reached the given status: the officer's submit, the
// supervisor's send-back, or the backend's last ICON write.
function statusTimestamp(
  status: UsIaEarlyDischargeStatus,
  entry: UsIaEarlyDischargeChargeEntry | undefined,
): Timestamp | undefined {
  switch (status) {
    case "SUPERVISOR_REVIEW":
      return entry?.submittedForApproval?.date;
    case "REVISIONS_REQUESTED":
      return entry?.revisionsRequested?.date;
    default:
      return entry?.__loadedAt;
  }
}

// The statuses a charge can have once it has gone to ICON.
const ICON_STATUSES = new Set<UsIaEarlyDischargeStatus>([
  "IN_PROGRESS",
  "SUCCESS",
  "FAILURE",
]);

/** A charge that went to ICON, with its status details. */
type IconCharge = {
  chargeExternalId: string;
  details: UsIaEarlyDischargeStatusDetails;
};

// Keyed by charge and raw status, so a bad value reaches Sentry once per page
// load instead of on every render that reads it.
const reportedUnknownChargeStatuses = new Set<string>();

function isKnownChargeStatus(
  status: string,
): status is UsIaEarlyDischargeChargeStatus {
  return (US_IA_EARLY_DISCHARGE_CHARGE_STATUSES as readonly string[]).includes(
    status,
  );
}

export class UsIaEarlyDischargeOpportunity extends OpportunityBase<
  Client,
  UsIaEarlyDischargeRecord["output"],
  UsIaEarlyDischargeOpportunityUpdate
> {
  form?: UsIaEarlyDischargeForm = undefined;

  constructor(client: Client, record: DocumentData) {
    super(
      client,
      "usIaEarlyDischarge",
      client.rootStore,
      usIaEarlyDischargeSchema.parse(record),
    );

    const {
      workflowsStore: {
        featureVariants: { usIaEarlyDischargeForms },
      },
    } = client.rootStore;

    if (usIaEarlyDischargeForms) {
      this.form = new UsIaEarlyDischargeForm(this, client.rootStore);
    }
  }

  /**
   * Returns the charge IDs in the jurisdiction's most recent ICON submission:
   * the charges sharing the status and time of the charge the backend wrote
   * last. The backend writes one status and time to every charge in a
   * submission, so these are exactly the charges sent with it. Empty when
   * nothing in the jurisdiction went to ICON.
   */
  latestIconSubmissionChargeIds(jurisdiction: string): string[] {
    const latest = this.latestIconCharge(jurisdiction);
    if (!latest) return [];

    return this.chargesSentToIcon(jurisdiction)
      .filter(
        ({ details }) =>
          details.status === latest.details.status &&
          details.date?.getTime() === latest.details.date?.getTime(),
      )
      .map(({ chargeExternalId }) => chargeExternalId);
  }

  requiresRevertConfirmation = true;

  revertConfirmationCopy: RevertConfirmationCopy = {
    headerText: "Are you sure you want to revert all changes?",
    descriptionText:
      "Reverting all changes will delete any action plans and notes connected to this client. Client will be placed in the Eligible Now tab.",
  };

  get mostRecentActions() {
    return this.actionHistory?.slice(-2);
  }

  get clientStatus(): UsIaEarlyDischargeClientStatus {
    const officerAction = this.latestAction;
    const supervisorResponse = officerAction?.supervisorResponse;

    if (this.denied) {
      return "DENIED";
    }

    // The V2 form records review per charge instead of in the action history.
    if (this.hasChargesInSupervisorReview) return "DISCHARGE_FORM_REVIEW";

    if (this.isSubmitted) {
      return "SUBMITTED";
    }

    if (!officerAction || officerAction.isStale) return "ELIGIBLE_NOW";

    // A discharge request has been submitted
    if (officerAction.type === "APPROVAL" && !supervisorResponse)
      return "DISCHARGE_FORM_REVIEW";

    // A denial request has been submitted
    if (officerAction.type === "DENIAL" && !supervisorResponse)
      return officerAction.denialReasons.includes(PUBLIC_SAFETY_KEY)
        ? "ACTION_PLAN_REVIEW"
        : "SNOOZE_REVIEW";

    // A discharge request has been approved
    if (
      officerAction.type === "APPROVAL" &&
      supervisorResponse?.type === "APPROVAL"
    )
      return "READY_FOR_DISCHARGE";

    // A discharge request has been approved
    if (
      officerAction.type === "APPROVAL" &&
      supervisorResponse?.type === "APPROVAL"
    )
      return "READY_FOR_DISCHARGE";

    // A denial request has been denied
    if (
      officerAction.type === "DENIAL" &&
      supervisorResponse?.type === "DENIAL"
    )
      return "ACTION_PLAN_REVIEW_REVISION";

    // A discharge request has been denied - with the current opportunity lifecycle,
    // this state should be unreachable.
    if (
      officerAction.type === "APPROVAL" &&
      supervisorResponse?.type === "DENIAL"
    )
      throw new Error(
        "Expected to be unreachable state. A discharge request was denied without creating a new denial request or action being marked stale.",
      );

    return "ELIGIBLE_NOW";
  }

  get eligibleStatusMessage(): string | undefined {
    if (this.clientStatus === "READY_FOR_DISCHARGE") {
      return "Ready for Discharge";
    }
    if (this.clientStatus === "ACTION_PLAN_REVIEW_REVISION") {
      return "Action Plan Review";
    }
    if (this.clientStatus === "DISCHARGE_FORM_REVIEW") {
      return "Discharge Form Review";
    }

    return "Eligible Now";
  }

  get snoozeReviewStatusMessage() {
    if (this.clientStatus === "ACTION_PLAN_REVIEW") {
      return "Action Plan Review";
    }
    if (this.clientStatus === "SNOOZE_REVIEW") {
      return "Indefinite Snooze Review";
    }
    return super.snoozeReviewStatusMessage;
  }

  get customStatusPalette() {
    if (
      this.clientStatus === "ACTION_PLAN_REVIEW" ||
      this.clientStatus === "ACTION_PLAN_REVIEW_REVISION"
    ) {
      return OPPORTUNITY_STATUS_COLORS.almostEligible;
    }
    if (this.clientStatus === "DISCHARGE_FORM_REVIEW") {
      return OPPORTUNITY_STATUS_COLORS.submitted;
    }
  }

  tabTitle(): OpportunityTab {
    switch (this.clientStatus) {
      case "DENIED":
        return this.deniedTabTitle;
      case "SUBMITTED":
        return this.submittedTabTitle;
      case "ACTION_PLAN_REVIEW_REVISION":
        return "Revisions Requests";
      case "ACTION_PLAN_REVIEW":
      case "SNOOZE_REVIEW":
      case "DISCHARGE_FORM_REVIEW":
        return this.supervisorReviewTabTitle;
      case "READY_FOR_DISCHARGE":
        return "Ready for Discharge";
      default:
        return "Eligible Now";
    }
  }

  async setOfficerAction(
    officerActionParams: OfficerApprovalRequest | OfficerDenialRequest,
  ): Promise<void> {
    const officerAction = {
      date: Timestamp.fromDate(new Date()),
      by: this.userName,
      ...this.byUidField,
      isStale: false,
      ...officerActionParams,
    };
    const updatedActionHistory = (this.actionHistory ?? []).concat(
      officerAction,
    );

    const { userPseudoId } = this.rootStore.userStore;

    const actionMetadata: UsIaEarlyDischargeActionsMetadata["action"] =
      officerAction.type === "DENIAL"
        ? {
            type: officerAction.type,
            actionPlan: officerAction.actionPlan,
          }
        : { type: officerAction.type, additionalNotes: officerAction.notes };

    const originalStatus = this.clientStatus;
    const originalReviewStatus = this.reviewStatus;

    await this.rootStore.firestoreStore.updateOpportunityActionHistory({
      opportunity: this,
      actionHistory: updatedActionHistory,
      stateCode: this.person.stateCode,
    });

    // TODO(#9770): remove IA specific tracking events once the state agnostic
    // event has replaced it in the views
    this.rootStore.analyticsStore.trackUsIaEarlyDischargeOpportunityActions({
      staffId: userPseudoId ?? this.currentUserEmail,
      justiceInvolvedPersonId: this.person.pseudonymizedId,
      action: actionMetadata,
      currentStatus: originalStatus,
      subsequentStatus: this.clientStatus,
    });

    this.rootStore.analyticsStore.trackOpportunityApprovalActions({
      opportunityType: this.type,
      opportunityId: this.sentryTrackingId,
      staffId: userPseudoId ?? this.currentUserEmail,
      justiceInvolvedPersonId: this.person.pseudonymizedId,
      action: actionMetadata,
      currentStatus: originalReviewStatus,
      subsequentStatus: this.reviewStatus,
    });
  }

  async setSupervisorResponse(
    supervisorResponseParams: Omit<SupervisorResponse, "date" | "by">,
  ): Promise<void> {
    const supervisorResponse = {
      date: Timestamp.fromDate(new Date()),
      by: this.userName,
      ...this.byUidField,
      ...supervisorResponseParams,
    } as SupervisorResponse;

    if (!this.actionHistory || !this.latestAction) {
      throw new Error(
        `Supervisor cannot respond when there is no existing Action History`,
      );
    }

    const updatedOfficerAction = {
      ...this.latestAction,
      supervisorResponse,
    };

    const updatedActionHistory = this.actionHistory
      .slice(0, -1)
      .concat(updatedOfficerAction);

    const { userPseudoId } = this.rootStore.userStore;
    const actionMetadata: UsIaEarlyDischargeActionsMetadata["action"] = {
      type: this.latestAction.type,
      supervisorResponseType: supervisorResponse.type,
      revisionRequest:
        supervisorResponse.type === "DENIAL"
          ? supervisorResponse.revisionRequest
          : undefined,
    };

    const originalStatus = this.clientStatus;
    const originalReviewStatus = this.reviewStatus;

    await this.rootStore.firestoreStore.updateOpportunityActionHistory({
      opportunity: this,
      actionHistory: updatedActionHistory,
      stateCode: this.person.stateCode,
    });

    // TODO(#9770): remove IA specific tracking events once the state agnostic
    // event has replaced it in the views
    this.rootStore.analyticsStore.trackUsIaEarlyDischargeOpportunityActions({
      staffId: userPseudoId ?? this.currentUserEmail,
      justiceInvolvedPersonId: this.person.pseudonymizedId,
      action: actionMetadata,
      currentStatus: originalStatus,
      subsequentStatus: this.clientStatus,
    });

    this.rootStore.analyticsStore.trackOpportunityApprovalActions({
      opportunityType: this.type,
      opportunityId: this.sentryTrackingId,
      staffId: userPseudoId ?? this.currentUserEmail,
      justiceInvolvedPersonId: this.person.pseudonymizedId,
      action: actionMetadata,
      currentStatus: originalReviewStatus,
      subsequentStatus: this.reviewStatus,
    });
  }

  async deleteActionHistory(): Promise<void> {
    const { userPseudoId } = this.rootStore.userStore;
    const actionMetadata: UsIaEarlyDischargeActionsMetadata["action"] = this
      .latestAction
      ? {
          type: this.latestAction.type,
          supervisorResponseType: this.latestAction.supervisorResponse?.type,
        }
      : undefined;

    const originalStatus = this.clientStatus;
    const originalReviewStatus = this.reviewStatus;

    await this.rootStore.firestoreStore.deleteOpportunityActionHistory(this);

    // TODO(#9770): remove IA specific tracking events once the state agnostic
    // event has replaced it in the views
    this.rootStore.analyticsStore.trackUsIaEarlyDischargeOpportunityActions({
      staffId: userPseudoId ?? this.currentUserEmail,
      justiceInvolvedPersonId: this.person.pseudonymizedId,
      action: actionMetadata,
      currentStatus: originalStatus,
      subsequentStatus: this.clientStatus,
      revert: true,
    });

    this.rootStore.analyticsStore.trackOpportunityApprovalActions({
      opportunityType: this.type,
      opportunityId: this.sentryTrackingId,
      staffId: userPseudoId ?? this.currentUserEmail,
      justiceInvolvedPersonId: this.person.pseudonymizedId,
      action: actionMetadata,
      currentStatus: originalReviewStatus,
      subsequentStatus: this.reviewStatus,
    });
  }

  get requirementsMet(): OpportunityRequirement[] {
    const customReqs = [] as OpportunityRequirement[];
    const {
      victimFlag,
      violationsPast6MonthsFlag,
      dnaRequirementStatus,
      dnaSubmittedFlag,
    } = this.record.metadata;

    if (!victimFlag) {
      customReqs.push({ text: "Has no DOC-registered victim" });
    }
    if (!violationsPast6MonthsFlag) {
      customReqs.push({
        text: "Has no violation incidents dated within the past 6 months",
      });
    }
    if (dnaRequirementStatus === "Not Required") {
      customReqs.push({
        text: "DNA is not required to be collected or uploaded to CODIS",
      });
    } else if (dnaSubmittedFlag) {
      customReqs.push({
        text: "DNA has been collected and successfully uploaded to CODIS",
      });
    }
    return super.requirementsMet.concat(customReqs);
  }

  get requirementsAlmostMet(): OpportunityRequirement[] {
    const customReqs = [] as OpportunityRequirement[];
    const {
      victimFlag,
      violationsPast6MonthsFlag,
      dnaSubmittedFlag,
      dnaRequirementStatus,
      openInterventionsFlag,
    } = this.record.metadata;

    if (victimFlag) {
      customReqs.push({
        text: "There are one or more registered victims in this case. Please complete victim notification.",
      });
    }
    if (violationsPast6MonthsFlag) {
      customReqs.push({
        text: "Has violation incidents dated within the past 6 months. Please review incident history.",
      });
    }
    if (!dnaSubmittedFlag) {
      const dnaNotSubmittedTooltip =
        "This tool determines successful DNA submission based on whether a CODIS date has been entered in ICON. If you've otherwise confirmed that DNA submission was successful, please proceed with the Early Discharge approval.";
      if (dnaRequirementStatus === "Definitely Required") {
        customReqs.push({
          text: "DNA is required to be collected but has not yet been successfully uploaded to CODIS",
          tooltip: dnaNotSubmittedTooltip,
        });
      } else if (dnaRequirementStatus === "Maybe Required") {
        customReqs.push({
          text: "DNA might be required to be collected but has not yet been successfully uploaded to CODIS. Please review DNA requirements based on charges.",
          tooltip: dnaNotSubmittedTooltip,
        });
      }
    }
    if (openInterventionsFlag) {
      customReqs.push({
        text: "Has open interventions in ICON. Please ensure client has completed court-ordered interventions.",
      });
    }
    return super.requirementsAlmostMet.concat(customReqs);
  }

  async handleAdditionalUndoActions(): Promise<void> {
    await this.deleteActionHistory();
  }

  get showRevertLinkFallback(): boolean {
    return this.clientStatus !== "ELIGIBLE_NOW";
  }

  get indefiniteSnoozeEnabled(): boolean {
    return !!this.rootStore.userStore.activeFeatureVariants.indefiniteSnooze;
  }

  get sldRelevantDenial(): boolean {
    const { reasons } = this.updates?.denial ?? {};
    // Reasons should never be empty, but we check just in case.
    if (!reasons || reasons.length === 0) return false;
    return reasons.every((item) => RELEVANT_ED_DENIAL_REASONS.includes(item));
  }

  /**
   * This opportunity shows a Banner Opportunity Preview if it has a "Pending" SLD companion opp
   */
  get sldCompanionOpportunity():
    | UsIaSupervisionLevelDowngradeOpportunity
    | undefined {
    const companionOpportunityType = "usIaCompleteSupervisionLevelDowngrade";
    const companionOpportunities = this.person.flattenedOpportunities.filter(
      (opp) => opp.type === companionOpportunityType,
    ) as UsIaSupervisionLevelDowngradeOpportunity[];

    if (companionOpportunities.length > 1) {
      throw new Error(
        "Expected either zero or one companion UsIASupervisionLevelDowngrade, received multiple.",
      );
    }

    return companionOpportunities.length === 0
      ? undefined
      : companionOpportunities[0];
  }

  get hasPendingSldCompanionOpportunity(): boolean {
    return (
      !!this.sldCompanionOpportunity?.almostEligible && this.sldRelevantDenial
    );
  }

  get actedOnTextAddition(): ActedOnTextAddition {
    return this.hasPendingSldCompanionOpportunity
      ? {
          DENIED:
            ". This client is now eligible for a Supervision Level Downgrade.",
        }
      : {};
  }

  trackSldNavigateToCompanionOpportunityLinkClicked(): void {
    this.rootStore.analyticsStore.trackNavigateToCompanionOpportunityLinkClicked(
      {
        justiceInvolvedPersonId: this.person.pseudonymizedId,
        opportunityType: this.type,
        companionOpportunityType: "usIaCompleteSupervisionLevelDowngrade",
      },
    );
  }

  get bannerInfo(): OpportunityBannerInfo | undefined {
    if (this.hasPendingSldCompanionOpportunity) {
      return {
        previewBannerHeading: `${this.person.displayName} may be eligible for a Supervision Level Downgrade`,
        previewBannerText:
          "This client will be pending for approximately 24 hours before they become eligible for a Supervision Level Downgrade.",
        link: workflowsUrl("opportunityClients", {
          urlSection: "supervisionLevelDowngrade",
        }),
        linkText: "See Pending Eligibility",
        onLinkClick: () =>
          this.trackSldNavigateToCompanionOpportunityLinkClicked(),
      };
    }
    return undefined;
  }

  get denialViewPrompt() {
    if (this.indefiniteSnoozeEnabled) {
      return "Temporary Snooze";
    }
    return super.denialViewPrompt;
  }

  /**
   * Returns the charge's status, ELIGIBLE when it has none, or UNKNOWN when
   * Firestore holds a value this app doesn't recognize. An UNKNOWN charge is
   * treated as already sent, so it can't go to ICON twice, and is reported to
   * Sentry once per charge and value.
   */
  chargeStatus(chargeExternalId: string): UsIaEarlyDischargeStatus {
    const status =
      this.updates?.charges?.[chargeExternalId]?.iconSubmissionStatus;
    if (status === undefined) return "ELIGIBLE";
    if (isKnownChargeStatus(status)) return status;

    const reportKey = `${chargeExternalId}:${status}`;
    if (!reportedUnknownChargeStatuses.has(reportKey)) {
      reportedUnknownChargeStatuses.add(reportKey);
      captureMessage("Unrecognized US_IA early discharge charge status", {
        extra: { status, opportunityId: this.sentryTrackingId },
      });
    }
    return "UNKNOWN";
  }

  /**
   * Returns the charge's status with the date it got there, ICON's error for
   * a failure, and the sender's name and note for a sent-back charge.
   * ELIGIBLE and UNKNOWN carry no date.
   */
  chargeStatusDetails(
    chargeExternalId: string,
  ): UsIaEarlyDischargeStatusDetails {
    const status = this.chargeStatus(chargeExternalId);
    if (status === "ELIGIBLE" || status === "UNKNOWN") return { status };

    const entry = this.updates?.charges?.[chargeExternalId];
    const date = statusTimestamp(status, entry)?.toDate();
    return {
      status,
      ...(date && { date }),
      ...(status === "FAILURE" &&
        entry?.errorMessage && { errorMessage: entry.errorMessage }),
      ...(status === "REVISIONS_REQUESTED" && {
        revisionsRequestedBy:
          entry?.revisionsRequested?.supervisorDetails?.name,
        revisionsRequestedNote: entry?.revisionsRequested?.note,
      }),
    };
  }

  /**
   * Returns the jurisdiction's status from its charges, with the details
   * (date, ICON error, sender and note) of the latest charge that has that
   * status.
   */
  jurisdictionStatus(jurisdiction: string): UsIaEarlyDischargeStatusDetails {
    return this.statusOfCharges(
      this.chargesByJurisdiction.get(jurisdiction) ?? [],
    );
  }

  /**
   * Returns the combined status of the given charges, with the details of
   * the latest charge that has that status.
   */
  statusOfCharges(
    chargeList: UsIaEarlyDischargeCharge[],
  ): UsIaEarlyDischargeStatusDetails {
    const charges = chargeList.map(({ chargeExternalId }) =>
      this.chargeStatusDetails(chargeExternalId),
    );
    const status =
      JURISDICTION_STATUS_PRECEDENCE.find((s) =>
        charges.some((charge) => charge.status === s),
      ) ?? "ELIGIBLE";

    const [latest] = charges
      .filter((charge) => charge.status === status)
      .sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0));
    return latest ?? { status };
  }

  /**
   * Returns the jurisdiction's charges that went to ICON (sent, accepted or
   * failed), in record order, with each one's status details.
   */
  private chargesSentToIcon(jurisdiction: string): IconCharge[] {
    return (this.chargesByJurisdiction.get(jurisdiction) ?? [])
      .map(({ chargeExternalId }) => ({
        chargeExternalId,
        details: this.chargeStatusDetails(chargeExternalId),
      }))
      .filter(({ details }) => ICON_STATUSES.has(details.status));
  }

  /**
   * Returns the jurisdiction's charge that ICON answered last, by when the
   * backend wrote it, with ties going to the earlier charge in the record.
   * Undefined if nothing in the jurisdiction went to ICON.
   */
  latestIconCharge(jurisdiction: string): IconCharge | undefined {
    return this.chargesSentToIcon(jurisdiction).sort(
      (a, b) =>
        (b.details.date?.getTime() ?? 0) - (a.details.date?.getTime() ?? 0),
    )[0];
  }

  /**
   * Returns whether the charge can go to the supervisor: it's eligible or was
   * sent back. A charge already with the supervisor or ICON keeps its status,
   * since sending it again could put it in front of ICON twice.
   */
  isChargeSendable(chargeExternalId: string): boolean {
    const status = this.chargeStatus(chargeExternalId);
    return status === "ELIGIBLE" || status === "REVISIONS_REQUESTED";
  }

  /**
   * Returns whether any Firestore charge entry is with the supervisor, which
   * decides the client's tab. Search builds tabs without the record's charges,
   * so this can't check them. The page reads hasRecordChargesInReview instead.
   */
  get hasChargesInSupervisorReview(): boolean {
    return Object.values(this.updates?.charges ?? {}).some(
      ({ iconSubmissionStatus }) =>
        iconSubmissionStatus === "SUPERVISOR_REVIEW",
    );
  }

  /**
   * Returns whether any of the record's charges is with the supervisor, which
   * locks the form page. A Firestore entry can outlive its record charge (a
   * charge leaves the record when its sentence or supervision status ends), and
   * counting that entry would lock the page with nothing to approve.
   */
  get hasRecordChargesInReview(): boolean {
    return this.record.formInformation.charges.some(
      ({ chargeExternalId }) =>
        this.chargeStatus(chargeExternalId) === "SUPERVISOR_REVIEW",
    );
  }

  /**
   * Returns the record's charges that are with the supervisor, grouped by
   * jurisdiction in record order. Jurisdictions with none in review are left
   * out.
   */
  get chargesInReviewByJurisdiction(): Map<string, UsIaEarlyDischargeCharge[]> {
    const inReview = new Map<string, UsIaEarlyDischargeCharge[]>();
    this.chargesByJurisdiction.forEach((charges, jurisdiction) => {
      const chargesInReview = charges.filter(
        ({ chargeExternalId }) =>
          this.chargeStatus(chargeExternalId) === "SUPERVISOR_REVIEW",
      );
      if (chargesInReview.length > 0) {
        inReview.set(jurisdiction, chargesInReview);
      }
    });
    return inReview;
  }

  /**
   * Returns whether the current user can approve reports and send them to
   * ICON. An impersonator in production can't, since the request would reach
   * ICON under the impersonated supervisor's ID.
   */
  get userCanApprove(): boolean {
    const { userStore, isImpersonating } = this.rootStore;
    const { externalId } = userStore;
    return (
      !!userStore.activeFeatureVariants.usIaEarlyDischargeApproval &&
      !!externalId &&
      externalId !== "RECIDIVIZ" &&
      !(isImpersonating && import.meta.env.VITE_DEPLOY_ENV === "production")
    );
  }

  /**
   * Returns whether the current user can approve and charges are waiting in
   * review.
   */
  get canApproveReport(): boolean {
    return this.userCanApprove && this.chargesInReviewByJurisdiction.size > 0;
  }

  async submitForSupervisorReview(
    chargeExternalIds: string[],
    officerDetails: UsIaEarlyDischargeOfficerDetails,
  ): Promise<void> {
    const sendable = chargeExternalIds.filter((id) =>
      this.isChargeSendable(id),
    );
    await this.rootStore.firestoreStore.updateUsIaEarlyDischargeChargesSentToSupervisor(
      this.currentUserEmail,
      this,
      sendable,
      officerDetails,
    );
  }

  /**
   * Sends each jurisdiction in review to ICON as its own request and returns
   * the jurisdictions that didn't send. One failure doesn't stop the rest.
   */
  async approveAndSubmitToIcon(): Promise<string[]> {
    if (!this.userCanApprove) {
      throw new Error("User can't approve reports.");
    }
    const jurisdictions = [...this.chargesInReviewByJurisdiction];
    const results = await Promise.allSettled(
      jurisdictions.map(([jurisdiction, charges]) =>
        this.submitJurisdictionToIcon(jurisdiction, charges),
      ),
    );

    const failedJurisdictions: string[] = [];
    results.forEach((result, i) => {
      if (result.status === "fulfilled") return;
      // A 409 means the backend already sent these charges, from another tab
      // or an earlier retry.
      if (isAxiosError(result.reason) && result.reason.response?.status === 409)
        return;
      const [jurisdiction] = jurisdictions[i];
      captureException(result.reason, {
        extra: { jurisdiction, opportunityId: this.sentryTrackingId },
      });
      failedJurisdictions.push(jurisdiction);
    });
    return failedJurisdictions;
  }

  /**
   * Sends every charge in review back to the officer with the supervisor's
   * note, recording the current user as the sender.
   */
  async requestRevisions(note: string): Promise<void> {
    if (!this.userCanApprove) {
      throw new Error("User can't request revisions.");
    }
    const trimmedNote = note.trim();
    if (!trimmedNote) {
      throw new Error("A note is required.");
    }
    const { form } = this;
    if (!form) {
      throw new Error("Can't request revisions without a form.");
    }
    const chargeExternalIds = [...this.chargesInReviewByJurisdiction.values()]
      .flat()
      .map(({ chargeExternalId }) => chargeExternalId);
    if (chargeExternalIds.length === 0) return;
    await this.rootStore.firestoreStore.updateUsIaEarlyDischargeChargesRevisionsRequested(
      this.currentUserEmail,
      this,
      chargeExternalIds,
      form.currentApproverDetails,
      trimmedNote,
    );
  }

  private async submitJurisdictionToIcon(
    jurisdiction: string,
    charges: UsIaEarlyDischargeCharge[],
  ): Promise<void> {
    const { form } = this;
    const narrative = form?.formData[narrativeKey(jurisdiction)];
    const officerExternalId =
      form?.sentSubmission(charges)?.officerDetails.externalId;
    const supervisorExternalId = this.rootStore.userStore.externalId;
    if (
      !form ||
      !narrative?.trim() ||
      !officerExternalId ||
      !supervisorExternalId
    ) {
      throw new Error("Required fields missing from request.");
    }
    const chargeIds = charges.map((charge) => charge.chargeExternalId);

    await this.rootStore.apiStore.postExternalRequest(
      this.person.stateCode,
      "submit_early_discharge_form",
      {
        personExternalId: this.person.externalId,
        officerExternalId,
        supervisorExternalId,
        chargeIds,
        narrative,
      },
    );

    // Recorded only once the backend accepts the report, so a losing duplicate
    // Approve (a 409) can't replace the real signer. ICON is the system of
    // record, so a failed write leaves the report sent.
    try {
      await this.rootStore.firestoreStore.updateUsIaEarlyDischargeChargesApproved(
        this.currentUserEmail,
        this,
        chargeIds,
        form.currentApproverDetails,
      );
    } catch (error) {
      captureException(error, {
        extra: { jurisdiction, opportunityId: this.sentryTrackingId },
      });
    }
  }

  /**
   * Groups the client's charges by jurisdiction, keeping jurisdictions and charges
   * in record order. For charges in POLK, MONROE, POLK, it returns:
   *
   *   POLK   -> [first charge, third charge]
   *   MONROE -> [second charge]
   */
  get chargesByJurisdiction(): Map<string, UsIaEarlyDischargeCharge[]> {
    const byJurisdiction = new Map<string, UsIaEarlyDischargeCharge[]>();
    this.record.formInformation.charges.forEach((charge) => {
      const charges = byJurisdiction.get(charge.jurisdiction);
      if (charges) {
        charges.push(charge);
      } else {
        byJurisdiction.set(charge.jurisdiction, [charge]);
      }
    });
    return byJurisdiction;
  }
}
