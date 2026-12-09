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

import { UsAzDateKey, UsAzHistoryEntry } from "../../types";

/**
 * Each offline resident's recalculation history, newest first, telling the
 * same story as their tickets, restorations, custody changes, and violator
 * return. The dates each entry moved are the resident's own ruling dates,
 * walked back from the dates the fixture holds today.
 */

/** A change line: the date before, the date after, and the days between. */
function moved(key: UsAzDateKey, before: string, after: string): string {
  const days = daysBetween(before, after);
  return `${key}: ${formatIsoDate(before)} → ${formatIsoDate(after)} (${
    days > 0 ? "+" : "−"
  }${Math.abs(days)} days)`;
}

/** A change line for a date the entry set for the first time. */
function set(key: UsAzDateKey, date: string): string {
  return `${key} set: ${formatIsoDate(date)}`;
}

export const reyesHistory: UsAzHistoryEntry[] = [
  {
    date: "2026-10-21",
    kind: "ELIGIBILITY",
    summary:
      "Mandatory literacy met 10/21/2026 · custody Close → Medium 10/19/2026",
    changes: [
      "CSBD: Not eligible → 03/10/2030",
      "STP: Not eligible → 12/10/2029 (tentative)",
    ],
    actor: null,
  },
  {
    date: "2026-10-01",
    kind: "CREDITS",
    summary: "20 days restored · ticket 26-003105",
    changes: [
      moved("ERCD", "2030-06-15", "2030-05-26"),
      moved("CSED", "2031-01-10", "2030-12-21"),
      moved("SED", "2031-01-09", "2030-12-20"),
    ],
    actor: "C. Fixture",
  },
  {
    date: "2026-07-28",
    kind: "DISCIPLINE",
    summary: "Ticket 26-003105 · Class 3 for 60 days · 20 days forfeited",
    changes: [
      moved("ERCD", "2030-05-16", "2030-06-15"),
      moved("CSED", "2030-12-11", "2031-01-10"),
      moved("SED", "2030-12-10", "2031-01-09"),
    ],
    actor: "B. Sample",
  },
  {
    date: "2025-01-22",
    kind: "DISCIPLINE",
    summary: "Ticket 25-000417 · Class 3 for 180 days · 15 days forfeited",
    changes: [
      moved("ERCD", "2030-04-01", "2030-05-16"),
      moved("CSED", "2030-10-27", "2030-12-11"),
      moved("SED", "2030-10-26", "2030-12-10"),
    ],
    actor: "B. Sample",
  },
  {
    date: "2022-12-02",
    kind: "SENTENCE",
    summary:
      "Intake audit approved · Counts 1–2, Count 2 consecutive to Count 1",
    changes: [
      set("ERCD", "2030-04-01"),
      set("CSED", "2030-10-27"),
      set("SED", "2030-10-26"),
    ],
    actor: "A. Tester",
  },
];

export const carrilloHistory: UsAzHistoryEntry[] = [
  {
    date: "2026-10-23",
    kind: "COURT_DOCUMENT",
    summary: "Sentencing order verified · Count 1 jail credits 74 → 47",
    changes: [
      moved("SED", "2034-01-26", "2034-02-22"),
      moved("ERCD", "2033-11-09", "2033-12-06"),
      moved("CSBD", "2033-08-24", "2033-09-20"),
      moved("STP", "2033-05-26", "2033-06-22"),
      moved("CSED", "2034-01-26", "2034-02-22"),
    ],
    actor: "E. Placeholder",
  },
  {
    date: "2026-10-13",
    kind: "SENTENCE",
    summary: "Counts 1–3 entered at intake from initial court documents",
    changes: [
      set("SED", "2034-01-26"),
      set("ERCD", "2033-11-09"),
      set("CSED", "2034-01-26"),
    ],
    actor: "G. Testuser",
  },
];

export const yazzieHistory: UsAzHistoryEntry[] = [
  {
    date: "2026-10-22",
    kind: "CREDITS",
    summary: "30 days restored · ticket 24-006230",
    changes: [
      moved("STP", "2027-05-01", "2027-04-01"),
      moved("CSBD", "2027-07-30", "2027-06-30"),
      moved("ERCD", "2027-10-15", "2027-09-15"),
      moved("CSED", "2028-07-02", "2028-06-02"),
    ],
    actor: "C. Fixture",
  },
  {
    date: "2024-03-09",
    kind: "DISCIPLINE",
    summary: "Ticket 24-006230 · Class 3 for 30 days · 30 days forfeited",
    changes: [
      moved("STP", "2027-03-27", "2027-05-01"),
      moved("CSBD", "2027-06-25", "2027-07-30"),
      moved("ERCD", "2027-09-10", "2027-10-15"),
      moved("CSED", "2028-05-28", "2028-07-02"),
    ],
    actor: "B. Sample",
  },
  {
    date: "2023-08-02",
    kind: "SENTENCE",
    summary: "Intake audit approved · Count 1",
    changes: [
      set("SED", "2028-05-27"),
      set("ERCD", "2027-09-10"),
      set("CSED", "2028-05-28"),
    ],
    actor: "A. Tester",
  },
];

export const ruelasHistory: UsAzHistoryEntry[] = [
  {
    date: "2026-03-03",
    kind: "DISCIPLINE",
    summary: "Ticket 26-001954 · Class 3 for 90 days · 30 days forfeited",
    changes: [
      moved("STP", "2028-11-25", "2029-01-09"),
      moved("CSBD", "2029-02-23", "2029-04-09"),
      moved("ERCD", "2029-05-11", "2029-06-25"),
      moved("CSED", "2030-01-27", "2030-03-13"),
    ],
    actor: "F. Mockdata",
  },
  {
    date: "2025-08-19",
    kind: "DISCIPLINE",
    summary: "Ticket 25-008812 · Class 3 for 30 days · 10 days forfeited",
    changes: [
      moved("STP", "2028-11-10", "2028-11-25"),
      moved("CSBD", "2029-02-08", "2029-02-23"),
      moved("ERCD", "2029-04-26", "2029-05-11"),
      moved("CSED", "2030-01-12", "2030-01-27"),
    ],
    actor: "B. Sample",
  },
  {
    date: "2025-04-02",
    kind: "SENTENCE",
    summary: "Intake audit approved · Count 1",
    changes: [
      set("SED", "2030-01-11"),
      set("ERCD", "2029-04-26"),
      set("CSED", "2030-01-12"),
    ],
    actor: "A. Tester",
  },
];

export const hollowayHistory: UsAzHistoryEntry[] = [
  {
    date: "2026-09-10",
    kind: "VIOLATOR",
    summary: "Returned to custody · community supervision revoked 09/02/2026",
    changes: ["Projected release: CSBD (released 02/04/2026) → SED 03/01/2027"],
    actor: "D. Example",
  },
  {
    date: "2026-02-04",
    kind: "RELEASE",
    summary: "Released on CSBD to community supervision",
    changes: ["Released 02/04/2026 · CSED 03/01/2027"],
    actor: null,
  },
  {
    date: "2021-04-12",
    kind: "SENTENCE",
    summary: "Intake audit approved · Count 1",
    changes: [
      set("SED", "2027-03-01"),
      set("ERCD", "2026-04-22"),
      set("CSED", "2027-03-01"),
    ],
    actor: "A. Tester",
  },
];

export const delgadoHistory: UsAzHistoryEntry[] = [
  {
    date: "2026-11-05",
    kind: "ELIGIBILITY",
    summary: "DPR qualified · single possession count, criminal history passes",
    changes: [
      "ERCD: 06/29/2028 → 02/07/2028 (DPR)",
      "CSBD: 04/13/2028 → 11/22/2027",
      "STP: 01/14/2028 → 08/24/2027",
      "CSED: 11/06/2028 → 06/16/2028",
    ],
    actor: null,
  },
  {
    date: "2026-07-01",
    kind: "SENTENCE",
    summary: "Intake audit approved · Count 1",
    changes: [
      set("SED", "2028-11-06"),
      set("ERCD", "2028-06-29"),
      set("CSED", "2028-11-06"),
    ],
    actor: "A. Tester",
  },
];
