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

import {
  markLatestActionStale,
  opportunityTypeForDocId,
  parseUpdateDocId,
  referralDocId,
  releasedUpdate,
  tabPlacement,
  unmarkLatestActionStale,
  updateFingerprint,
} from "./txArsErsSubmissionRelease";

/** Stands in for a Firestore Timestamp. */
function timestamp(iso: string) {
  const date = new Date(iso);
  return {
    seconds: Math.floor(date.getTime() / 1000),
    nanoseconds: 0,
    toDate: () => date,
  };
}

const eligible = { isEligible: true, isAlmostEligible: false };
const oct2025 = timestamp("2025-10-03T15:00:00Z");
const pending = { type: "APPROVAL", date: oct2025, isStale: false };

describe("tabPlacement", () => {
  test("dates a pending action by the action", () => {
    const placement = tabPlacement({ actionHistory: [pending] }, eligible);
    expect(placement).toEqual({
      inSubmittedTab: true,
      submittedDate: new Date("2025-10-03T15:00:00Z"),
    });
  });

  test("falls back to submitted.date when the action has no date", () => {
    const placement = tabPlacement(
      {
        actionHistory: [{ ...pending, date: undefined }],
        submitted: { date: oct2025 },
      },
      eligible,
    );
    expect(placement).toEqual({
      inSubmittedTab: true,
      submittedDate: new Date("2025-10-03T15:00:00Z"),
    });
  });

  test.each([
    ["stale", { actionHistory: [{ ...pending, isStale: true }] }, eligible],
    [
      "supervisor responded",
      {
        actionHistory: [
          { ...pending, supervisorResponse: { type: "APPROVAL" } },
        ],
      },
      eligible,
    ],
    [
      "denied",
      { actionHistory: [pending], denial: { reasons: ["X"] } },
      eligible,
    ],
    [
      "granted",
      { actionHistory: [pending] },
      { ...eligible, metadata: { grantedAt: "2026-01-02" } },
    ],
    ["no referral", { actionHistory: [pending] }, undefined],
    [
      "not eligible",
      { actionHistory: [pending] },
      { isEligible: false, isAlmostEligible: false },
    ],
    ["submitted with no action", { submitted: { date: oct2025 } }, eligible],
  ])("leaves out a client who is %s", (_, update, referral) => {
    expect(tabPlacement(update, referral).inSubmittedTab).toBe(false);
  });

  test("includes almost eligible clients and empty denials", () => {
    expect(
      tabPlacement(
        { actionHistory: [pending] },
        { isEligible: false, isAlmostEligible: true },
      ).inSubmittedTab,
    ).toBe(true);
    expect(
      tabPlacement(
        { actionHistory: [pending], denial: { reasons: [] } },
        eligible,
      ).inSubmittedTab,
    ).toBe(true);
  });
});

describe("document ids", () => {
  test("parses only ids keyed by type and opportunityId", () => {
    expect(parseUpdateDocId("usTxAnnualReportStatusV2_2025-03-01")).toEqual({
      type: "usTxAnnualReportStatusV2",
      opportunityId: "2025-03-01",
    });
    expect(
      parseUpdateDocId("usTxEarlyReleaseFromSupervisionV2_2025-03-01"),
    ).toEqual({
      type: "usTxEarlyReleaseFromSupervisionV2",
      opportunityId: "2025-03-01",
    });
    expect(parseUpdateDocId("usTxAnnualReportStatusV2")).toBeUndefined();
    expect(parseUpdateDocId("usTxAnnualReportStatusV2_")).toBeUndefined();
    expect(
      parseUpdateDocId("usTxAnnualReportStatus_2025-03-01"),
    ).toBeUndefined();
  });

  test("builds the referral id and recognizes both update id shapes", () => {
    expect(referralDocId("us_tx_00000001", "2025-03-01")).toBe(
      "us_tx_00000001_2025-03-01",
    );
    expect(opportunityTypeForDocId("usTxAnnualReportStatusV2")).toBe(
      "usTxAnnualReportStatusV2",
    );
    expect(opportunityTypeForDocId("usTxAnnualReportStatus")).toBeUndefined();
  });
});

describe("release and restore", () => {
  const history = [
    { ...pending, supervisorResponse: { type: "DENIAL" } },
    pending,
  ];

  test("marks only the latest action stale, and restores it", () => {
    const staled = markLatestActionStale(history);
    expect(staled[0]).toEqual(history[0]);
    expect(staled[1].isStale).toBe(true);
    expect(unmarkLatestActionStale(staled)).toEqual(history);
    expect(markLatestActionStale([])).toEqual([]);
  });

  test("removes the reviewer and submission", () => {
    const released = releasedUpdate({
      actionHistory: history,
      currentReviewerId: "000001",
      submitted: { date: oct2025 },
      stateCode: "US_TX",
    });
    expect(released).toEqual({
      actionHistory: markLatestActionStale(history),
      stateCode: "US_TX",
    });
  });

  test("fingerprint ignores views and key order, and catches a snooze", () => {
    const released = releasedUpdate({
      stateCode: "US_TX",
      actionHistory: history,
    });
    const fingerprint = updateFingerprint(released);

    expect(
      updateFingerprint({
        actionHistory: released["actionHistory"],
        stateCode: "US_TX",
        lastViewed: { date: timestamp("2027-01-05T00:00:00Z") },
        opportunityType: "usTxAnnualReportStatusV2",
      }),
    ).toBe(fingerprint);
    expect(
      updateFingerprint({
        ...released,
        denial: { reasons: ["SNOOZED"] },
        manualSnooze: { snoozeForDays: 30 },
      }),
    ).not.toBe(fingerprint);
  });
});
