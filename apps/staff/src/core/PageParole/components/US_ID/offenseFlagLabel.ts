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

import { ParoleOffense } from "~datatypes";

/**
 * Returns the label an instant offense card shows under its heading, or
 * undefined when the card shows none. A card shows at most one label.
 *
 * An out-of-state sentence always gets its label, and it wins over a
 * determinate one, because product finds it the more useful of the two. A
 * determinate sentence gets its label only when it has no parole eligibility
 * date, since the label is there to explain the missing date.
 *
 * @param offense - The offense's flags and parole eligibility date.
 */
export function offenseFlagLabel(
  offense: Pick<
    ParoleOffense,
    "isOutOfState" | "isDeterminate" | "paroleEligibilityDate"
  >,
): string | undefined {
  if (offense.isOutOfState) return "Out-of-state offense";
  if (offense.isDeterminate && !offense.paroleEligibilityDate) {
    return "Determinate sentence";
  }
  return undefined;
}
