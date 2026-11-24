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

import type { TimeCalculationStateConfig } from "./stateConfig";
import { usAzTimeCalculationConfig } from "./us_az/config";
import { usNvTimeCalculationConfig } from "./us_nv/config";

// Each state listed here also needs a TIME_CALCULATION__<STATE> database.
const TIME_CALCULATION_STATES: Record<string, TimeCalculationStateConfig> = {
  US_AZ: usAzTimeCalculationConfig,
  US_NV: usNvTimeCalculationConfig,
};

/** Returns the state's config, or undefined when the module doesn't serve it. */
export function getStateConfig(
  stateCode: string,
): TimeCalculationStateConfig | undefined {
  return Object.hasOwn(TIME_CALCULATION_STATES, stateCode)
    ? TIME_CALCULATION_STATES[stateCode]
    : undefined;
}
