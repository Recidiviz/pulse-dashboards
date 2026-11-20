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

import { spacing, typography } from "@recidiviz/design-system";
import { rem } from "polished";
import styled from "styled-components";

import { palette } from "~design-system";

import { reportLinkButtonStyles } from "./reportFieldControls";

const Note = styled.div`
  ${typography.Sans14}
  display: flex;
  align-items: center;
  gap: ${rem(spacing.sm)};
  color: ${palette.slate70};
`;

const RemoveButton = styled.button.attrs({ type: "button" })`
  ${reportLinkButtonStyles}
`;

/**
 * Tells the PHI that a report row has dropped out of Atlas and that what they
 * entered on it is still saved, with a button that removes the row. Sections
 * show it only in edit mode.
 *
 * @param label - Names the row for the button's accessible name, such as
 *   "Burglary §18-1401, Case # 2019-CF-0077".
 * @param onRemove - Removes the row.
 */
export function NoLongerInAtlasNote({
  label,
  onRemove,
}: {
  label: string;
  onRemove: () => void;
}) {
  return (
    <Note>
      No longer in Atlas. Your entries are saved.
      <RemoveButton aria-label={`Remove ${label}`} onClick={onRemove}>
        Remove
      </RemoveButton>
    </Note>
  );
}
