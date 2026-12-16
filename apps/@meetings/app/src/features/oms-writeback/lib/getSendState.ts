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

import { overLimitHint } from "./noteOverLimit";

type SendStateInput = {
  note: string;
  noteCharacterLimit: number;
  omsName: string;
  /** From getMissingFields, e.g. ["a contact code", "note type"]. */
  missingFields: string[];
};

type SendState = {
  hint: string;
  canSend: boolean;
};

/** What the send step's footer says and whether Send is enabled. */
export function getSendState({
  note,
  noteCharacterLimit,
  omsName,
  missingFields,
}: SendStateInput): SendState {
  if (note.trim() === "") {
    return { hint: "Add the note before you send it.", canSend: false };
  }

  const overLimit = overLimitHint(note, noteCharacterLimit, omsName);
  if (overLimit) return { hint: overLimit, canSend: false };

  if (missingFields.length > 0) {
    return {
      hint: `Still needed: ${missingFields.join(", ")}.`,
      canSend: false,
    };
  }

  return {
    hint: `Ready to send. This adds a contact note to ${omsName}.`,
    canSend: true,
  };
}
