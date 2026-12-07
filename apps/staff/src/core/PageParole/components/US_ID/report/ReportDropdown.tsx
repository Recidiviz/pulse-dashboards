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

import { Dropdown, DropdownMenuItem, palette } from "~design-system";

import { ParoleBoardReportMode } from "../../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import { AUTOSAVE_FAILED_MESSAGE, MISSING_VALUE_TEXT } from "./constants";
import {
  ReportDropdownMenu,
  ReportDropdownToggle,
} from "./reportFieldControls";
import { ReportMissingValue } from "./ReportMissingValue";
import { usePickedOption } from "./usePickedOption";

const Field = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: ${rem(spacing.xs)};
`;

const ReadValue = styled.div`
  ${typography.Sans14}
  color: ${palette.pine1};
`;

const ErrorText = styled.div`
  ${typography.Sans12}
  color: ${palette.signal.error};
`;

export type ReportDropdownOption<Value extends string> = {
  value: Value;
  label: string;
};

/**
 * A report field where the PHI picks one option from a list, such as the
 * Summary's 4th Amendment Waiver answer. Picking an option saves it. The
 * toggle shows the latest picked option while its save is in flight, even
 * if an earlier pick's save finishes first, and an error if the latest save
 * fails, in which case picking again tries again.
 *
 * In read mode it shows the picked option's label as plain text, or Missing
 * for a required field with no option picked.
 *
 * @param mode - EDIT or READ. The report presenter picks it.
 * @param label - Names the field for screen readers, such as "4th Amendment
 *   Waiver".
 * @param options - The options, in the order the menu lists them.
 * @param value - The saved option, or null when the PHI hasn't picked one.
 * @param onSave - Saves the option the PHI picked.
 * @param placeholder - Shows on the toggle before the PHI picks an option.
 * @param missing - Whether the field is required and unanswered, which read
 *   mode marks Missing.
 */
export function ReportDropdown<Value extends string>({
  mode,
  label,
  options,
  value,
  onSave,
  placeholder = "Select",
  missing = false,
}: {
  mode: ParoleBoardReportMode;
  label: string;
  options: Array<ReportDropdownOption<Value>>;
  value: Value | null;
  onSave: (value: Value) => Promise<void>;
  placeholder?: string;
  missing?: boolean;
}) {
  const { shown, pick, saveFailed } = usePickedOption({ value, onSave });
  const shownLabel = options.find((option) => option.value === shown)?.label;

  if (mode === "READ") {
    if (missing) return <ReportMissingValue />;
    return <ReadValue>{shownLabel ?? MISSING_VALUE_TEXT}</ReadValue>;
  }

  return (
    <Field>
      <Dropdown>
        <ReportDropdownToggle
          aria-label={`${label}: ${shownLabel ?? placeholder}`}
        >
          {shownLabel ?? placeholder}
        </ReportDropdownToggle>
        <ReportDropdownMenu ariaLabel={label}>
          {options.map((option) => (
            <DropdownMenuItem
              key={option.value}
              onClick={() => pick(option.value)}
            >
              {option.label}
            </DropdownMenuItem>
          ))}
        </ReportDropdownMenu>
      </Dropdown>
      {saveFailed && (
        <ErrorText role="alert">{AUTOSAVE_FAILED_MESSAGE}</ErrorText>
      )}
    </Field>
  );
}
