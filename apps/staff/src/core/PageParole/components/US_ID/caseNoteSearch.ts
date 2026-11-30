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

import { ParoleCaseNote } from "~datatypes";

/**
 * Whether a case note matches a keyword search: whether its text, type, or
 * contact modes contain the query, ignoring case. Those are what the list
 * shows, so a note never matches on something the PHI can't see. A blank
 * query matches every note.
 *
 * @param note - The note to check.
 * @param query - What the PHI typed in the search box.
 */
export function caseNoteMatchesQuery(
  note: Pick<ParoleCaseNote, "body" | "type" | "contactTypes">,
  query: string,
): boolean {
  const needle = query.trim().toLowerCase();
  if (needle === "") return true;
  return [note.body, note.type, ...note.contactTypes].some((text) =>
    text.toLowerCase().includes(needle),
  );
}
