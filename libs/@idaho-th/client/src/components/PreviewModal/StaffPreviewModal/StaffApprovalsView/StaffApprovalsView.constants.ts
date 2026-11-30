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
  APPLICATION_STAGE,
  HOME_PLAN_INVESTIGATION_LABEL,
  HomePlanInvestigationResult,
  RELEASE_DECISION_LABEL,
  ReleaseDecision,
} from "~@idaho-th/shared";

import type { DecisionOption } from "../approvals";

// Only the radio spells out when "not applicable" fits; badges and the
// timeline use the short label.
const RELEASE_NOT_APPLICABLE_HINT = "(sentence fully served)";

// Cohort-neutral values; the court decides for a Rider, the Parole Commission
// for a Termer / PV.
export const RELEASE_DECISION_OPTIONS: DecisionOption<ReleaseDecision>[] =
  Object.values(ReleaseDecision).map((value) => ({
    value,
    label:
      value === ReleaseDecision.NOT_APPLICABLE
        ? `${RELEASE_DECISION_LABEL[value]} ${RELEASE_NOT_APPLICABLE_HINT}`
        : RELEASE_DECISION_LABEL[value],
  }));

export const HOME_PLAN_INVESTIGATION_OPTIONS: DecisionOption<HomePlanInvestigationResult>[] =
  Object.values(HomePlanInvestigationResult).map((value) => ({
    value,
    label: HOME_PLAN_INVESTIGATION_LABEL[value],
  }));

// The court or Commission can rule before a home plan exists; the decision
// freezes once the case reaches Release.
export const RELEASE_DECISION_EDITABLE_STAGES: ReadonlySet<string> = new Set([
  APPLICATION_STAGE.APPLICATION,
  APPLICATION_STAGE.APPROVALS,
]);

// Each home plan hint ends with a "Providers tab" link, added by the view.
export const HOME_PLAN_INVESTIGATION_HINT =
  "To update the Home Plan Investigation, you must first select a Provider as a home plan in the";
export const RIDER_APPROVALS_HINT =
  "To update approvals, you must first select a Provider as a home plan in the";
export const PROVIDERS_TAB_LINK_LABEL = "Providers tab";

export const RELEASE_DECISION_SAVED_MODAL = {
  heading: "The release decision has been saved.",
  subheading:
    "Your next step is to select a Provider as a home plan so that P&P can conduct a Home Plan Investigation.",
  action: "Select a Provider",
} as const;

export const DECISION_COPY = {
  RELEASE_DECISION: {
    title: "Release Decision",
    saved: "Release decision saved.",
    failed: "Failed to save the release decision.",
  },
  HOME_PLAN_INVESTIGATION: {
    title: "Home Plan Investigation",
    saved: "Home plan investigation saved.",
    failed: "Failed to save the home plan investigation.",
  },
} as const;
