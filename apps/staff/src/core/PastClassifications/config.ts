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

import type React from "react";

import type { Resident } from "../../WorkflowsStore/Resident";
import type { PastClassification } from "./api";
import { UsMiPastClassification } from "./us_mi/UsMiPastClassification";

export type PastClassificationViewProps = {
  form: PastClassification;
  resident: Resident;
  /** What to show when the state's view can't read the saved form. */
  fallback: React.ReactElement;
};

export type PastClassificationsStateConfig = {
  /** Labels for the Type column, keyed by the module's classificationType. */
  typeLabels: Record<string, string>;
  /** The state's read-only view of a saved form, if it has one. */
  ReadOnlyView?: React.ComponentType<PastClassificationViewProps>;
};

const PAST_CLASSIFICATIONS_STATES: Record<
  string,
  PastClassificationsStateConfig
> = {
  US_MI: {
    typeLabels: {
      INITIAL: "Initial",
      ANNUAL: "Annual",
      CUSTODY_LEVEL_DOWNGRADE: "Custody level downgrade",
      SPECIAL_CUSTODY_LEVEL_UPGRADE: "Special custody level upgrade",
    },
    ReadOnlyView: UsMiPastClassification,
  },
};

/**
 * Returns the Past classifications config for stateCode, or undefined for a
 * state the Classification module doesn't serve.
 */
export function pastClassificationsConfigFor(
  stateCode: string,
): PastClassificationsStateConfig | undefined {
  return Object.hasOwn(PAST_CLASSIFICATIONS_STATES, stateCode)
    ? PAST_CLASSIFICATIONS_STATES[stateCode]
    : undefined;
}

/** Returns the Type column label, falling back to the raw type. */
export function classificationTypeLabel(
  config: PastClassificationsStateConfig,
  classificationType: string,
): string {
  return Object.hasOwn(config.typeLabels, classificationType)
    ? config.typeLabels[classificationType]
    : classificationType;
}
