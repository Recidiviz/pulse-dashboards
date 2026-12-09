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

import {
  UsAzDisciplinaryTicket,
  UsAzEarningPeriod,
  UsAzEarningStatus,
  UsAzHearingOutcome,
  UsAzLedgerEvent,
  UsAzSentenceCount,
} from "../../types";
import { addDays } from "../../utils/formatting";

/**
 * Builds a count's earning events and earning periods for the offline
 * fixtures by walking the count's days from its begin date to the as-of
 * date, the way the Time Comp prototype does.
 */

/** A count's facts before the walk fills its events and periods. */
export type CountFacts = Omit<
  UsAzSentenceCount,
  "worksheet" | "events" | "earningPeriods"
>;

/** What the walk needs beyond the count's own fields. */
export type WalkInputs = {
  asOfDate: string;
  /** A violator's release, revocation, and return, or null. */
  violator: {
    releasedOn: string;
    revokedOn: string;
    returnedOn: string;
  } | null;
};

type HeardTicket = UsAzDisciplinaryTicket & { hearing: UsAzHearingOutcome };

/** The days a ticket's Class III sanction covers. */
type ClassIiiWindow = { start: string; end: string; ticket: HeardTicket };

/** The walk's bounds and the status of each day, or null for a count that has not begun. */
type Walk = {
  windows: ClassIiiWindow[];
  sed: string;
  ercd: string;
  /** The day after the last day walked: the ERCD of a complete count, else the as-of date. */
  end: string;
  isComplete: boolean;
  statusOn: (day: string) => UsAzEarningStatus;
  creditsPer: number;
  daysPer: number;
};

const DAY = 86_400_000;
const utc = (isoDate: string) => {
  const [y, m, d] = isoDate.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function walkOf(count: CountFacts, inputs: WalkInputs): Walk | null {
  if (count.beginDate > inputs.asOfDate) return null;
  const { SED: sed, ERCD: ercd } = count.dates;
  if (sed === null || ercd === null) return null;
  const [creditsPer, daysPer] = count.isDpr ? [3, 7] : [1, 6];
  const windows = count.tickets
    .filter((ticket): ticket is HeardTicket => ticket.hearing !== null)
    .map((ticket) => ({
      start: ticket.hearing.date,
      end: addDays(ticket.hearing.date, ticket.hearing.classIiiDays),
      ticket,
    }));
  const { violator } = inputs;
  const isComplete = !violator && ercd < inputs.asOfDate;
  const statusOn = (day: string): UsAzEarningStatus => {
    if (violator && day >= violator.releasedOn && day < violator.returnedOn) {
      return "SUPERVISION";
    }
    if (violator && day >= violator.returnedOn) return "VIOLATOR";
    return windows.some((w) => day >= w.start && day < w.end)
      ? "CLASS_III"
      : "EARNING";
  };
  return {
    windows,
    sed,
    ercd,
    end: isComplete ? ercd : inputs.asOfDate,
    isComplete,
    statusOn,
    creditsPer,
    daysPer,
  };
}

/**
 * The count's events through the as-of date, or an empty list for a count
 * that has not begun.
 *
 * @param count The count's facts, with its tickets.
 * @param isRoot Whether the count is served first.
 * @param inputs The as-of date and the violator facts.
 */
export function ledgerEvents(
  count: CountFacts,
  isRoot: boolean,
  inputs: WalkInputs,
): UsAzLedgerEvent[] {
  const walk = walkOf(count, inputs);
  if (walk === null) return [];
  const { windows, sed, ercd, end, creditsPer, daysPer, statusOn } = walk;
  const rate = creditsPer / daysPer;

  type Marker = {
    date: string;
    order: number;
    label: string;
    forfeited: number | null;
    isFinal: boolean;
  };
  const markers: Marker[] = [
    {
      date: count.beginDate,
      order: 0,
      label: isRoot
        ? `Sentence begins · sentencing date ${formatIsoDate(count.dateSentenced)} − ${count.jailCreditDays} days jail credit`
        : "Count begins · release of prior count",
      forfeited: null,
      isFinal: false,
    },
  ];
  const kinds = new Map<
    string,
    { kind: "FORFEIT" | "RESTORE"; ticket: HeardTicket }
  >();
  for (const { ticket, start, end: windowEnd } of windows) {
    const { hearing } = ticket;
    markers.push({
      date: start,
      order: 1,
      label: `Ticket ${ticket.number} · DHO: Class 3 for ${hearing.classIiiDays} days · ${hearing.forfeitedDays} days forfeited`,
      forfeited: hearing.forfeitedDays,
      isFinal: false,
    });
    kinds.set(`${start}|1`, { kind: "FORFEIT", ticket });
    markers.push({
      date: windowEnd,
      order: 2,
      label: `Ticket ${ticket.number} · Class 3 ends · earning resumes`,
      forfeited: null,
      isFinal: false,
    });
    if (ticket.restoration) {
      markers.push({
        date: ticket.restoration.date,
        order: 3,
        label: `Ticket ${ticket.number} · ${ticket.restoration.days} days restored`,
        forfeited: null,
        isFinal: false,
      });
      kinds.set(`${ticket.restoration.date}|3`, { kind: "RESTORE", ticket });
    }
  }
  const { violator } = inputs;
  if (violator) {
    markers.push(
      {
        date: violator.releasedOn,
        order: 4,
        label: "Released on CSBD to community supervision",
        forfeited: null,
        isFinal: false,
      },
      {
        date: violator.revokedOn,
        order: 5,
        label: "Community supervision revoked",
        forfeited: null,
        isFinal: false,
      },
      {
        date: violator.returnedOn,
        order: 6,
        label: "Returned to custody · violator",
        forfeited: null,
        isFinal: false,
      },
    );
  }
  markers.push({
    date: end,
    order: 9,
    label:
      violator || end === inputs.asOfDate
        ? `As of ${formatIsoDate(inputs.asOfDate)}`
        : "Count complete · ERCD",
    forfeited: null,
    isFinal: true,
  });
  const ordered = markers
    .filter((m) => m.date <= end)
    .sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);

  const heard = windows.map((w) => w.ticket.hearing);
  const netCredits = daysBetween(ercd, sed);
  const totalClassIii = heard.reduce((n, h) => n + h.classIiiDays, 0);
  const totalForfeited = heard.reduce((n, h) => n + h.forfeitedDays, 0);
  const totalRestored = count.tickets.reduce(
    (n, t) => n + (t.restoration?.days ?? 0),
    0,
  );
  const maxCredits =
    netCredits +
    Math.floor(totalClassIii * rate) +
    totalForfeited -
    totalRestored;

  let previous = count.beginDate;
  let classIiiScheduled = 0;
  let forfeitedSoFar = 0;
  let restoredSoFar = 0;
  return ordered.map((marker) => {
    let eventDays = 0;
    let classIiiDays = 0;
    let earningDays = 0;
    for (let ms = utc(previous); ms < utc(marker.date); ms += DAY) {
      const status = statusOn(iso(ms));
      eventDays += 1;
      if (status === "CLASS_III") classIiiDays += 1;
      if (status === "EARNING") earningDays += 1;
    }
    const kind = kinds.get(`${marker.date}|${marker.order}`);
    if (kind?.kind === "FORFEIT") {
      forfeitedSoFar += kind.ticket.hearing.forfeitedDays;
      classIiiScheduled += kind.ticket.hearing.classIiiDays;
    }
    if (kind?.kind === "RESTORE")
      restoredSoFar += kind.ticket.restoration?.days ?? 0;
    const creditsAfter =
      maxCredits -
      Math.floor(classIiiScheduled * rate) -
      forfeitedSoFar +
      restoredSoFar;
    const earnedReleaseDate = addDays(sed, -creditsAfter);
    const isStart = marker.order === 0;
    previous = marker.date;
    return {
      date: marker.date,
      label: marker.label,
      eventDays: isStart ? null : eventDays,
      classIiiDays: isStart ? null : classIiiDays,
      earningDays: isStart ? null : earningDays,
      creditsForfeited: marker.forfeited,
      csbdDate: addDays(earnedReleaseDate, -77),
      earnedReleaseDate,
      isFinal: marker.isFinal,
    };
  });
}

const STATUS_TRIGGERS: Record<
  Exclude<UsAzEarningStatus, "EARNING" | "CLASS_III">,
  string
> = {
  SUPERVISION: "Released on CSBD",
  VIOLATOR: "Returned to custody",
};

/**
 * The count's earning periods through the as-of date, one per run of days
 * under the same status, or an empty list for a count that has not begun.
 *
 * @param count The count's facts, with its tickets.
 * @param isRoot Whether the count is served first.
 * @param inputs The as-of date and the violator facts.
 */
export function earningPeriods(
  count: CountFacts,
  isRoot: boolean,
  inputs: WalkInputs,
): UsAzEarningPeriod[] {
  const walk = walkOf(count, inputs);
  if (walk === null) return [];
  const { windows, end, isComplete, statusOn } = walk;
  const runs: { start: string; days: number; status: UsAzEarningStatus }[] = [];
  for (let ms = utc(count.beginDate); ms < utc(end); ms += DAY) {
    const day = iso(ms);
    const status = statusOn(day);
    const last = runs[runs.length - 1];
    if (last && last.status === status) {
      last.days += 1;
    } else {
      runs.push({ start: day, days: 1, status });
    }
  }
  const ticketOn = (day: string) =>
    windows.find((w) => day >= w.start && day < w.end)?.ticket;
  const triggerOf = (index: number): string | null => {
    const { start, status } = runs[index];
    if (status === "CLASS_III") {
      const ticket = ticketOn(start);
      return ticket
        ? `${ticket.number} · ${ticket.severity.toLowerCase()} violation`
        : null;
    }
    if (status !== "EARNING") return STATUS_TRIGGERS[status];
    if (index === 0) return isRoot ? "Sentence begins" : "Count begins";
    const before = runs[index - 1];
    if (before.status !== "CLASS_III") return null;
    const ticket = ticketOn(before.start);
    return ticket ? `${ticket.number} · Class 3 ended` : null;
  };
  return runs.map((run, index) => {
    const endDateExclusive = addDays(run.start, run.days);
    return {
      startDate: run.start,
      endDateExclusive,
      status: run.status,
      trigger: triggerOf(index),
      isOngoing: !isComplete && endDateExclusive === end,
    };
  });
}
