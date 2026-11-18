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

import { ParoleBoardReportMode } from "../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import { ResolvedField } from "../../../../ParoleStore/report/resolveSection";
import {
  ParoleFactLabel,
  ParoleSmallFactValue,
} from "../ParoleCaseProfileStyles";
import { formatDateLong } from "../shared";
import {
  AUTOSAVE_FAILED_MESSAGE,
  MISSING_VALUE_TEXT,
} from "./report/constants";
import { ReportDateInput } from "./report/ReportDateInput";
import { reportLinkButtonStyles } from "./report/reportFieldControls";
import { usePickedOption } from "./report/usePickedOption";

const LABEL = "Sentencing Date";

const EditedRow = styled.div`
  display: flex;
  align-items: center;
  gap: ${rem(spacing.sm)};
`;

// Focusable, so keyboard users can open the tooltip that says what changed.
const EditedMarker = styled.button.attrs({ type: "button" })`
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

const ErrorText = styled.div`
  ${typography.Sans12}
  color: ${palette.signal.error};
`;

/**
 * Says who corrected the date, when, and what Atlas has now, for the Edited
 * marker's tooltip. Reports store the editor's email, not their name.
 */
function editedDescription(field: ResolvedField<string>): string {
  const editor = field.editedBy ? ` by ${field.editedBy}` : "";
  const when = field.editedAt ? ` on ${formatDateLong(field.editedAt)}` : "";
  const atlas = field.atlasValue
    ? formatDateLong(field.atlasValue)
    : "no sentencing date";
  return `Changed${editor}${when}. Atlas shows ${atlas}.`;
}

/**
 * An instant offense's Sentencing Date fact in the PHI report. It shows Atlas's
 * date until the PHI picks one, and the PHI's date after that, even if Atlas
 * changes its own. A date the PHI changed carries an Edited marker, whose
 * tooltip gives Atlas's current date, and a Revert to Atlas action. Clearing
 * the date is different from reverting it: a cleared date stays empty, while
 * a reverted one shows Atlas's date again.
 *
 * In read mode it shows the date as plain text, with no marker or actions.
 *
 * @param mode - EDIT or READ.
 * @param field - The offense's resolved sentencing date.
 * @param onSave - Saves the date the PHI picked, or null when they cleared it.
 * @param onRevert - Deletes the PHI's date so Atlas's shows again.
 */
export function UsIdSentencingDate({
  mode,
  field,
  onSave,
  onRevert,
}: {
  mode: ParoleBoardReportMode;
  field: ResolvedField<string>;
  onSave: (value: string | null) => Promise<void>;
  onRevert: () => Promise<void>;
}) {
  // Null is a value here: a cleared date.
  const { shown, pick, saveFailed } = usePickedOption<string | null>({
    value: field.value,
    onSave,
  });

  if (mode === "READ") {
    return (
      <>
        <ParoleFactLabel>{LABEL}</ParoleFactLabel>
        <ParoleSmallFactValue>
          {field.value ? formatDateLong(field.value) : MISSING_VALUE_TEXT}
        </ParoleSmallFactValue>
      </>
    );
  }

  // Hidden while a different value saves, such as a revert showing Atlas's.
  const isEdited = field.source === "PHI" && shown === field.value;
  const description = editedDescription(field);

  return (
    <>
      <ParoleFactLabel>{LABEL}</ParoleFactLabel>
      <ReportDateInput
        value={shown}
        label={LABEL}
        dateFormat="MMMM d, yyyy"
        onChange={(value) => pick(value)}
      />
      {isEdited && (
        <EditedRow>
          <TooltipTrigger contents={description} maxWidth={260}>
            <EditedMarker aria-label={`Edited. ${description}`}>
              Edited
            </EditedMarker>
          </TooltipTrigger>
          <RevertButton onClick={() => pick(field.atlasValue, onRevert)}>
            Revert to Atlas
          </RevertButton>
        </EditedRow>
      )}
      {saveFailed && (
        <ErrorText role="alert">{AUTOSAVE_FAILED_MESSAGE}</ErrorText>
      )}
    </>
  );
}
