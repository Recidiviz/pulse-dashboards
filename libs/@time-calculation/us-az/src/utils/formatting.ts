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

import { UsAzEarliestRelease, UsAzReleaseStatus } from "../types";

export const RELEASE_STATUS_LABELS: Record<UsAzReleaseStatus, string> = {
  ELIGIBLE: "Eligible",
  TENTATIVE: "Tentative",
  NOT_ELIGIBLE: "Not eligible",
  CALCULATED: "Calculated",
  PROJECTED_RELEASE: "Projected release",
  RELEASED: "Released",
  PASSED: "Passed",
  NOT_APPLICABLE: "Not applicable",
};

/**
 * The release's type as the list and the info card show it, such as "STP" or
 * "STP (DPR)".
 *
 * @param release The resident's earliest release.
 */
export function formatReleaseType(release: UsAzEarliestRelease): string {
  return `${release.type}${release.isDpr ? " (DPR)" : ""}`;
}

/**
 * The ISO date days after isoDate, negative days going back. Counted in UTC
 * so no time zone can shift a day.
 *
 * @param isoDate A YYYY-MM-DD string.
 * @param days The days to add.
 */
export function addDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day) + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
}
