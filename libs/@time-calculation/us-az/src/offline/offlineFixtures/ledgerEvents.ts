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

import { UsAzLedgerEvent, UsAzSentenceCount } from "../../types";

/**
 * Builds a count's earning events for the offline fixtures by walking the
 * count's days from its begin date to the as-of date, the way the Time Comp
 * prototype does.
 */

/** A disciplinary ticket the walk needs. */
export type LedgerTicket = {
  number: string;
  /** The ISO date of the DHO hearing, when the Class III period starts. */
  hearingDate: string;
  classIiiDays: number;
  forfeitedDays: number;
  /** The restored days and the ISO date of the restoration, or null. */
  restoration: { days: number; date: string } | null;
};

type LedgerInputs = {
  asOfDate: string;
  tickets: LedgerTicket[];
  /** A violator's release, revocation, and return, or null. */
  violator: {
    releasedOn: string;
    revokedOn: string;
    returnedOn: string;
  } | null;
};

const DAY = 86_400_000;
const utc = (isoDate: string) => {
  const [y, m, d] = isoDate.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const addDays = (isoDate: string, days: number) =>
  iso(utc(isoDate) + days * DAY);

type Standing = "EARNING" | "CLASS_III" | "SUPERVISION" | "VIOLATOR";

/**
 * The count's events through the as-of date, or an empty list for a count
 * that has not begun.
 *
 * @param count The count, without its events.
 * @param isRoot Whether the count is served first.
 * @param inputs The as-of date, the tickets, and the violator facts.
 */
export function ledgerEvents(
  count: Omit<UsAzSentenceCount, "worksheet" | "events">,
  isRoot: boolean,
  inputs: LedgerInputs,
): UsAzLedgerEvent[] {
  if (count.beginDate > inputs.asOfDate) return [];
  const sed = count.dates.SED;
  const ercd = count.dates.ERCD;
  if (sed === null || ercd === null) return [];
  const [creditsPer, daysPer] = count.isDpr ? [3, 7] : [1, 6];
  const rate = creditsPer / daysPer;
  const windows = inputs.tickets.map((ticket) => ({
    start: ticket.hearingDate,
    end: addDays(ticket.hearingDate, ticket.classIiiDays),
    ticket,
  }));
  const violator = inputs.violator;
  const isComplete = !violator && ercd < inputs.asOfDate;
  const end = isComplete ? ercd : inputs.asOfDate;
  const standingOn = (day: string): Standing => {
    if (violator && day >= violator.releasedOn && day < violator.returnedOn) {
      return "SUPERVISION";
    }
    if (violator && day >= violator.returnedOn) return "VIOLATOR";
    return windows.some((w) => day >= w.start && day < w.end)
      ? "CLASS_III"
      : "EARNING";
  };

  type Marker = {
    date: string;
    order: number;
    label: string;
    forfeited: number | null;
    isFinal: boolean;
    classIiiScheduled: number;
    forfeitedSoFar: number;
    restoredSoFar: number;
  };
  const markers: Omit<
    Marker,
    "classIiiScheduled" | "forfeitedSoFar" | "restoredSoFar"
  >[] = [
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
    { kind: "START" | "FORFEIT" | "RESTORE"; ticket: LedgerTicket }
  >();
  for (const { ticket, start, end: windowEnd } of windows) {
    markers.push({
      date: start,
      order: 1,
      label: `Ticket ${ticket.number} · DHO: Class 3 for ${ticket.classIiiDays} days · ${ticket.forfeitedDays} days forfeited`,
      forfeited: ticket.forfeitedDays,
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

  const netCredits = daysBetween(ercd, sed);
  const totalClassIii = inputs.tickets.reduce((n, t) => n + t.classIiiDays, 0);
  const totalForfeited = inputs.tickets.reduce(
    (n, t) => n + t.forfeitedDays,
    0,
  );
  const totalRestored = inputs.tickets.reduce(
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
      const standing = standingOn(iso(ms));
      eventDays += 1;
      if (standing === "CLASS_III") classIiiDays += 1;
      if (standing === "EARNING") earningDays += 1;
    }
    const kind = kinds.get(`${marker.date}|${marker.order}`);
    if (kind?.kind === "FORFEIT") {
      forfeitedSoFar += kind.ticket.forfeitedDays;
      classIiiScheduled += kind.ticket.classIiiDays;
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
