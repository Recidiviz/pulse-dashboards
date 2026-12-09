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

import { formatIsoDate } from "~@time-calculation/common";

import { UsAzSentenceCount } from "../types";
import { precedingErcd } from "./countDerivations";
import { TabNote } from "./currentSentencesStyles";

/**
 * The line a tab shows for a count that has not begun: when it begins, and
 * the counts it follows when it has any.
 *
 * @param count The count.
 * @param parentCounts The counts it follows.
 */
export function NotStartedNote({
  count,
  parentCounts,
}: {
  count: UsAzSentenceCount;
  parentCounts: number[];
}) {
  return (
    <TabNote>
      Not started. Begins {formatIsoDate(count.beginDate)}
      {parentCounts.length > 0 && ` (${precedingErcd(parentCounts)})`}.
    </TabNote>
  );
}
