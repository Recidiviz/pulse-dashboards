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

import { WorkflowsBadgePill } from "../../../../BadgePill/BadgePill";
import {
  ReadOnlyCard,
  ReadOnlyCompletedBy,
  ReadOnlyHr,
  ReadOnlyLabel,
  ReadOnlyRow,
} from "./PreviewStyle";

/** The card that marks a completed classification as read only. */
export function UsMiClassificationReadOnlyCard({
  completedDate,
  completedBy,
}: {
  completedDate: string | undefined;
  completedBy: string | undefined;
}) {
  return (
    <ReadOnlyCard>
      <ReadOnlyLabel>Read Only</ReadOnlyLabel>
      <ReadOnlyHr />
      <ReadOnlyRow>
        <div>
          <ReadOnlyCompletedBy>Recidiviz</ReadOnlyCompletedBy>
          <div>
            Completed {completedDate} by{" "}
            <span className="fs-exclude">{completedBy}</span>
          </div>
        </div>
        <div>
          <WorkflowsBadgePill text="Completed" palette="GREEN" />
        </div>
      </ReadOnlyRow>
    </ReadOnlyCard>
  );
}
