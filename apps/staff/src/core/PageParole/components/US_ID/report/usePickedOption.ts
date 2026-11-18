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

import { useRef, useState } from "react";

/**
 * Saves the option the PHI picks for a report field, such as the Summary's
 * 4th Amendment Waiver answer, and returns the option to show. That's the
 * latest pick while its save is in flight, even if an earlier pick's save
 * finishes first, and otherwise the saved value. saveFailed turns on if the
 * latest pick's save fails, and picking again tries again.
 *
 * pick takes an optional write to run in place of onSave, for an action that
 * saves differently but should show a value while it does, such as Revert to
 * Atlas, which deletes the PHI's value and shows Atlas's.
 *
 * @param value - The field's saved option, or null when none is picked.
 * @param onSave - Saves the option the PHI picked.
 */
export function usePickedOption<Value>({
  value,
  onSave,
}: {
  value: Value | null;
  onSave: (value: Value) => Promise<void>;
}): {
  shown: Value | null;
  pick: (picked: Value, write?: () => Promise<void>) => Promise<void>;
  saveFailed: boolean;
} {
  // Wrapped, so a falsy option still counts as a pending pick.
  const [pending, setPending] = useState<{ value: Value }>();
  const [saveFailed, setSaveFailed] = useState(false);
  // Numbers each pick, so only the latest pick's save clears the pending
  // option or shows an error.
  const latestPick = useRef(0);

  const pick = async (
    picked: Value,
    write: () => Promise<void> = () => onSave(picked),
  ) => {
    latestPick.current += 1;
    const thisPick = latestPick.current;
    setPending({ value: picked });
    setSaveFailed(false);
    try {
      await write();
    } catch {
      if (thisPick === latestPick.current) setSaveFailed(true);
    } finally {
      if (thisPick === latestPick.current) setPending(undefined);
    }
  };

  return { shown: pending ? pending.value : value, pick, saveFailed };
}
