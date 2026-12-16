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

import { useCallback, useRef } from "react";

import { useRootStore } from "../../components/StoreProvider";
import { Opportunity } from "../../WorkflowsStore";

/**
 * Returns a callback that sends an opportunity's surfaced in list event once
 * per list view, and again only when its tab or the selected caseloads change.
 * CaseloadTable calls it during every render.
 */
export function useTrackListViewedOnce(): (opportunity: Opportunity) => void {
  const {
    workflowsStore: { searchStore },
  } = useRootStore();
  const tracked = useRef(new Set<string>());

  return useCallback(
    (opportunity: Opportunity) => {
      const key = [
        opportunity.type,
        opportunity.selectId,
        opportunity.tabTitle(),
        searchStore.selectedSearchIds.join(","),
      ].join("|");
      if (tracked.current.has(key)) return;
      tracked.current.add(key);
      opportunity.trackListViewed();
    },
    [searchStore],
  );
}
