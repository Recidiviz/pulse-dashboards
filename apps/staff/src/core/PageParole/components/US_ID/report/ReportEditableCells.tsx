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
import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import styled from "styled-components";

import { Checkbox, CheckboxGroup, palette } from "~design-system";

import { ResolvedField } from "../../../../../ParoleStore/report/resolveSection";
import { AUTOSAVE_FAILED_MESSAGE } from "./constants";
import { ReportDateInput } from "./ReportDateInput";
import { editedDescription, ReportEditedMarker } from "./ReportEditedMarker";
import { ReportMonthInput } from "./ReportMonthInput";
import { ReportSelectInput, ReportSelectOption } from "./ReportSelectInput";
import { ReportTextInput } from "./ReportTextInput";
import { useAutosavedText } from "./useAutosavedText";
import { usePickedOption } from "./usePickedOption";

/**
 * Lets a report row's text cells hand the row their pending saves, so the
 * table can save what the PHI typed before it removes the row. Otherwise a
 * save still waiting on a pause in typing could land after the removal and
 * bring the row back. A cell registers its flush and gets back a function
 * that unregisters it.
 */
export const ReportRowFlushContext = createContext<
  ((flush: () => Promise<void>) => () => void) | undefined
>(undefined);

const CellStack = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: ${rem(spacing.xs)};
`;

const ErrorText = styled.div`
  ${typography.Sans12}
  color: ${palette.signal.error};
`;

// The checkbox group pads itself for a list of options, which would push a
// lone checkbox out of line with the other cells.
const SingleCheckbox = styled(CheckboxGroup)`
  padding: ${rem(spacing.xs)} 0;
`;

const CHECKED = "checked";

/** What every editable cell in a report row takes. */
export type ReportCellProps<Value> = {
  // The cell's value as resolveSection returned it.
  field: ResolvedField<Value>;
  // Names the control for screen readers, such as the column's header.
  label: string;
  // Saves the value the PHI picked.
  onSave: (value: Value | null) => Promise<void>;
  // Deletes the PHI's value so Atlas's shows again.
  onRevert: () => Promise<void>;
  // Whether the row comes from Atlas, so a value the PHI changed carries the
  // Edited marker. A row the PHI added has no Atlas value to revert to.
  marksEdits: boolean;
  // Words Atlas's value for the Edited tooltip, such as "no date".
  describeAtlas: (value: Value | null) => string;
  // Whether a value the PHI saved counts as an edit. Every PHI value does
  // unless this says otherwise, such as a status that matches Atlas's.
  isEdited?: (field: ResolvedField<Value>) => boolean;
  // Shows below the control, such as Atlas's own wording for the value.
  children?: ReactNode;
};

/**
 * Saves the option the PHI picks in a cell and works out its Edited marker.
 * The marker hides while a pick saves, such as a revert showing Atlas's value.
 */
function usePickedCell<Value>({
  field,
  onSave,
  onRevert,
  marksEdits,
  describeAtlas,
  isEdited = () => true,
}: Omit<ReportCellProps<Value>, "label" | "children">) {
  const { shown, pick, saveFailed } = usePickedOption<Value | null>({
    value: field.value,
    onSave,
  });
  const edited =
    marksEdits &&
    field.source === "PHI" &&
    shown === field.value &&
    isEdited(field);

  const footer = (
    <>
      {edited && (
        <ReportEditedMarker
          description={editedDescription(
            field,
            describeAtlas(field.atlasValue),
          )}
          onRevert={() => pick(field.atlasValue, onRevert)}
        />
      )}
      {saveFailed && (
        <ErrorText role="alert">{AUTOSAVE_FAILED_MESSAGE}</ErrorText>
      )}
    </>
  );
  return { shown, pick, footer };
}

/**
 * A report date, as YYYY-MM-DD, which saves when the PHI picks a day.
 *
 * @param dateFormat - How the picked date shows, as a date-fns pattern, such
 *   as "MMMM d, yyyy" on an offense card. Defaults to ReportDateInput's.
 */
export function ReportDateCell({
  dateFormat,
  children,
  ...props
}: ReportCellProps<string> & { dateFormat?: string }) {
  const { shown, pick, footer } = usePickedCell(props);
  return (
    <CellStack>
      <ReportDateInput
        value={shown}
        label={props.label}
        dateFormat={dateFormat}
        onChange={(date) => pick(date)}
      />
      {children}
      {footer}
    </CellStack>
  );
}

/**
 * A report month, as YYYY-MM, such as a substance's Last Use, which saves when
 * the PHI picks a month.
 */
export function ReportMonthCell({
  children,
  ...props
}: ReportCellProps<string>) {
  const { shown, pick, footer } = usePickedCell(props);
  return (
    <CellStack>
      <ReportMonthInput
        value={shown}
        label={props.label}
        onChange={(month) => pick(month)}
      />
      {children}
      {footer}
    </CellStack>
  );
}

/**
 * A report row's choice from a list, such as a program's status or a
 * substance's Age of First Use, which saves when the PHI picks an option.
 *
 * @param options - The options, in the order the menu lists them.
 * @param placeholder - Shows before the PHI picks an option.
 */
export function ReportSelectCell<Value extends string | number>({
  options,
  placeholder,
  children,
  ...props
}: ReportCellProps<Value> & {
  options: ReadonlyArray<ReportSelectOption<Value>>;
  placeholder?: string;
}) {
  const { shown, pick, footer } = usePickedCell(props);
  return (
    <CellStack>
      <ReportSelectInput
        value={shown}
        onChange={(value) => pick(value)}
        options={options}
        label={props.label}
        placeholder={placeholder}
      />
      {children}
      {footer}
    </CellStack>
  );
}

/**
 * A report row's yes or no, such as whether a program is currently assigned,
 * which saves when the PHI checks or unchecks it. A null value shows
 * unchecked.
 */
export function ReportCheckboxCell({
  children,
  ...props
}: ReportCellProps<boolean>) {
  const { shown, pick, footer } = usePickedCell(props);
  return (
    <CellStack>
      <SingleCheckbox
        value={shown ? [CHECKED] : []}
        onChange={(values) => pick(values.includes(CHECKED))}
        ariaLabel={props.label}
      >
        <Checkbox value={CHECKED} ariaLabel={props.label} />
      </SingleCheckbox>
      {children}
      {footer}
    </CellStack>
  );
}

/**
 * A report row's one-line text, such as a program's name, which saves as the
 * PHI types. See useAutosavedText for when it saves.
 *
 * @param maxLength - The most characters the text takes.
 * @param placeholder - Shows in the empty box.
 */
export function ReportTextCell({
  field,
  label,
  onSave,
  onRevert,
  marksEdits,
  describeAtlas,
  isEdited = () => true,
  maxLength,
  placeholder,
  children,
}: ReportCellProps<string> & { maxLength: number; placeholder?: string }) {
  const { text, onChange, onFocus, onBlur, flush, saveFailed } =
    useAutosavedText({ value: field.value, onSave });
  const [revertFailed, setRevertFailed] = useState(false);

  const register = useContext(ReportRowFlushContext);
  useEffect(() => register?.(flush), [register, flush]);

  const edited = marksEdits && field.source === "PHI" && isEdited(field);
  const revert = () => {
    setRevertFailed(false);
    onRevert().catch(() => setRevertFailed(true));
  };

  return (
    <CellStack>
      <ReportTextInput
        value={text}
        onChange={onChange}
        onFocus={onFocus}
        onBlur={onBlur}
        label={label}
        maxLength={maxLength}
        rows={1}
        placeholder={placeholder}
      />
      {children}
      {edited && (
        <ReportEditedMarker
          description={editedDescription(
            field,
            describeAtlas(field.atlasValue),
          )}
          onRevert={revert}
        />
      )}
      {(saveFailed || revertFailed) && (
        <ErrorText role="alert">{AUTOSAVE_FAILED_MESSAGE}</ErrorText>
      )}
    </CellStack>
  );
}
