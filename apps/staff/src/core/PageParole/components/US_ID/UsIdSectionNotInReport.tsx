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

import { ParoleSectionTitle } from "../ParoleCaseProfileStyles";
import { MutedText } from "../shared";

/**
 * Stands in for a PHI report section that a submitted report doesn't have,
 * because the section was added to the app after the report was submitted.
 * The profile puts it in the section's card.
 *
 * @param title - The section's title.
 */
export function UsIdSectionNotInReport({ title }: { title: string }) {
  return (
    <>
      <ParoleSectionTitle>{title}</ParoleSectionTitle>
      <MutedText>
        This section wasn’t part of the report when it was published.
      </MutedText>
    </>
  );
}
