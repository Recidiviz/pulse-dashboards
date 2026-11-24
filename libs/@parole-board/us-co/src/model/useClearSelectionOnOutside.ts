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

import { useEffect } from "react";

import { KEEPS_SELECTION_SELECTOR } from "~@parole-board/common";

function modalOpen() {
  return document.querySelector('[aria-modal="true"]') !== null;
}

/**
 * Clears the entry selection when the editor presses anywhere outside the
 * elements marked with KEEPS_SELECTION_PROPS, or presses Escape, while active.
 * A press or Escape while a modal is open is the modal's, so it keeps the
 * selection, as does an Escape something else already handled, such as the
 * delete confirmation closing itself.
 *
 * Clearing removes the action bar's buttons, so after an Escape that leaves
 * focus nowhere, onFocusLost runs to put focus somewhere useful. A press
 * moves focus itself, so it doesn't.
 *
 * Args:
 *   active: Whether anything is selected and a press may clear it.
 *   clear: Clears the selection.
 *   onFocusLost: Runs after an Escape clear when focus fell to the body.
 */
export function useClearSelectionOnOutside(
  active: boolean,
  clear: () => void,
  onFocusLost: () => void,
) {
  useEffect(() => {
    if (!active) return undefined;

    const onPointerDown = (event: PointerEvent) => {
      // A right click opens the context menu; only the main button deselects.
      if (event.button > 0 || modalOpen()) return;
      const { target } = event;
      if (target instanceof Element && target.closest(KEEPS_SELECTION_SELECTOR))
        return;
      clear();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || modalOpen()) {
        return;
      }
      clear();
      // The cleared action bar unmounts on the next render.
      requestAnimationFrame(() => {
        const focused = document.activeElement;
        if (!focused || focused === document.body) onFocusLost();
      });
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [active, clear, onFocusLost]);
}
