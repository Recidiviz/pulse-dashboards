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

import { Timestamp } from "firebase/firestore";

import { OpportunityUpdate, UpdateLog } from "../../../../FirestoreStore";

export type UsIaEarlyDischargeClientStatus =
  | "ELIGIBLE_NOW"
  | "ACTION_PLAN_REVIEW"
  | "ACTION_PLAN_REVIEW_REVISION"
  | "DISCHARGE_FORM_REVIEW"
  | "DISCHARGE_FORM_REVISION"
  | "SNOOZE_REVIEW"
  | "READY_FOR_DISCHARGE"
  | "DENIED"
  | "SUBMITTED";

export type UsIaSupervisionLevelDowngradeClientStatus =
  | "ELIGIBLE_NOW"
  | "PENDING_ELIGIBILITY"
  | "DENIED"
  | "SUBMITTED";

/**
 * Where an Iowa early discharge charge is in the review and ICON flow. The
 * frontend writes SUPERVISOR_REVIEW and REVISIONS_REQUESTED; the backend
 * writes the ICON statuses.
 */
export const US_IA_EARLY_DISCHARGE_CHARGE_STATUSES = [
  "SUPERVISOR_REVIEW",
  "REVISIONS_REQUESTED",
  "IN_PROGRESS",
  "SUCCESS",
  "FAILURE",
] as const;

export type UsIaEarlyDischargeChargeStatus =
  (typeof US_IA_EARLY_DISCHARGE_CHARGE_STATUSES)[number];

/**
 * A charge's status as the page reads it: ELIGIBLE when it has no entry yet,
 * UNKNOWN when its stored status isn't one this app recognizes.
 */
export type UsIaEarlyDischargeStatus =
  | UsIaEarlyDischargeChargeStatus
  | "ELIGIBLE"
  | "UNKNOWN";

/**
 * A charge's or jurisdiction's status, with the date it got there, any ICON
 * error, and for a sent-back charge, who sent it back and their note.
 */
export type UsIaEarlyDischargeStatusDetails = {
  status: UsIaEarlyDischargeStatus;
  date?: Date;
  errorMessage?: string;
  /** The name of the supervisor who sent the charge back. */
  revisionsRequestedBy?: string;
  revisionsRequestedNote?: string;
};

/**
 * The officer who sent a report to their supervisor, as the report's
 * signature shows them. A field is left out when the officer's login or
 * staff record doesn't have it.
 */
export type UsIaEarlyDischargeOfficerDetails = {
  /** The ID that approval sends to ICON as the officer. */
  externalId?: string;
  name?: string;
  title?: string;
};

/** When a report went to the supervisor, and who sent it. */
export type UsIaEarlyDischargeSubmission = {
  date: Date;
  officerDetails: UsIaEarlyDischargeOfficerDetails;
};

/** When a report was approved, and who approved it. */
export type UsIaEarlyDischargeApproval = {
  date: Date;
  supervisorDetails: UsIaEarlyDischargeOfficerDetails;
};

/** One charge's entry in the charges map. */
export type UsIaEarlyDischargeChargeEntry = {
  iconSubmissionStatus: UsIaEarlyDischargeChargeStatus;
  /**
   * Who sent the charge to their supervisor, and when. Set each time the
   * PO sends it, including a resubmit after revisions; later statuses
   * leave it alone. by is the sender's email.
   */
  submittedForApproval?: UpdateLog & {
    officerDetails: UsIaEarlyDischargeOfficerDetails;
  };
  /**
   * Which supervisor sent the charge back for revisions, when, and their
   * note to the officer. by is the sender's email. Set only while the
   * charge is sent back; resubmitting clears it.
   */
  revisionsRequested?: UpdateLog & {
    supervisorDetails: UsIaEarlyDischargeOfficerDetails;
    note: string;
  };
  /**
   * Who approved the charge and sent it to ICON, and when. Set on each
   * approval; by is the approver's email.
   */
  approved?: UpdateLog & {
    supervisorDetails: UsIaEarlyDischargeOfficerDetails;
  };
  /** ICON's error for a FAILURE, as the backend recorded it. */
  errorMessage?: string;
  /** When the backend last wrote this charge's ICON status. */
  __loadedAt?: Timestamp;
};

export type UsIaEarlyDischargeOpportunityUpdate = OpportunityUpdate & {
  /** Keyed by chargeExternalId. A charge with no entry hasn't been submitted. */
  charges?: Record<string, UsIaEarlyDischargeChargeEntry>;
};
