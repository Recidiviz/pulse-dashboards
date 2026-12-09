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

import { daysBetween, formatIsoDate } from "~@time-calculation/common";
import { pluralize } from "~utils";

/** What a cell prints when there is no date to show. */
export const NO_DATE = "—";

/**
 * The ACIS cell's text and whether ACIS disagrees with our date. A date ACIS
 * has and we do not counts as a disagreement.
 *
 * @param date Our ISO date, or null when we have none.
 * @param acisDate ACIS's ISO date, or null when ACIS has none to compare.
 */
export function acisComparison(
  date: string | null,
  acisDate: string | null,
): { text: string; isDifferent: boolean } {
  if (acisDate === null) return { text: NO_DATE, isDifferent: false };
  if (date === null) {
    return {
      text: `ACIS ${formatIsoDate(acisDate)} · no Recidiviz date`,
      isDifferent: true,
    };
  }
  const difference = daysBetween(date, acisDate);
  if (difference === 0) return { text: "✓ Matches ACIS", isDifferent: false };
  const direction = difference < 0 ? "earlier" : "later";
  return {
    text: `ACIS ${formatIsoDate(acisDate)} · ${pluralize(Math.abs(difference), "day")} ${direction}`,
    isDifferent: true,
  };
}
