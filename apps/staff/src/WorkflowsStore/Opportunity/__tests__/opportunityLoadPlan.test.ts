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

import { IneligibleRecordsInOpportunityManager } from "../OpportunityConfigurations/interfaces/OpportunityConfiguration";
import {
  OpportunityLoadPlan,
  planOpportunityLoad,
} from "../opportunityLoadPlan";

const skip: OpportunityLoadPlan = { kind: "skip" };
const awaiting: OpportunityLoadPlan = { kind: "awaitingSubmittedLookup" };
const loadEligible: OpportunityLoadPlan = {
  kind: "load",
  includeIneligible: false,
};
const loadAll: OpportunityLoadPlan = { kind: "load", includeIneligible: true };

describe("planOpportunityLoad", () => {
  test.each<
    [
      string,
      "eligible" | "ineligible" | "neither",
      IneligibleRecordsInOpportunityManager,
      boolean | undefined,
      OpportunityLoadPlan,
    ]
  >([
    [
      "eligible, ineligible records off",
      "eligible",
      "none",
      undefined,
      loadEligible,
    ],
    ["eligible, all ineligible records", "eligible", "all", undefined, loadAll],
    [
      "eligible, submitted only, lookup pending",
      "eligible",
      "submitted",
      undefined,
      loadEligible,
    ],
    [
      "eligible, submitted only, submitted",
      "eligible",
      "submitted",
      true,
      loadEligible,
    ],
    ["ineligible, ineligible records off", "ineligible", "none", true, skip],
    [
      "ineligible, all ineligible records",
      "ineligible",
      "all",
      undefined,
      loadAll,
    ],
    [
      "ineligible, submitted only, lookup pending",
      "ineligible",
      "submitted",
      undefined,
      awaiting,
    ],
    [
      "ineligible, submitted only, submitted",
      "ineligible",
      "submitted",
      true,
      loadAll,
    ],
    [
      "ineligible, submitted only, not submitted",
      "ineligible",
      "submitted",
      false,
      skip,
    ],
    ["neither, all ineligible records", "neither", "all", true, skip],
  ])("%s", (_, eligibility, ineligibleRecords, submitted, expected) => {
    expect(
      planOpportunityLoad({
        isEligible: eligibility === "eligible",
        isIneligible: eligibility === "ineligible",
        ineligibleRecords,
        hasSubmittedUpdate: () => submitted,
      }),
    ).toEqual(expected);
  });

  test("reads the lookup only when the plan depends on it", () => {
    const hasSubmittedUpdate = vi.fn(() => true);
    for (const ineligibleRecords of ["none", "all"] as const) {
      planOpportunityLoad({
        isEligible: false,
        isIneligible: true,
        ineligibleRecords,
        hasSubmittedUpdate,
      });
    }
    planOpportunityLoad({
      isEligible: true,
      isIneligible: false,
      ineligibleRecords: "submitted",
      hasSubmittedUpdate,
    });

    expect(hasSubmittedUpdate).not.toHaveBeenCalled();
  });
});
