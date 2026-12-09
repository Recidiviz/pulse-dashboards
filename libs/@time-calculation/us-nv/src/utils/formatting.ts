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

import { differenceInCalendarDays, format, parseISO } from "date-fns";

import { pluralize } from "~utils";

import type {
  UsNvResidentSummary,
  UsNvSentenceStatus,
  UsNvSentenceType,
  UsNvTerm,
} from "../types";

type ListDate = UsNvResidentSummary["paroleEligibilityDate"];
type CalculationStatus = UsNvResidentSummary["calculationStatus"];

/**
 * Each sentence status's label, which titles the status's section of the
 * current sentences and badges its sentences. The sections are listed in this
 * order.
 */
export const SENTENCE_STATUS_LABELS: Record<UsNvSentenceStatus, string> = {
  ACTIVE: "Active",
  PENDING: "Pending",
  UNKNOWN: "Unknown status",
  DISCHARGED: "Discharged",
  OVERTURNED: "Overturned",
};

/**
 * Returns a date written out with its month's short name, such as
 * "Sep 11, 2030".
 *
 * @param isoDate The date as YYYY-MM-DD.
 */
export function formatShortMonthDate(isoDate: string): string {
  // parseISO reads a bare date as local midnight, so no day shifts.
  return format(parseISO(isoDate), "MMM d, yyyy");
}

/**
 * Returns what the resident list shows for one of a resident's OSM dates. A
 * date doesn't apply when a LIFE, LWO, or DEATH sentence rules it out, or when
 * the resident's dates aren't NDOC's to calculate, as for a safekeeper. A
 * resident with no sentences recorded yet has no dates to show.
 *
 * @param listDate The date, and whether it applies.
 * @param calculationStatus Whether the resident's dates are NDOC's to calculate.
 */
export function formatListDate(
  listDate: ListDate,
  calculationStatus: CalculationStatus,
): string {
  if (listDate.isNotApplicable || calculationStatus === "NOT_APPLICABLE") {
    return "Not applicable";
  }
  if (listDate.date) return formatShortMonthDate(listDate.date);
  return calculationStatus === "NOT_YET_CALCULATED"
    ? "Not yet calculated"
    : "—";
}

/** Returns a count of days with a thousands separator, such as "1,230 days". */
export function formatDays(days: number): string {
  return `${days.toLocaleString("en-US")} ${days === 1 ? "day" : "days"}`;
}

/**
 * Returns how many days earlier or later the SB 413 date falls than the
 * current-law date, such as "81 days earlier than current law", or null when
 * they fall on the same day.
 *
 * @param currentLaw The current-law date as YYYY-MM-DD.
 * @param sb413 The SB 413 date as YYYY-MM-DD.
 */
export function describeDateDifference(
  currentLaw: string,
  sb413: string,
): { text: string; isEarlier: boolean } | null {
  // parseISO reads a bare date as local midnight, so no day shifts.
  const days = differenceInCalendarDays(parseISO(sb413), parseISO(currentLaw));
  if (days === 0) return null;

  const isEarlier = days < 0;
  return {
    text: `${formatDays(Math.abs(days))} ${isEarlier ? "earlier" : "later"} than current law`,
    isEarlier,
  };
}

/**
 * What the page shows in place of each sentence type's empty term, or null
 * when an empty term shows as "0 days".
 */
const EMPTY_TERM_LABELS: Record<UsNvSentenceType, string | null> = {
  LIFE: "Life",
  LWO: "Life/No Parole",
  DEATH: "Death",
  OTHER: null,
};

/**
 * Returns a sentence term in the short form NDOC staff use, such as
 * "1 yr 6 mo", or the sentence's type, such as "Life", in place of a LIFE,
 * LWO, or DEATH sentence's empty term.
 *
 * @param term The term as the court ordered it.
 * @param sentenceType The sentence's type, or null when the sentence data has
 *   none.
 */
export function formatTerm(
  { years, months, days }: UsNvTerm,
  sentenceType: UsNvSentenceType | null,
): string {
  const parts = [
    years ? `${years} ${years === 1 ? "yr" : "yrs"}` : "",
    months ? `${months} mo` : "",
    days ? pluralize(days, "day") : "",
  ].filter(Boolean);
  if (parts.length) return parts.join(" ");
  return (sentenceType && EMPTY_TERM_LABELS[sentenceType]) ?? "0 days";
}

/**
 * Returns value, or a dash when the sentence data has none, as the resident
 * page shows a missing detail.
 */
export function formatOrDash(value: string | null): string {
  return value ?? "—";
}
