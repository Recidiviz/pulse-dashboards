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

import { JiiResidentAppRouterOutputs } from "~@jii/trpc-types";

export type SavedChecklistItems =
  JiiResidentAppRouterOutputs["state"]["usNe"]["getSuccessPlanCheckedItems"];

/**
 * Data from one act of checking or unchecking a Success Plan checklist item
 */
export type SuccessPlanCheck = {
  focusArea: string;
  item: string;
  checked: boolean;
};

type ChecklistItemDisplay = {
  checked: boolean;
};

/**
 * Checklist display information, grouped by focus area;
 * values are themselves maps from checklist item text to display state.
 * Not all checklist items might be included. Other items should display as unchecked.
 */
export type SuccessPlanChecklistState = Record<
  string,
  Record<string, ChecklistItemDisplay>
>;
