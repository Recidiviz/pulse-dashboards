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

import { upperFirst } from "lodash-es";

/**
 * Eligibility requirements are stored as one semicolon-separated string;
 * clients display them as a list.
 */
export function splitEligibilityRequirements(
  requirements: string | undefined,
): string[] {
  if (!requirements) return [];
  return (
    requirements
      .split(";")
      .map((s) => s.trim())
      // removes empty items, e.g. from trailing semicolons
      .filter(Boolean)
      .map(upperFirst)
  );
}
