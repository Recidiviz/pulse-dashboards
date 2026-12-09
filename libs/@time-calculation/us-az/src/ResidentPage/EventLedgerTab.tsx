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

import { UsAzLedgerEvent, UsAzSentenceCount } from "../types";
import { precedingErcd } from "./countDerivations";
import {
  CountTableCell,
  CountTableFrame,
  CountTableHeaderCell,
  LedgerEventCell,
  LedgerFact,
  LedgerFactLabel,
  LedgerFacts,
  LedgerFactValue,
  LedgerRow,
  LedgerTable,
  TabNote,
} from "./currentSentencesStyles";

const NONE = "—";

/** A ledger row with the numbers the UI derives from the running totals. */
type LedgerRowValues = {
  event: UsAzLedgerEvent;
  /** The days left to the sentence expiration on the event date. */
  daysRemaining: number;
  /** The credits the span earned, from the running total of earning days. */
  creditsEarned: number | null;
  /** The earning days not yet turned into a credit after the event. */
  carryOver: number | null;
};

/**
 * The rows with their derived numbers. The credits earned through an event
 * are the running total of earning days times the rate, fraction dropped,
 * so a span's credits are the step in that total, and the carry-over is the
 * earning days past the last whole credit.
 *
 * @param count The count.
 */
function ledgerRows(count: UsAzSentenceCount): LedgerRowValues[] {
  // TODO(OBT-58889): Read the credits per event from the module. This rate
  // guess covers TIS and DPR counts only.
  const [creditsPer, daysPer] = count.isDpr ? [3, 7] : [1, 6];
  const sed = count.dates.SED;
  let earningDaysSoFar = 0;
  let creditsSoFar = 0;
  return count.events.map((event) => {
    const daysRemaining =
      sed === null ? 0 : Math.max(0, daysBetween(event.date, sed));
    if (event.earningDays === null) {
      return { event, daysRemaining, creditsEarned: null, carryOver: null };
    }
    earningDaysSoFar += event.earningDays;
    const credits = Math.floor((earningDaysSoFar * creditsPer) / daysPer);
    const creditsEarned = credits - creditsSoFar;
    creditsSoFar = credits;
    const carryOver =
      earningDaysSoFar - Math.ceil((credits * daysPer) / creditsPer);
    return { event, daysRemaining, creditsEarned, carryOver };
  });
}

const count = (n: number | null) =>
  n === null ? NONE : n.toLocaleString("en-US");

/**
 * The count's event ledger: the sentence's framing facts, then one row per
 * earning event with the days of its span, the running credit figures, and
 * the release dates the count held after it.
 *
 * @param count The count whose ledger this is.
 * @param isRoot Whether the count is served first, so its effective date is its sentencing date.
 * @param parentCounts The counts it follows, for the not-started line.
 */
export function EventLedgerTab({
  count: sentenceCount,
  isRoot,
  parentCounts,
}: {
  count: UsAzSentenceCount;
  isRoot: boolean;
  parentCounts: number[];
}) {
  const facts = [
    { key: "SBD", value: formatIsoDate(sentenceCount.beginDate) },
    {
      key: "Effective date",
      value: formatIsoDate(
        isRoot ? sentenceCount.dateSentenced : sentenceCount.beginDate,
      ),
    },
    { key: "Jail credits", value: `${sentenceCount.jailCreditDays} days` },
    { key: "Term", value: `${count(sentenceCount.termDays)} days` },
    { key: "SED", value: formatIsoDate(sentenceCount.dates.SED) },
  ];
  const rows = ledgerRows(sentenceCount);
  return (
    <>
      <LedgerFacts>
        {facts.map((fact) => (
          <LedgerFact key={fact.key}>
            <LedgerFactLabel>{fact.key}</LedgerFactLabel>
            <LedgerFactValue>{fact.value}</LedgerFactValue>
          </LedgerFact>
        ))}
      </LedgerFacts>
      {rows.length === 0 ? (
        <TabNote>
          Not started. Begins {formatIsoDate(sentenceCount.beginDate)}
          {parentCounts.length > 0 && ` (${precedingErcd(parentCounts)})`}.
        </TabNote>
      ) : (
        <CountTableFrame
          role="region"
          tabIndex={0}
          aria-label={`Count ${sentenceCount.number} event ledger, scrolls sideways`}
        >
          <LedgerTable
            $minWidth={1140}
            aria-label={`Count ${sentenceCount.number} event ledger`}
          >
            <thead>
              <tr>
                <CountTableHeaderCell $width={102}>Date</CountTableHeaderCell>
                <CountTableHeaderCell>Event</CountTableHeaderCell>
                <CountTableHeaderCell $align="right" $width={68}>
                  Event days
                </CountTableHeaderCell>
                <CountTableHeaderCell $align="right" $width={68}>
                  PC III days
                </CountTableHeaderCell>
                <CountTableHeaderCell $align="right" $width={68}>
                  Earning days
                </CountTableHeaderCell>
                <CountTableHeaderCell $align="right" $width={84}>
                  Remainder
                </CountTableHeaderCell>
                <CountTableHeaderCell $align="right" $width={68}>
                  Credits earned
                </CountTableHeaderCell>
                <CountTableHeaderCell $align="right" $width={78}>
                  Credits forfeited
                </CountTableHeaderCell>
                <CountTableHeaderCell $align="right" $width={72}>
                  Carry-over
                </CountTableHeaderCell>
                <CountTableHeaderCell $align="right" $width={98}>
                  CSBD date
                </CountTableHeaderCell>
                <CountTableHeaderCell $align="right" $width={104}>
                  ER date
                </CountTableHeaderCell>
              </tr>
            </thead>
            <tbody>
              {rows.map(
                ({ event, daysRemaining, creditsEarned, carryOver }) => (
                  <LedgerRow
                    key={`${event.date}-${event.label}`}
                    $isFinal={event.isFinal}
                  >
                    <CountTableCell>{formatIsoDate(event.date)}</CountTableCell>
                    <LedgerEventCell>{event.label}</LedgerEventCell>
                    <CountTableCell $align="right">
                      {count(event.eventDays)}
                    </CountTableCell>
                    <CountTableCell $align="right">
                      {count(event.classIiiDays)}
                    </CountTableCell>
                    <CountTableCell $align="right">
                      {count(event.earningDays)}
                    </CountTableCell>
                    <CountTableCell $align="right">
                      {count(daysRemaining)}
                    </CountTableCell>
                    <CountTableCell $align="right">
                      {count(creditsEarned)}
                    </CountTableCell>
                    <CountTableCell $align="right">
                      {count(event.creditsForfeited)}
                    </CountTableCell>
                    <CountTableCell $align="right">
                      {count(carryOver)}
                    </CountTableCell>
                    <CountTableCell $align="right">
                      {formatIsoDate(event.csbdDate)}
                    </CountTableCell>
                    <CountTableCell $align="right">
                      {formatIsoDate(event.earnedReleaseDate)}
                    </CountTableCell>
                  </LedgerRow>
                ),
              )}
            </tbody>
          </LedgerTable>
        </CountTableFrame>
      )}
    </>
  );
}
