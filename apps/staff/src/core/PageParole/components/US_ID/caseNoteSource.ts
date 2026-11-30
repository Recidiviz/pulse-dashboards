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

/** Separates the note type from its contact types in a note's label. */
const NOTE_LABEL_SEPARATOR = " - ";

/**
 * Returns the label that names a case note in the case notes list and in the
 * tagged notes, such as "Supervision Notes - Face to Face, Phone", or just
 * the note type when the note has no contact type. The types are whatever
 * Idaho's source system calls them, such as "Parole Board Note" and "Face to
 * Face", so they're shown as sent, never mapped to a code.
 *
 * @param note - The note's type and contact types.
 */
export function usIdCaseNoteSource(
  note: Pick<ParoleCaseNote, "type" | "contactTypes">,
): string {
  return [note.type, note.contactTypes.join(", ")]
    .filter(Boolean)
    .join(NOTE_LABEL_SEPARATOR);
}
