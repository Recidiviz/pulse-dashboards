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
 * Decides which US_TX ARS/ERS V2 clients sit in the Submitted for Review tab,
 * and builds the write that moves them out. Kept free of Firestore I/O so it
 * can be tested on its own.
 */

import { createHash } from "node:crypto";

export const TX_ARS_ERS_V2_OPPORTUNITIES = [
  {
    type: "usTxAnnualReportStatusV2",
    referralCollection: "US_TX-annualReportStatusV2Referrals",
  },
  {
    type: "usTxEarlyReleaseFromSupervisionV2",
    referralCollection: "US_TX-earlyReleaseFromSupervisionV2Referrals",
  },
] as const;

export type TxArsErsV2OpportunityType =
  (typeof TX_ARS_ERS_V2_OPPORTUNITIES)[number]["type"];

export type OfficerAction = {
  date?: unknown;
  isStale?: boolean;
  supervisorResponse?: unknown;
  [field: string]: unknown;
};

export type OpportunityUpdate = {
  actionHistory?: OfficerAction[];
  denial?: { reasons?: string[] };
  submitted?: { date?: unknown; [field: string]: unknown };
  currentReviewerId?: string;
};

export type ReferralRecord = {
  isEligible?: boolean;
  isAlmostEligible?: boolean;
  opportunityId?: string;
  metadata?: { grantedAt?: unknown };
};

export type TabPlacement =
  | { inSubmittedTab: false }
  | { inSubmittedTab: true; submittedDate: Date | undefined };

/**
 * Returns the opportunity type of an ARS/ERS V2 update document id, or
 * undefined for any other document.
 */
export function opportunityTypeForDocId(
  docId: string,
): TxArsErsV2OpportunityType | undefined {
  return TX_ARS_ERS_V2_OPPORTUNITIES.find(
    ({ type }) => docId === type || docId.startsWith(`${type}_`),
  )?.type;
}

/**
 * Returns the opportunity type and opportunityId of an update document the app
 * reads. With usTxArsErsV2OpportunityId on for US_TX, the app reads only
 * documents keyed by type and opportunityId, so one keyed by type alone gives
 * undefined.
 */
export function parseUpdateDocId(
  docId: string,
): { type: TxArsErsV2OpportunityType; opportunityId: string } | undefined {
  for (const { type } of TX_ARS_ERS_V2_OPPORTUNITIES) {
    const prefix = `${type}_`;
    if (docId.startsWith(prefix) && docId.length > prefix.length) {
      return { type, opportunityId: docId.slice(prefix.length) };
    }
  }
  return undefined;
}

/** Returns the id of the referral document for a person's eligibility span. */
export function referralDocId(recordId: string, opportunityId: string): string {
  return `${recordId}_${opportunityId}`;
}

/** Converts a Firestore Timestamp, or its serialized form, to a Date. */
export function toDate(value: unknown): Date | undefined {
  if (value instanceof Date) return value;
  if (typeof value !== "object" || value === null) return undefined;
  const record = value as Record<string, unknown>;
  if (typeof record["toDate"] === "function") {
    return (record as { toDate: () => Date }).toDate();
  }
  const seconds = record["seconds"] ?? record["_seconds"];
  return typeof seconds === "number" ? new Date(seconds * 1000) : undefined;
}

/**
 * Returns whether the client shows in the Submitted for Review tab, and since
 * when. Follows the branch order of UsTxArsErsV2OpportunityBase.tabTitle.
 */
export function tabPlacement(
  update: OpportunityUpdate,
  referral: ReferralRecord | undefined,
): TabPlacement {
  const notInTab = { inSubmittedTab: false } as const;
  if (!referral || !(referral.isEligible || referral.isAlmostEligible))
    return notInTab;
  if (referral.metadata?.grantedAt) return notInTab;
  if (update.denial?.reasons?.length) return notInTab;

  const latest = update.actionHistory?.at(-1);
  if (!latest || latest.isStale || latest.supervisorResponse) return notInTab;

  return {
    inSubmittedTab: true,
    submittedDate: toDate(latest.date) ?? toDate(update.submitted?.date),
  };
}

/**
 * Returns actionHistory with its latest action marked stale, which takes the
 * client out of supervisor review the same way OpportunityBase.markActionHistoryStale does.
 */
export function markLatestActionStale(
  actionHistory: OfficerAction[],
): OfficerAction[] {
  const latest = actionHistory.at(-1);
  if (!latest) return actionHistory;
  return [...actionHistory.slice(0, -1), { ...latest, isStale: true }];
}

/**
 * Returns actionHistory with its latest action marked not stale, undoing
 * markLatestActionStale.
 */
export function unmarkLatestActionStale(
  actionHistory: OfficerAction[],
): OfficerAction[] {
  const latest = actionHistory.at(-1);
  if (!latest) return actionHistory;
  return [...actionHistory.slice(0, -1), { ...latest, isStale: false }];
}

/**
 * Returns the update document as the release leaves it: the latest action
 * marked stale, with no reviewer and no submission.
 */
export function releasedUpdate(
  update: Record<string, unknown>,
): Record<string, unknown> {
  const { currentReviewerId, submitted, ...rest } = update;
  return {
    ...rest,
    actionHistory: markLatestActionStale(
      (update["actionHistory"] ?? []) as OfficerAction[],
    ),
  };
}

function stableValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableValue);
  if (typeof value !== "object" || value === null) return value;
  const record = value as Record<string, unknown>;
  if (typeof record["toDate"] === "function") {
    return { seconds: record["seconds"], nanoseconds: record["nanoseconds"] };
  }
  return Object.fromEntries(
    Object.keys(record)
      .sort()
      .map((key) => [key, stableValue(record[key])]),
  );
}

/**
 * Returns a hash of an update document's contents, so a restore can tell
 * whether anyone acted on the document after the release. It ignores lastViewed
 * and opportunityType, since every app write, a view included, sets opportunityType.
 */
export function updateFingerprint(update: Record<string, unknown>): string {
  const { lastViewed, opportunityType, ...rest } = update;
  return createHash("sha256")
    .update(JSON.stringify(stableValue(rest)))
    .digest("hex");
}

/** Returns the date as "YYYY-MM" in UTC. */
export function monthKey(date: Date): string {
  return date.toISOString().slice(0, 7);
}
