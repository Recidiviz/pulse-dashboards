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
  HomePlanInvestigationResult,
  ReleaseDecision,
} from "~@idaho-th/shared/constants/homePlan";

export type ApprovalsGateInput = {
  releaseDecision: ReleaseDecision | null;
  homePlanInvestigation: HomePlanInvestigationResult | null;
  hasHomePlan: boolean;
};

export type ApprovalsOutcome =
  | {
      type: "CLOSE";
      closedOutcome: "RELEASE_DENIED" | "HOUSING_PLAN_REJECTED";
    }
  | { type: "ADVANCE" }
  | { type: "WAIT" };

const CLEARED_RELEASE_DECISIONS = new Set<ReleaseDecision>([
  ReleaseDecision.GRANTED,
  ReleaseDecision.NOT_APPLICABLE,
]);

const CLEARED_INVESTIGATIONS = new Set<HomePlanInvestigationResult>([
  HomePlanInvestigationResult.APPROVED,
  HomePlanInvestigationResult.NOT_APPLICABLE,
]);

/**
 * The one release gate for every cohort, shared so the staff confirmation
 * modal always promises what the server will do. Negatives are evaluated first
 * so the outcome is the same whichever order the CM recorded the decisions in.
 *
 *   advance ⇔ release ∈ {GRANTED, N/A} ∧ hpi ∈ {APPROVED, N/A} ∧ homePlan
 */
export function deriveApprovalsOutcome(
  input: ApprovalsGateInput,
): ApprovalsOutcome {
  if (input.releaseDecision === ReleaseDecision.DENIED) {
    return { type: "CLOSE", closedOutcome: "RELEASE_DENIED" };
  }

  if (input.homePlanInvestigation === HomePlanInvestigationResult.REJECTED) {
    return { type: "CLOSE", closedOutcome: "HOUSING_PLAN_REJECTED" };
  }

  const canAdvance =
    input.hasHomePlan &&
    input.releaseDecision != null &&
    CLEARED_RELEASE_DECISIONS.has(input.releaseDecision) &&
    input.homePlanInvestigation != null &&
    CLEARED_INVESTIGATIONS.has(input.homePlanInvestigation);

  return canAdvance ? { type: "ADVANCE" } : { type: "WAIT" };
}
