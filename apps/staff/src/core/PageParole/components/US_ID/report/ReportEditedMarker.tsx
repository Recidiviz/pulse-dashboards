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

import { palette, TooltipTrigger } from "~design-system";

import { ResolvedField } from "../../../../../ParoleStore/report/resolveSection";
import { formatDateLong } from "../../shared";
import { reportLinkButtonStyles } from "./reportFieldControls";

const EditedRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${rem(spacing.sm)};
`;

// Focusable, so keyboard users can open the tooltip that says what changed.
const Marker = styled.button.attrs({ type: "button" })`
  ${typography.Sans12}
  padding: ${rem(2)} ${rem(spacing.xs)};
  border: 1px solid ${palette.slate20};
  border-radius: ${rem(4)};
  background: ${palette.white};
  color: ${palette.slate70};
  cursor: default;

  &:focus-visible {
    outline: 2px solid ${palette.signal.links};
    outline-offset: 2px;
  }
`;

const RevertButton = styled.button.attrs({ type: "button" })`
  ${reportLinkButtonStyles}
  ${typography.Sans12}
`;

/**
 * Returns the Edited marker's tooltip text, which says who changed a value,
 * when, and what Atlas has now, such as "Changed by phi@example.com on
 * November 12, 2026. Atlas shows November 17, 2022." Reports store the
 * editor's email, not their name.
 *
 * @param field - The resolved field the PHI changed.
 * @param atlasText - Atlas's current value as the tooltip words it, such as
 *   a formatted date or "no sentencing date".
 */
export function editedDescription(
  field: Pick<ResolvedField<unknown>, "editedBy" | "editedAt">,
  atlasText: string,
): string {
  const editor = field.editedBy ? ` by ${field.editedBy}` : "";
  const when = field.editedAt ? ` on ${formatDateLong(field.editedAt)}` : "";
  return `Changed${editor}${when}. Atlas shows ${atlasText}.`;
}

/**
 * Marks a report value the PHI changed from Atlas's. The Edited marker's
 * tooltip says who changed it and what Atlas has now, and Revert to Atlas
 * version deletes the PHI's value so Atlas's shows again.
 *
 * @param description - The tooltip text, from editedDescription.
 * @param onRevert - Reverts the value to Atlas's.
 */
export function ReportEditedMarker({
  description,
  onRevert,
}: {
  description: string;
  onRevert: () => void;
}) {
  return (
    <EditedRow>
      <TooltipTrigger contents={description} maxWidth={260}>
        <Marker aria-label={`Edited. ${description}`}>Edited</Marker>
      </TooltipTrigger>
      <RevertButton onClick={onRevert}>Revert to Atlas version</RevertButton>
    </EditedRow>
  );
}
