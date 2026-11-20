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

import { subDays } from "date-fns";

import { UsMiMonthsAgo, UsMiTimeIntervalSections } from "~datatypes";

import { formatWorkflowsDate } from "../../../../utils";

type IntervalSpec =
  UsMiTimeIntervalSections["subsections"][number]["subsubsections"][number];

type IntervalDates = Record<
  | "zeroMonthsAgo"
  | "sixMonthsAgo"
  | "twelveMonthsAgo"
  | "twentyFourMonthsAgo"
  | "thirtySixMonthsAgo",
  Date | null | undefined
>;

const MONTHS_AGO_TO_RECORD_KEY = {
  0: "zeroMonthsAgo",
  6: "sixMonthsAgo",
  12: "twelveMonthsAgo",
  24: "twentyFourMonthsAgo",
  36: "thirtySixMonthsAgo",
} as const satisfies Record<UsMiMonthsAgo, keyof IntervalDates>;

/**
 * Returns the label for a misconduct interval row, built from the record's
 * boundary dates, such as "Between 0-6 months ago (May 19, 2026 - Nov 18, 2026)"
 * or "Between 6-12 months ago (Nov 19, 2025 - May 18, 2026)". Falls back to the
 * interval's static title when it has no monthsAgo or the record lacks a
 * boundary date.
 */
export function usMiIntervalTitle(
  interval: IntervalSpec,
  dates: Partial<IntervalDates> | undefined,
): string {
  if (!interval.monthsAgo || !dates) return interval.title;
  const [near, far] = interval.monthsAgo;
  const farDate = far === 0 ? undefined : dates[MONTHS_AGO_TO_RECORD_KEY[far]];
  const nearDate = dates[MONTHS_AGO_TO_RECORD_KEY[near]];
  // Without both ends of the window the row shows its static title, such as
  // "In past 6 months", rather than a half-dated range. This includes records
  // exported before the backend added zeroMonthsAgo.
  if (!farDate || !nearDate) return interval.title;
  // Each window ends the day before nearDate, including the 0-month window.
  return `Between ${near}-${far} months ago (${formatWorkflowsDate(farDate)} - ${formatWorkflowsDate(subDays(nearDate, 1))})`;
}
