// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2025 Recidiviz, Inc.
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

import type { EmploymentHistory } from "./constants";

/**
 * Returns the employment records a report shows, most recent first by start
 * date so officer-entered and DOC-imported jobs are interleaved. Records
 * imported from DOC are left out unless showImported, the
 * SARImportEmploymentRecords variant, is on.
 */
export function visibleEmploymentHistories(
  histories: EmploymentHistory[],
  showImported: boolean,
): EmploymentHistory[] {
  return histories
    .filter((h) => showImported || !h.importedFromDOC)
    .sort(
      (a, b) =>
        (b.startDate ? new Date(b.startDate).getTime() : 0) -
        (a.startDate ? new Date(a.startDate).getTime() : 0),
    );
}
