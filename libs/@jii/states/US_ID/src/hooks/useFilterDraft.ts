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

import { useState } from "react";

import { EMPTY_FILTER_SELECTION } from "../components/Reentry/Resources/constants";
import {
  countSelectedOptions,
  hasFilterSelectionChanged,
  toggleFilterOption,
} from "../components/Reentry/Resources/filterUtils";
import {
  FilterKey,
  FilterSelection,
} from "../components/Reentry/Resources/types";

/**
 * The filter sheet's selection before Apply. It starts from the applied
 * selection each time the sheet opens, and Cancel discards it.
 */
export function useFilterDraft(appliedSelection: FilterSelection) {
  const [draft, setDraft] = useState(appliedSelection);

  return {
    draft,
    draftCount: countSelectedOptions(draft),
    hasChanges: hasFilterSelectionChanged(appliedSelection, draft),
    isSelected: (filterKey: FilterKey, id: string) =>
      draft[filterKey].includes(id),
    toggle: (filterKey: FilterKey, id: string) =>
      setDraft(toggleFilterOption(draft, filterKey, id)),
    clearAll: () => setDraft(EMPTY_FILTER_SELECTION),
  };
}
