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

import { IneligibleRecordsInOpportunityManager } from "./OpportunityConfigurations/interfaces/OpportunityConfiguration";

/**
 * What an opportunity manager does about one opportunity type for one person.
 * It skips the type, waits for the lookup of submitted updates before it can
 * decide, or loads the person's records, with or without the ineligible ones.
 */
export type OpportunityLoadPlan =
  | { kind: "skip" }
  | { kind: "awaitingSubmittedLookup" }
  | { kind: "load"; includeIneligible: boolean };

export type OpportunityLoadPlanInput = {
  /** Whether the person is eligible or almost eligible for the type. */
  isEligible: boolean;
  /** Whether the person is ineligible for the type. */
  isIneligible: boolean;
  /** The type's ineligibleRecordsInOpportunityManager. */
  ineligibleRecords: IneligibleRecordsInOpportunityManager;
  /**
   * Returns whether the person has a submitted update for the type, or
   * undefined until the lookup of submitted updates finishes. It is called
   * only when the answer changes the plan, so that a MobX derivation calling
   * planOpportunityLoad observes the lookup only for the types that need it.
   */
  hasSubmittedUpdate: () => boolean | undefined;
};

/**
 * Returns what to do about one opportunity type for one person.
 */
export function planOpportunityLoad({
  isEligible,
  isIneligible,
  ineligibleRecords,
  hasSubmittedUpdate,
}: OpportunityLoadPlanInput): OpportunityLoadPlan {
  if (isEligible)
    return { kind: "load", includeIneligible: ineligibleRecords === "all" };
  if (!isIneligible) return { kind: "skip" };

  switch (ineligibleRecords) {
    case "none":
      return { kind: "skip" };
    case "all":
      return { kind: "load", includeIneligible: true };
    case "submitted": {
      const submitted = hasSubmittedUpdate();
      if (submitted === undefined) return { kind: "awaitingSubmittedLookup" };
      return submitted
        ? { kind: "load", includeIneligible: true }
        : { kind: "skip" };
    }
  }
}
