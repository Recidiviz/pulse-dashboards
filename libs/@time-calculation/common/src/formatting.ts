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

/**
 * Returns a resident's name as the pages show it, given names first, such as
 * "Janice Smith".
 *
 * @param fullName The resident's given names and surname.
 */
export function formatFullName(fullName: {
  givenNames: string;
  surname: string;
}): string {
  return `${fullName.givenNames} ${fullName.surname}`;
}

/**
 * Formats isoDate as MM/DD/YYYY, the way ACIS and the TCU worksheets print
 * dates, without constructing a Date so no time zone can shift the day. A
 * missing date prints as a dash.
 *
 * @param isoDate A YYYY-MM-DD string, or null when no date applies. It is
 *   undefined when a server on an older schema drops the field.
 */
export function formatIsoDate(isoDate: string | null | undefined): string {
  if (isoDate == null) return "—";
  const [year, month, day] = isoDate.split("-");
  return `${month}/${day}/${year}`;
}

/**
 * The whole days from fromIsoDate to toIsoDate, negative when toIsoDate is
 * earlier. Counted in UTC so no time zone can shift a day.
 *
 * @param fromIsoDate A YYYY-MM-DD string.
 * @param toIsoDate A YYYY-MM-DD string.
 */
export function daysBetween(fromIsoDate: string, toIsoDate: string): number {
  const utc = (isoDate: string) => {
    const [year, month, day] = isoDate.split("-").map(Number);
    return Date.UTC(year, month - 1, day);
  };
  return Math.round((utc(toIsoDate) - utc(fromIsoDate)) / 86_400_000);
}
