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

import { DOCTreatmentHistory } from "./types";

/**
 * Returns the DOC treatment histories a report shows, most recently completed
 * first. These are the programs completed on or before the report's due date
 * (all completed programs if it has none). A locked report shows only the
 * programs the import had saved by the time it locked, so programs imported
 * later don't change it.
 */
export function getReportDOCTreatmentHistories(
  histories: DOCTreatmentHistory[],
  dueDate: Date | null | undefined,
  lockedAt: Date | null | undefined,
): DOCTreatmentHistory[] {
  return histories
    .filter(
      (history) =>
        history.completedOn &&
        (!dueDate || new Date(history.completedOn) <= new Date(dueDate)) &&
        (!lockedAt || new Date(history.createdAt) <= new Date(lockedAt)),
    )
    .sort(
      (a, b) =>
        new Date(b.completedOn as Date).getTime() -
        new Date(a.completedOn as Date).getTime(),
    );
}

/**
 * Returns DOC program categories with the most programs first, so tall
 * category columns share a row with other tall ones. Categories with the same
 * count keep their order. The builder page, the Summary page and the PDF all
 * use this order.
 */
export function sortCategoriesByProgramCount<C>(
  entries: [C, DOCTreatmentHistory[]][],
): [C, DOCTreatmentHistory[]][] {
  return [...entries].sort((a, b) => b[1].length - a[1].length);
}
