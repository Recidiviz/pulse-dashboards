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

import type { ReactNode } from "react";

export type SheetProps = {
  visible: boolean;
  onClose: () => void;
  /** Called once the sheet has finished animating out. */
  onDismissed?: () => void;
  /** @default true */
  showDragIndicator?: boolean;
  /**
   * Whether a swipe down or a tap outside closes the sheet
   * @default true
   */
  dismissible?: boolean;
  /**
   * Open the sheet at full height instead of sizing it to its content.
   * @default false
   */
  fullHeight?: boolean;
  className?: string;
  children: ReactNode;
};
