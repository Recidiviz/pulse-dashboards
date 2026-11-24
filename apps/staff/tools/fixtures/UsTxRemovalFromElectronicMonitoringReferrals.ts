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
  relativeFixtureDate,
  UsTxRemovalFromElectronicMonitoringRecord,
} from "~datatypes";

import { fixtureWithIdKey } from "./utils";

const emEligibleCriteria = {
  usTxElectronicMonitoringForAtLeast60Days: null,
  usTxAtLeast30DaysSinceLastRejectionForEmRemoval: null,
  atLeast3MonthsSinceMostRecentPositiveDrugTest: null,
  noSupervisionViolationWithin30Days: null,
  usTxNotInterstateCompactIn: null,
};

export const usTxRemovalFromElectronicMonitoringReferralsFixture =
  fixtureWithIdKey<UsTxRemovalFromElectronicMonitoringRecord["input"]>(
    "externalId",
    [
      // Ready for Review: no Board decision
      {
        externalId: "001",
        stateCode: "US_TX",
        eligibleCriteria: emEligibleCriteria,
        ineligibleCriteria: {},
        isEligible: true,
        isAlmostEligible: false,
        metadata: { recentBoardDecision: null, recentBoardDecisionDate: null },
      },
      // Recent Board Decisions: approved and already off EM
      {
        externalId: "003",
        stateCode: "US_TX",
        eligibleCriteria: {},
        ineligibleCriteria: {},
        isEligible: false,
        isAlmostEligible: false,
        metadata: {
          recentBoardDecision: "APPROVED",
          recentBoardDecisionDate: relativeFixtureDate({ days: -6 }),
        },
      },
      // Recent Board Decisions: rejected
      {
        externalId: "005",
        stateCode: "US_TX",
        eligibleCriteria: {},
        ineligibleCriteria: {},
        isEligible: false,
        isAlmostEligible: false,
        metadata: {
          recentBoardDecision: "REJECTED",
          recentBoardDecisionDate: relativeFixtureDate({ days: -14 }),
        },
      },
      // Recent Board Decisions: returned to the officer for revisions
      {
        externalId: "006",
        stateCode: "US_TX",
        eligibleCriteria: emEligibleCriteria,
        ineligibleCriteria: {},
        isEligible: true,
        isAlmostEligible: false,
        metadata: {
          recentBoardDecision: "RETURNED",
          recentBoardDecisionDate: relativeFixtureDate({ days: -2 }),
        },
      },
    ],
  );
