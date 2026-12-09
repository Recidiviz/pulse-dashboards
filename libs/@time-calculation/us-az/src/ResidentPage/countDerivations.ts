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

import { formatIsoDate } from "~@time-calculation/common";

import {
  UsAzDateKey,
  UsAzSentenceCount,
  UsAzSentenceStructure,
} from "../types";

/**
 * What the Current sentences section derives from a count: its state, its
 * chips, its fields with their sources, and its dates, plus the structure
 * strip's text.
 */

/** Where a count stands on the as-of date. */
export type CountState = "ACTIVE" | "PENDING" | "COMPLETED";

export const COUNT_STATE_LABELS: Record<CountState, string> = {
  ACTIVE: "Active",
  PENDING: "Pending",
  COMPLETED: "Completed",
};

const DATE_KEYS: UsAzDateKey[] = ["STP", "CSBD", "ERCD", "CSED", "SED"];

/** One line of the sentence info. */
export type CountField = {
  label: string;
  value: string;
  source: string;
  /** Whether the source disagrees with the order, which draws it bold. */
  isFlagged: boolean;
};

/**
 * The count's state on asOfDate: pending before it begins, completed once its
 * earned release credit date has passed, otherwise active. A violator's counts
 * stay active, since the resident serves to the sentence's expiration.
 *
 * @param count The count.
 * @param asOfDate The ISO date the calculation stands at.
 * @param isViolator Whether the resident is a community supervision violator.
 */
export function countState(
  count: UsAzSentenceCount,
  asOfDate: string,
  isViolator: boolean,
): CountState {
  if (count.beginDate > asOfDate) return "PENDING";
  const ercd = count.dates.ERCD;
  if (!isViolator && ercd !== null && ercd < asOfDate) return "COMPLETED";
  return "ACTIVE";
}

/**
 * The structure in one line, such as "Count 1 → (Count 2 ∥ Count 3)".
 *
 * @param stages The counts served together at each stage.
 */
export function structureLine(stages: number[][]): string {
  return stages
    .map((stage) =>
      stage.length > 1
        ? `(${stage.map((n) => `Count ${n}`).join(" ∥ ")})`
        : `Count ${stage[0]}`,
    )
    .join(" → ");
}

/**
 * Which count controls and, for a chain, how the later counts start.
 *
 * @param structure The sentence structure.
 */
export function structureNote({
  stages,
  controllingCount,
}: UsAzSentenceStructure): string {
  return stages.length > 1
    ? `Count ${controllingCount} is the controlling sentence. Each later count begins on the ERCD of the count before it.`
    : `Single count · Count ${controllingCount} is the controlling sentence.`;
}

/**
 * The counts of the stage before the one holding countNumber, or null for a
 * count in the first stage.
 *
 * @param stages The counts served together at each stage.
 * @param countNumber The count.
 */
export function precedingStage(
  stages: number[][],
  countNumber: number,
): number[] | null {
  const index = stages.findIndex((stage) => stage.includes(countNumber));
  return index > 0 ? stages[index - 1] : null;
}

/**
 * The begin date's source for a count that follows a stage: the ERCD of the
 * count before it, or the later ERCD when the stage before ran concurrently.
 *
 * @param preceding The counts in the stage before.
 */
export function precedingErcd(preceding: number[]): string {
  return preceding.length === 1
    ? `ERCD of Count ${preceding[0]}`
    : `Later ERCD of Counts ${preceding.join(" & ")}`;
}

/**
 * The chips on a count's row: its sentencing era, 85% when the violent
 * offense rule applies, DPR when that track applies, and Pending while the
 * count has not started.
 *
 * @param count The count.
 * @param state The count's state.
 */
export function countChips(
  count: UsAzSentenceCount,
  state: CountState,
): string[] {
  return [
    count.sentencingEra,
    count.isEightyFivePercent ? "85%" : null,
    count.isDpr ? "DPR" : null,
    state === "PENDING" ? "Pending" : null,
  ].filter((chip): chip is string => chip !== null);
}

/**
 * The sentence info lines, in the order the prototype lists them, each with
 * where its value comes from. Jail credits are flagged when ACIS holds a
 * different number from the order.
 *
 * @param count The count.
 * @param stages The counts served together at each stage.
 * @param state The count's state.
 */
export function countFields(
  count: UsAzSentenceCount,
  stages: number[][],
  state: CountState,
): CountField[] {
  const preceding = precedingStage(stages, count.number);
  const beginSource =
    preceding === null
      ? "Sentencing date − jail credits"
      : `${precedingErcd(preceding)}${state === "PENDING" ? " · projected" : ""}`;
  const jailCreditsDiffer = count.acisJailCreditDays !== null;
  const field = (
    label: string,
    value: string,
    source: string,
    isFlagged = false,
  ): CountField => ({ label, value, source, isFlagged });
  return [
    field("Offense date", formatIsoDate(count.offenseDate), "ACIS"),
    field("Sentencing date", formatIsoDate(count.dateSentenced), "ACIS"),
    field("Sentence begin (SBD)", formatIsoDate(count.beginDate), beginSource),
    field(
      "Term",
      `${count.termDays.toLocaleString("en-US")} days · ${count.termDescription}`,
      "ACIS",
    ),
    field(
      "Jail credits",
      `${count.jailCreditDays} days`,
      jailCreditsDiffer
        ? `ACIS: ${count.acisJailCreditDays} days · differs from order`
        : "ACIS",
      jailCreditsDiffer,
    ),
    field("Felony class", count.felonyClass, "ACIS"),
    field("Sentencing era", count.sentencingEra, "Derived from offense date"),
    field(
      "85% / violent",
      count.isEightyFivePercent ? "85% · yes" : "No",
      "ACIS",
    ),
    field(
      "Community supervision",
      count.communitySupervisionDays === null
        ? "Not imposed"
        : `Imposed · ${count.communitySupervisionDays} days`,
      count.communitySupervisionDays === null ? "ACIS" : "ACIS · term ÷ 7",
    ),
  ];
}

/**
 * The count's own release dates. For a DPR count these are the DPR track's;
 * the heading says so and carries the standard ERCD, so the five dates stay
 * on one line.
 *
 * @param count The count.
 */
export function countDates(
  count: UsAzSentenceCount,
): { key: string; value: string }[] {
  return DATE_KEYS.map((key) => ({
    key,
    value: formatIsoDate(count.dates[key]),
  }));
}

/**
 * The heading over the count's dates: "Dates for this count", with the DPR
 * track and the standard ERCD named when that track applies.
 *
 * @param count The count.
 */
export function countDatesHeading(count: UsAzSentenceCount): string {
  if (!count.isDpr) return "Dates for this count";
  const standard =
    count.standardEarnedReleaseCreditDate === null
      ? ""
      : ` · Standard ERCD ${formatIsoDate(count.standardEarnedReleaseCreditDate)}`;
  return `Dates for this count · DPR${standard}`;
}
