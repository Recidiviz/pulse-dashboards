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

import type { ResidentFacility } from "~@meetings/app/shared/api";

/**
 * Which facilities the residents list is limited to. `null` means every
 * facility, including any that appear after the selection was made; an empty
 * array means the user unchecked them all.
 */
export type FacilitySelection = string[] | null;

export type FacilityFilter = {
  options: ResidentFacility[];
  selection: FacilitySelection;
  onChange: (selection: FacilitySelection) => void;
};

export function toggleFacility(
  selection: FacilitySelection,
  facilityId: string,
  allFacilityIds: string[],
): FacilitySelection {
  const current = selection ?? allFacilityIds;
  const next = current.includes(facilityId)
    ? current.filter((id) => id !== facilityId)
    : [...current, facilityId];
  return allFacilityIds.every((id) => next.includes(id)) ? null : next;
}

export function facilitySelectionLabel(selection: FacilitySelection): string {
  if (selection === null) return "All facilities";
  if (selection.length === 0) return "No facilities";
  if (selection.length === 1) return selection[0];
  return `${selection.length} facilities`;
}
