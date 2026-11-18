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

import { diffChars } from "diff";

export type TextEditStats = {
  charsAdded: number;
  charsRemoved: number;
  /** True when the diff timed out and the counts are only the length change. */
  isApproximate: boolean;
};

const DIFF_TIMEOUT_MS = 50;

export function getTextEditStats(before: string, after: string): TextEditStats {
  const changes = diffChars(before, after, { timeout: DIFF_TIMEOUT_MS });

  if (!changes) {
    const delta = after.length - before.length;
    return {
      charsAdded: Math.max(delta, 0),
      charsRemoved: Math.max(-delta, 0),
      isApproximate: true,
    };
  }

  let charsAdded = 0;
  let charsRemoved = 0;
  for (const change of changes) {
    if (change.added) charsAdded += change.value.length;
    else if (change.removed) charsRemoved += change.value.length;
  }
  return { charsAdded, charsRemoved, isApproximate: false };
}
