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

import type { ClassificationStateConfig } from "./stateConfig";
import { usMiClassificationConfig } from "./us_mi/config";

// Each state listed here also needs a CLASSIFICATION__<STATE> database.
const CLASSIFICATION_STATES: Record<string, ClassificationStateConfig> = {
  US_MI: usMiClassificationConfig,
};

/** Returns the state's config, or undefined when the module doesn't serve it. */
export function getStateConfig(
  stateCode: string,
): ClassificationStateConfig | undefined {
  return Object.hasOwn(CLASSIFICATION_STATES, stateCode)
    ? CLASSIFICATION_STATES[stateCode]
    : undefined;
}
