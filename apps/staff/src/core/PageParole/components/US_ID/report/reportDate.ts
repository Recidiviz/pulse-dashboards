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

import { format } from "date-fns";

// Report fields that hold a day store it as YYYY-MM-DD, such as "2025-02-18".
// These helpers build dates from the year, month, and day parts. Parsing
// "2025-02-18" with new Date() would give UTC midnight, which shows as the
// previous day in US time zones.

/** Returns a YYYY-MM-DD date at local midnight. */
export function parseReportDate(date: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/** Returns the YYYY-MM-DD date that a date falls on, in local time. */
export function toReportDate(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

/** Returns a YYYY-MM-DD date as the report shows it, such as "02/18/2025". */
export function formatReportDate(date: string): string {
  return format(parseReportDate(date), "MM/dd/yyyy");
}
