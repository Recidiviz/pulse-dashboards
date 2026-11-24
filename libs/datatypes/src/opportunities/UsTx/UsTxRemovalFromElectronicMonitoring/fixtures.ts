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

import { makeRecordFixture, relativeFixtureDate } from "../../../utils/zod";
import { FixtureMapping } from "../../utils/types";
import {
  UsTxRemovalFromElectronicMonitoringRecord,
  usTxRemovalFromElectronicMonitoringSchema,
} from "./schema";

export const usTxRemovalFromElectronicMonitoringFixtures = {
  eligible: makeRecordFixture(usTxRemovalFromElectronicMonitoringSchema, {
    stateCode: "US_TX",
    externalId: "EM_001",
    isEligible: true,
    isAlmostEligible: false,
    eligibleCriteria: {},
    ineligibleCriteria: {},
    metadata: { recentBoardDecision: null, recentBoardDecisionDate: null },
  }),
  boardApproved: makeRecordFixture(usTxRemovalFromElectronicMonitoringSchema, {
    stateCode: "US_TX",
    externalId: "EM_002",
    isEligible: false,
    isAlmostEligible: false,
    eligibleCriteria: {},
    ineligibleCriteria: {},
    metadata: {
      recentBoardDecision: "APPROVED",
      recentBoardDecisionDate: relativeFixtureDate({ days: -5 }),
    },
  }),
  boardRejected: makeRecordFixture(usTxRemovalFromElectronicMonitoringSchema, {
    stateCode: "US_TX",
    externalId: "EM_003",
    isEligible: false,
    isAlmostEligible: false,
    eligibleCriteria: {},
    ineligibleCriteria: {},
    metadata: {
      recentBoardDecision: "REJECTED",
      recentBoardDecisionDate: relativeFixtureDate({ days: -12 }),
    },
  }),
  boardReturned: makeRecordFixture(usTxRemovalFromElectronicMonitoringSchema, {
    stateCode: "US_TX",
    externalId: "EM_004",
    isEligible: true,
    isAlmostEligible: false,
    eligibleCriteria: {},
    ineligibleCriteria: {},
    metadata: {
      recentBoardDecision: "RETURNED",
      recentBoardDecisionDate: relativeFixtureDate({ days: -3 }),
    },
  }),
} satisfies FixtureMapping<UsTxRemovalFromElectronicMonitoringRecord>;
