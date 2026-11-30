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

import { describe, expect, it } from "vitest";

import {
  type ApprovalsOutcome,
  deriveApprovalsOutcome,
  HomePlanInvestigationResult as Hpi,
  ReleaseDecision as Release,
} from "~@idaho-th/shared";

const RELEASE_VALUES = [null, ...Object.values(Release)];
const HPI_VALUES = [null, ...Object.values(Hpi)];

const CLOSE_RELEASE_DENIED: ApprovalsOutcome = {
  type: "CLOSE",
  closedOutcome: "RELEASE_DENIED",
};
const CLOSE_PLAN_REJECTED: ApprovalsOutcome = {
  type: "CLOSE",
  closedOutcome: "HOUSING_PLAN_REJECTED",
};
const ADVANCE: ApprovalsOutcome = { type: "ADVANCE" };
const WAIT: ApprovalsOutcome = { type: "WAIT" };

// Every combination that does not wait; anything not listed waits.
const NON_WAITING: Array<{
  releaseDecision: Release | null;
  homePlanInvestigation: Hpi | null;
  hasHomePlan: boolean;
  expected: ApprovalsOutcome;
}> = [
  ...[true, false].flatMap((hasHomePlan) => [
    ...HPI_VALUES.map((homePlanInvestigation) => ({
      releaseDecision: Release.DENIED,
      homePlanInvestigation,
      hasHomePlan,
      expected: CLOSE_RELEASE_DENIED,
    })),
    ...[null, Release.GRANTED, Release.NOT_APPLICABLE].map(
      (releaseDecision) => ({
        releaseDecision,
        homePlanInvestigation: Hpi.REJECTED,
        hasHomePlan,
        expected: CLOSE_PLAN_REJECTED,
      }),
    ),
  ]),
  ...[Release.GRANTED, Release.NOT_APPLICABLE].flatMap((releaseDecision) =>
    [Hpi.APPROVED, Hpi.NOT_APPLICABLE].map((homePlanInvestigation) => ({
      releaseDecision,
      homePlanInvestigation,
      hasHomePlan: true,
      expected: ADVANCE,
    })),
  ),
];

const ALL_COMBINATIONS = RELEASE_VALUES.flatMap((releaseDecision) =>
  HPI_VALUES.flatMap((homePlanInvestigation) =>
    [true, false].map((hasHomePlan) => ({
      releaseDecision,
      homePlanInvestigation,
      hasHomePlan,
      expected:
        NON_WAITING.find(
          (row) =>
            row.releaseDecision === releaseDecision &&
            row.homePlanInvestigation === homePlanInvestigation &&
            row.hasHomePlan === hasHomePlan,
        )?.expected ?? WAIT,
    })),
  ),
);

describe("deriveApprovalsOutcome", () => {
  it.each(ALL_COMBINATIONS)(
    "release $releaseDecision, HPI $homePlanInvestigation, home plan $hasHomePlan",
    ({ expected, ...input }) => {
      expect(deriveApprovalsOutcome(input)).toEqual(expected);
    },
  );
});
