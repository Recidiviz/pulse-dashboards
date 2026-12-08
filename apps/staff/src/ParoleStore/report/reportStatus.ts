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

import { ParoleBoardReportsForResident } from "~datatypes";

type LatestReport = ParoleBoardReportsForResident["latestReport"];

/** Where a resident's PHI report stands for their docket hearing. */
export type ParoleBoardReportDocketStatus =
  | "NOT_STARTED"
  | "IN_PROGRESS"
  | "PUBLISHED";

/** What the PHI docket's Status column and filter call each status. */
export const PAROLE_BOARD_REPORT_DOCKET_STATUS_LABELS: Record<
  ParoleBoardReportDocketStatus,
  string
> = {
  NOT_STARTED: "Not Yet Started",
  IN_PROGRESS: "In Progress",
  PUBLISHED: "Published",
};

/**
 * Returns whether the resident's latest report is submitted for their docket
 * hearing, rather than for an earlier one. It is, unless the docket shows a
 * later hearing than the report's. A resident with no docket hearing keeps
 * their submitted report. The profile then shows that report read-only, and
 * the docket calls it Published.
 *
 * @param latestReport - The parent document's latestReport, or undefined when
 *   the resident has no parent document.
 * @param hearingDate - The docket hearing's date (YYYY-MM-DD), or undefined
 *   when the resident has no docket hearing.
 */
export function isReportSubmittedForHearing(
  latestReport: LatestReport | undefined,
  hearingDate: string | undefined,
): boolean {
  if (!latestReport || latestReport.status === "IN_PROGRESS") return false;
  return hearingDate === undefined || hearingDate <= latestReport.hearingDate;
}

/**
 * Returns where the resident's report stands for their docket hearing, by the
 * same rule the profile uses to choose which report to show. For example, for
 * a docket hearing on 2026-12-01:
 *
 *   no parent document, or latestReport null           NOT_STARTED
 *   IN_PROGRESS, for any hearing                        IN_PROGRESS
 *   SUBMITTED for the 2026-12-01 hearing                PUBLISHED
 *   SUBMITTED for an earlier hearing, 2026-06-01        NOT_STARTED
 *
 * A report in progress counts whatever its hearing, because the profile opens
 * it and moves it to the docket's hearing. Nothing writes ARCHIVED yet, and
 * the profile treats it like SUBMITTED, so this does too.
 *
 * @param latestReport - The parent document's latestReport, or undefined when
 *   the resident has no parent document.
 * @param hearingDate - The docket hearing's date (YYYY-MM-DD).
 */
export function reportDocketStatus(
  latestReport: LatestReport | undefined,
  hearingDate: string,
): ParoleBoardReportDocketStatus {
  if (latestReport?.status === "IN_PROGRESS") return "IN_PROGRESS";
  return isReportSubmittedForHearing(latestReport, hearingDate)
    ? "PUBLISHED"
    : "NOT_STARTED";
}
