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

export type ReviewMode = "review" | "edit";

type ReviewStateInput = {
  /** review: the note isn't approved yet. edit: it is, and was reopened with "Edit note". */
  mode: ReviewMode;
  note: string;
  noteCharacterLimit: number;
  omsName: string;
  isEdited: boolean;
  isChecked: boolean;
};

type ReviewState = {
  hint: string | null;
  canContinue: boolean;
};

/** What the review step's footer says and whether its button is enabled. */
export function getReviewState({
  mode,
  note,
  noteCharacterLimit,
  omsName,
  isEdited,
  isChecked,
}: ReviewStateInput): ReviewState {
  if (note.trim() === "") {
    return { hint: "Add the note before you continue.", canContinue: false };
  }

  const overLimit = overLimitHint(note, noteCharacterLimit, omsName);
  if (overLimit) return { hint: overLimit, canContinue: false };

  if (mode === "edit") return { hint: null, canContinue: true };

  if (!isEdited) {
    return {
      hint: "Make at least one edit to the note first.",
      canContinue: false,
    };
  }
  if (!isChecked) {
    return {
      hint: "Check the box to confirm the note is accurate.",
      canContinue: false,
    };
  }
  return { hint: `Next: ${omsName} contact details.`, canContinue: true };
}
