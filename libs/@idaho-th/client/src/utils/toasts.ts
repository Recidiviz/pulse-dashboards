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

import toast from "react-hot-toast";

import {
  borderRadius,
  fontSizes,
  fontWeights,
  lineHeights,
  palette,
} from "../styles";

/**
 * Shows an error to the user, keyed by its own text. A batch of requests
 * failing the same way says it once, while a different message still gets
 * through.
 */
export function toastError(message: string): void {
  toast.error(message, { id: message });
}

/** A neutral notice, keyed by its own text like `toastError`. */
export function toastInfo(message: string): void {
  toast(message, { id: message });
}

/** Confirms a recorded decision in the app's dark success toast. */
export function toastSuccess(message: string): void {
  toast.success(message, {
    icon: null,
    style: {
      background: palette.background.strong,
      borderRadius: borderRadius[12],
      color: palette.foreground.onBrand,
      fontSize: fontSizes.bodyM,
      fontWeight: fontWeights.medium,
      lineHeight: lineHeights.bodyM,
    },
  });
}
