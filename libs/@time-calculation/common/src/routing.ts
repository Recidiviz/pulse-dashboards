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

/**
 * The root URL segment for the Time Calculation feature. Owned here rather
 * than in the staff app's `views.ts` so that the feature's routes travel with
 * the feature; `views.ts` imports this the same way it imports `psiRootPath`
 * from `~sentencing-client`.
 */
export const timeCalculationRootPath = "timeCalculation";

export const TIME_CALCULATION_PATHS = {
  timeCalculation: `/${timeCalculationRootPath}`,
} as const;

/**
 * The route segment for one resident's page beneath the feature's root. The
 * URL carries the pseudonymized ID, never the state's own ID.
 */
export const residentRelativePath = ":pseudonymizedId";

/**
 * Returns the URL of one resident's page.
 *
 * @param pseudonymizedId The resident's pseudonymized ID.
 */
export function residentUrl(pseudonymizedId: string): string {
  return `${TIME_CALCULATION_PATHS.timeCalculation}/${pseudonymizedId}`;
}
