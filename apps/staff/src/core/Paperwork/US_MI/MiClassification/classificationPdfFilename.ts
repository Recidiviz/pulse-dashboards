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

// Characters that Windows or macOS reject in a filename.
const UNSAFE_FILENAME_CHARACTERS = /[\\/:*?"<>|]/g;

function filenameSegment(value: string): string {
  return value
    .replace(UNSAFE_FILENAME_CHARACTERS, "")
    .trim()
    .replace(/\s+/g, "-");
}

/**
 * Returns the filename for a downloaded classification PDF, in the form
 * "{LastName}_{PrisonerNumber}_{FormType}-Classification_{YYYY-MM-DD}[_DRAFT].pdf".
 *
 * For example, a Review form for Maria De La Cruz (prisoner number 123456),
 * assessed on November 13, 2026 and not yet completed, produces
 * "De-La-Cruz_123456_Review-Classification_2026-11-13_DRAFT.pdf".
 *
 * Args:
 *   lastName: The resident's surname. Spaces become hyphens so that
 *     underscores only ever separate the parts of the filename.
 *   prisonerNumber: The resident's MDOC prisoner number.
 *   formType: The kind of classification, "Initial" or "Review".
 *   date: The assessed date, formatted in the browser's local time zone.
 *   isDraft: Whether the classification is still unfinalized, which adds the
 *     "_DRAFT" suffix.
 */
export function classificationPdfFilename({
  lastName,
  prisonerNumber,
  formType,
  date,
  isDraft,
}: {
  lastName: string;
  prisonerNumber: string;
  formType: string;
  date: Date;
  isDraft: boolean;
}): string {
  const parts = [
    filenameSegment(lastName),
    filenameSegment(prisonerNumber),
    `${filenameSegment(formType)}-Classification`,
    format(date, "yyyy-MM-dd"),
  ];
  if (isDraft) parts.push("DRAFT");

  return `${parts.join("_")}.pdf`;
}
