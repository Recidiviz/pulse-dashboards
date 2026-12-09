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

import { UsAzDateKey, UsAzSentenceCount, UsAzWorksheetLine } from "../../types";

/**
 * Builds a count's worksheet lines for the offline fixtures from the count's
 * facts, the way the TCU worksheet lays the calculation out.
 */

/** What the worksheet needs beyond the count's own fields. */
type WorksheetInputs = {
  /** The Class III days that earned nothing. */
  classIiiDays: number;
  forfeitedDays: number;
  restoredDays: number;
  /** ACIS's date per key, where it differs from ours; a key left out matches. */
  acisDates: Partial<Record<UsAzDateKey, string | null>>;
  /** The standard track's dates for a DPR count; null for the standard track. */
  standardDates: Record<UsAzDateKey, string | null> | null;
  /** A violator's revocation and return, or null. */
  violator: { revokedOn: string; returnedOn: string } | null;
};

const days = (n: number) => `${n.toLocaleString("en-US")} days`;

/**
 * The count's worksheet lines.
 *
 * @param count The count, without its worksheet.
 * @param parentCounts The counts the count is consecutive to, or empty for a root.
 * @param inputs The discipline, ACIS, standard track, and violator facts.
 */
export function worksheetLines(
  count: Omit<UsAzSentenceCount, "worksheet" | "events">,
  parentCounts: number[],
  inputs: WorksheetInputs,
): UsAzWorksheetLine[] {
  const { dates } = count;
  const acisFor = (key: UsAzDateKey): string | null =>
    key in inputs.acisDates ? inputs.acisDates[key] ?? null : dates[key];
  const standard = inputs.standardDates;
  const classIiiLost = Math.floor(inputs.classIiiDays / 6);
  const net = (track: Record<UsAzDateKey, string | null>) =>
    track.ERCD !== null && track.SED !== null
      ? daysBetween(track.ERCD, track.SED)
      : 0;
  const netCredits = net(dates);
  const maxCredits =
    netCredits + classIiiLost + inputs.forfeitedDays - inputs.restoredDays;
  const standardNet = standard ? net(standard) : null;
  const standardMax =
    standardNet === null
      ? null
      : standardNet + classIiiLost + inputs.forfeitedDays - inputs.restoredDays;

  const line = (
    operator: UsAzWorksheetLine["operator"],
    label: string,
    value: string,
    standardValue: string | null = standard ? value : null,
  ): UsAzWorksheetLine => ({
    operator,
    label,
    value,
    standardValue,
    date: null,
    acisDate: null,
    isTotal: false,
  });
  const dateLine = (label: string, key: UsAzDateKey): UsAzWorksheetLine => ({
    operator: "=",
    label,
    value: formatIsoDate(dates[key]),
    standardValue: standard ? formatIsoDate(standard[key]) : null,
    date: dates[key],
    acisDate: acisFor(key),
    isTotal: true,
  });

  const opening =
    parentCounts.length === 0
      ? [
          line("", "Sentencing date", formatIsoDate(count.dateSentenced)),
          line("−", "Jail credits", days(count.jailCreditDays)),
          line(
            "=",
            "Sentence begin date (SBD)",
            formatIsoDate(count.beginDate),
          ),
        ]
      : [
          line(
            "",
            `Sentence begin · ERCD of Count ${parentCounts.join(" & ")}`,
            formatIsoDate(count.beginDate),
          ),
        ];
  const closing = inputs.violator
    ? [
        line("", "Released on CSBD", formatIsoDate(dates.CSBD)),
        line(
          "",
          "Community supervision revoked",
          formatIsoDate(inputs.violator.revokedOn),
        ),
        line(
          "",
          "Returned to custody",
          formatIsoDate(inputs.violator.returnedOn),
        ),
        dateLine("Projected release · serves to SED", "SED"),
      ]
    : [];
  return [
    ...opening,
    line(
      "+",
      "Term imposed",
      `${days(count.termDays)} · ${count.termDescription}`,
    ),
    dateLine("SED · 100% of sentence", "SED"),
    line(
      "",
      standard
        ? "Max release credits (1 for 6 · DPR 3 for 7)"
        : "Max release credits (1 for every 6 days served)",
      days(maxCredits),
      standardMax === null ? null : days(standardMax),
    ),
    line(
      "−",
      `Not earned during Class 3 (${inputs.classIiiDays} days)`,
      days(classIiiLost),
    ),
    line("−", "Forfeited", days(inputs.forfeitedDays)),
    line("+", "Restored", days(inputs.restoredDays)),
    line(
      "=",
      "Net release credits",
      days(netCredits),
      standardNet === null ? null : days(standardNet),
    ),
    dateLine("ERCD · SED − net credits", "ERCD"),
    dateLine("CSBD · ERCD − 77 days", "CSBD"),
    dateLine("STP · CSBD − 90 days", "STP"),
    line(
      "+",
      "Community supervision term · term ÷ 7",
      days(count.communitySupervisionDays ?? 0),
    ),
    dateLine("CSED · ERCD + CST", "CSED"),
    ...closing,
  ];
}
