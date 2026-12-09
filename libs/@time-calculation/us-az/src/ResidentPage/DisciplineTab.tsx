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
import { Icon, IconSVG, palette } from "~design-system";

import {
  UsAzDisciplinaryTicket,
  UsAzEarningPeriod,
  UsAzEarningStatus,
  UsAzSentenceCount,
} from "../types";
import { addDays } from "../utils/formatting";
import {
  CountTableCell,
  CountTableFrame,
  CountTableHeaderCell,
  LedgerRow,
  LedgerSummary,
  LedgerSummaryMark,
  LedgerTable,
  LedgerTextCell,
  LedgerTotalRow,
  PeriodRow,
  PeriodStatusCell,
  TabNote,
  TabSection,
  TabSectionHeading,
  TabSectionNote,
  TabSections,
} from "./currentSentencesStyles";
import { NotStartedNote } from "./NotStartedNote";

const NONE = "—";
const PENDING = "Pending";

const STATUS_LABELS: Record<UsAzEarningStatus, string> = {
  EARNING: "Class 1 · earning",
  CLASS_III: "Class 3 · not earning",
  SUPERVISION: "Out of custody · community supervision",
  VIOLATOR: "Not earning · violator return",
};

const number = (n: number) => n.toLocaleString("en-US");
const days = (n: number) => `${number(n)} days`;

type Column<T> = {
  label: string;
  width?: number;
  align: "left" | "right";
  cell: (item: T) => string;
};

/** The tickets table's columns, as the prototype lays them out. */
const TICKET_COLUMNS: Column<UsAzDisciplinaryTicket>[] = [
  { label: "Ticket #", width: 86, align: "left", cell: (t) => t.number },
  {
    label: "Violation",
    width: 90,
    align: "left",
    cell: (t) => formatIsoDate(t.violationDate),
  },
  {
    label: "DHO",
    width: 90,
    align: "left",
    cell: (t) => (t.hearing ? formatIsoDate(t.hearing.date) : PENDING),
  },
  {
    label: "Class 3 days",
    width: 66,
    align: "right",
    cell: (t) => (t.hearing ? number(t.hearing.classIiiDays) : NONE),
  },
  {
    label: "Class 3 runs",
    width: 96,
    align: "left",
    cell: (t) => (t.hearing ? t.hearing.classIiiRuns : NONE),
  },
  {
    label: "Class 3 period",
    width: 176,
    align: "left",
    // TODO(OBT-56089): Confirm with TCU whether ACIS prints the period's last
    // day or the day after it. This prints the day after, as the prototype does.
    cell: (t) =>
      t.hearing
        ? `${formatIsoDate(t.hearing.date)} – ${formatIsoDate(
            addDays(t.hearing.date, t.hearing.classIiiDays),
          )}`
        : NONE,
  },
  {
    label: "Forfeited",
    width: 76,
    align: "right",
    cell: (t) => (t.hearing ? days(t.hearing.forfeitedDays) : PENDING),
  },
  {
    label: "Restored",
    width: 130,
    align: "left",
    cell: (t) =>
      t.restoration
        ? `${days(t.restoration.days)} · ${formatIsoDate(t.restoration.date)}`
        : NONE,
  },
  {
    label: "Rescinded",
    width: 70,
    align: "right",
    cell: (t) => number(t.rescindedDays),
  },
];

/** An earning period with the days it ran and the credits it earned. */
type PeriodRowValues = {
  period: UsAzEarningPeriod;
  days: number;
  creditsEarned: number;
};

/**
 * The periods with their derived numbers. The credits earned through a
 * period are the running total of earning days times the rate, fraction
 * dropped, so a period's credits are the step in that total.
 *
 * @param count The count.
 */
function periodRows(count: UsAzSentenceCount): PeriodRowValues[] {
  const [creditsPer, daysPer] = count.isDpr ? [3, 7] : [1, 6];
  let earningDaysSoFar = 0;
  let creditsSoFar = 0;
  return count.earningPeriods.map((period) => {
    const periodDays = daysBetween(period.startDate, period.endDateExclusive);
    if (period.status !== "EARNING") {
      return { period, days: periodDays, creditsEarned: 0 };
    }
    earningDaysSoFar += periodDays;
    const credits = Math.floor((earningDaysSoFar * creditsPer) / daysPer);
    const creditsEarned = credits - creditsSoFar;
    creditsSoFar = credits;
    return { period, days: periodDays, creditsEarned };
  });
}

/** A totals line: the label under the periods, and the shorter one in the summary. */
const TOTAL_LINES: {
  status: UsAzEarningStatus;
  label: string;
  summaryLabel: string;
}[] = [
  { status: "EARNING", label: "Days earned", summaryLabel: "Days earned" },
  {
    status: "CLASS_III",
    label: "Days not earned (Class 3)",
    summaryLabel: "not earned",
  },
  {
    status: "SUPERVISION",
    label: "Out of custody (community supervision)",
    summaryLabel: "community supervision",
  },
  {
    status: "VIOLATOR",
    label: "Not earning (violator return)",
    summaryLabel: "violator return",
  },
];

/**
 * The count's Discipline tab: the tickets applied to the count, then the
 * earning status ledger, one period per run of days under the same status,
 * with the totals and a line that checks the days counted against the span
 * the periods cover.
 *
 * @param count The count whose discipline this is.
 * @param parentCounts The counts it follows, for the not-started line.
 */
export function DisciplineTab({
  count,
  parentCounts,
}: {
  count: UsAzSentenceCount;
  parentCounts: number[];
}) {
  const rows = periodRows(count);
  const daysUnder = (status: UsAzEarningStatus) =>
    rows
      .filter((row) => row.period.status === status)
      .reduce((n, row) => n + row.days, 0);
  const creditsEarned = rows.reduce((n, row) => n + row.creditsEarned, 0);
  const hasViolatorPeriods = rows.some(
    (row) =>
      row.period.status === "SUPERVISION" || row.period.status === "VIOLATOR",
  );
  const totals = TOTAL_LINES.filter(
    (line) =>
      hasViolatorPeriods ||
      (line.status !== "SUPERVISION" && line.status !== "VIOLATOR"),
  ).map((line) => ({
    ...line,
    days: daysUnder(line.status),
    credits: line.status === "EARNING" ? creditsEarned : null,
  }));
  const daysCounted = rows.reduce((n, row) => n + row.days, 0);
  // The periods should tile the span from the first start to the last end, so
  // a gap or an overlap between two periods shows as a difference here.
  const spanDays = rows.length
    ? daysBetween(
        rows[0].period.startDate,
        rows[rows.length - 1].period.endDateExclusive,
      )
    : 0;
  const daysUnaccounted = spanDays - daysCounted;
  const summary = rows.length
    ? `${totals
        .map((line) => `${line.summaryLabel} ${number(line.days)}`)
        .join(" + ")} = ${number(daysCounted)} days counted (${formatIsoDate(
        rows[0].period.startDate,
      )} – ${formatIsoDate(rows[rows.length - 1].period.endDateExclusive)})`
    : "";
  const rateText = count.isDpr
    ? "DPR: earns 3 days for every 7 served"
    : "Class 1 earns 1 day for every 6 days served";

  return (
    <TabSections>
      <TabSection>
        <TabSectionHeading>Tickets</TabSectionHeading>
        {count.tickets.length === 0 ? (
          <TabNote>No tickets applied to this count.</TabNote>
        ) : (
          <CountTableFrame
            $isLight
            role="region"
            tabIndex={0}
            aria-label={`Count ${count.number} tickets, scrolls sideways`}
          >
            <LedgerTable
              $minWidth={1060}
              aria-label={`Count ${count.number} tickets`}
            >
              <thead>
                <tr>
                  {TICKET_COLUMNS.map((column) => (
                    <CountTableHeaderCell
                      key={column.label}
                      $align={column.align}
                      $width={column.width}
                    >
                      {column.label}
                    </CountTableHeaderCell>
                  ))}
                  <CountTableHeaderCell>Applied to</CountTableHeaderCell>
                </tr>
              </thead>
              <tbody>
                {count.tickets.map((ticket) => (
                  <LedgerRow key={ticket.number} $isFinal={false}>
                    {TICKET_COLUMNS.map((column, index) => (
                      <CountTableCell
                        key={column.label}
                        $align={column.align}
                        $isBold={index === 0}
                      >
                        {column.cell(ticket)}
                      </CountTableCell>
                    ))}
                    <CountTableCell>Count {count.number}</CountTableCell>
                  </LedgerRow>
                ))}
              </tbody>
            </LedgerTable>
          </CountTableFrame>
        )}
      </TabSection>
      <TabSection>
        <TabSectionHeading>
          Disciplinary / earning status ledger
          <TabSectionNote>{rateText}</TabSectionNote>
        </TabSectionHeading>
        {rows.length === 0 ? (
          <NotStartedNote count={count} parentCounts={parentCounts} />
        ) : (
          <CountTableFrame
            role="region"
            tabIndex={0}
            aria-label={`Count ${count.number} earning status ledger, scrolls sideways`}
          >
            <LedgerTable
              $minWidth={760}
              aria-label={`Count ${count.number} earning status ledger`}
            >
              <thead>
                <tr>
                  <CountTableHeaderCell $width={100}>
                    Period start
                  </CountTableHeaderCell>
                  <CountTableHeaderCell $width={156}>
                    Period end
                  </CountTableHeaderCell>
                  <CountTableHeaderCell>Status</CountTableHeaderCell>
                  <CountTableHeaderCell $align="right" $width={70}>
                    Days
                  </CountTableHeaderCell>
                  <CountTableHeaderCell $align="right" $width={90}>
                    Credits earned
                  </CountTableHeaderCell>
                  <CountTableHeaderCell>Triggered by</CountTableHeaderCell>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ period, days: periodDays, creditsEarned }) => {
                  const isEarning = period.status === "EARNING";
                  return (
                    <PeriodRow
                      key={`${period.startDate}-${period.status}`}
                      $isEarning={isEarning}
                    >
                      <CountTableCell>
                        {formatIsoDate(period.startDate)}
                      </CountTableCell>
                      {/* TODO(OBT-56089): Same question as the Class 3 period column. */}
                      <CountTableCell>
                        {formatIsoDate(period.endDateExclusive)}
                        {period.isOngoing ? " (to date)" : ""}
                      </CountTableCell>
                      <PeriodStatusCell $isEarning={isEarning}>
                        {STATUS_LABELS[period.status]}
                      </PeriodStatusCell>
                      <CountTableCell $align="right">
                        {number(periodDays)}
                      </CountTableCell>
                      <CountTableCell $align="right">
                        {number(creditsEarned)}
                      </CountTableCell>
                      <LedgerTextCell>{period.trigger ?? NONE}</LedgerTextCell>
                    </PeriodRow>
                  );
                })}
              </tbody>
              <tfoot>
                {totals.map((line) => (
                  <LedgerTotalRow key={line.status}>
                    <CountTableCell colSpan={3}>{line.label}</CountTableCell>
                    <CountTableCell $align="right">
                      {number(line.days)}
                    </CountTableCell>
                    <CountTableCell $align="right">
                      {line.credits === null ? NONE : number(line.credits)}
                    </CountTableCell>
                    <CountTableCell />
                  </LedgerTotalRow>
                ))}
              </tfoot>
            </LedgerTable>
            <LedgerSummary>
              <span>{summary}</span>
              {daysUnaccounted === 0 ? (
                <LedgerSummaryMark>
                  <Icon
                    kind={IconSVG["Check"]}
                    width={10}
                    height={8}
                    color={palette.pine1}
                    aria-hidden="true"
                  />
                  Reconciled
                </LedgerSummaryMark>
              ) : (
                <LedgerSummaryMark $isError>
                  <Icon
                    kind={IconSVG["WarningCircle"]}
                    width={12}
                    height={12}
                    color={palette.signal.error}
                    aria-hidden="true"
                  />
                  Not reconciled · {number(Math.abs(daysUnaccounted))} days{" "}
                  {daysUnaccounted > 0 ? "unaccounted for" : "counted twice"}
                </LedgerSummaryMark>
              )}
            </LedgerSummary>
          </CountTableFrame>
        )}
      </TabSection>
    </TabSections>
  );
}
