// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2024 Recidiviz, Inc.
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

import moment from "moment";

import { isSARArchived, isSARReopened } from "~@sentencing/trpc-types";

import {
  ARCHIVED_STATUS,
  CANCELLED_STATUS,
  REOPENED_STATUS,
} from "./constants";
import {
  CaseListTableCase,
  CaseStatusToDisplay,
  RecommendationStatusFilter,
} from "./types";

export const isBeforeDueDate = (dueDate: Date | null, offset?: number) => {
  if (!dueDate) return;

  return (
    moment().utc() <
    moment(dueDate)
      .utc()
      .add(offset ?? 1, "day")
  );
};

export const isBeforeDueDateWithExtraDayOffset = (dueDate: Date | null) => {
  if (!dueDate) return;
  /**
   * This due date offset will allow PSI an extra day to access their due cases within
   * the Active status filter before they get archived
   * @example a case that's due on 5/15/2025 should be archived on 5/17/2025
   */
  return isBeforeDueDate(dueDate, 2);
};

// PSI: archived when dueDate has passed (with extra day grace period).
export const isPSICaseArchived = (psiCase: {
  dueDate?: Date | null;
}): boolean =>
  !!psiCase.dueDate && !isBeforeDueDateWithExtraDayOffset(psiCase.dueDate);

// The status a dashboard row shows and is filtered by. A cancelled PSI case is
// Cancelled, then an archived row is Archived, then a SAR the officer reopened
// to edit is Reopened; any other row shows its own status. Only PSI rows
// (StaffCase) have isCancelled, and only SAR rows (StaffSAR) have
// isManuallyUnlocked.
export const getRowDisplayStatus = (
  row: CaseListTableCase,
  isSAR: boolean,
): RecommendationStatusFilter => {
  const checkArchived = isSAR ? isSARArchived : isPSICaseArchived;
  if ("isCancelled" in row && row.isCancelled) return CANCELLED_STATUS;
  if (checkArchived(row)) return ARCHIVED_STATUS;
  if ("isManuallyUnlocked" in row && isSARReopened(row)) {
    return REOPENED_STATUS;
  }
  return CaseStatusToDisplay[row.status];
};
