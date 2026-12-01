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
import { forwardRef } from "react";
import styled, { css } from "styled-components";

import {
  Button,
  DropdownMenu,
  DropdownToggle,
  Icon,
  palette,
} from "~design-system";

// Controls that more than one report field input uses, so the fields look
// and behave alike.

/**
 * Styles for a button that reads as a link in a report field, such as the
 * month picker's "Enter Date".
 */
export const reportLinkButtonStyles = css`
  ${typography.Sans14}
  display: inline-flex;
  align-items: center;
  gap: ${rem(spacing.xs)};
  padding: 0;
  border: none;
  background: transparent;
  color: ${palette.pine4};
  cursor: pointer;
  white-space: nowrap;

  &:hover:not(:disabled) {
    color: ${palette.pine3};
  }

  &:focus-visible {
    outline: 2px solid ${palette.signal.links};
    outline-offset: 2px;
    border-radius: ${rem(4)};
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }
`;

const DateButton = styled.button.attrs({ type: "button" })`
  ${reportLinkButtonStyles}
  font-weight: 500;
`;

// react-datepicker clones customInput with the formatted value and an onClick
// that opens the picker. The button ignores the other props it passes.
type ReportDateButtonProps = {
  value?: string;
  onClick?: () => void;
  disabled?: boolean;
  label: string;
};

/**
 * The button a report date picker opens from, such as the month picker's.
 * It shows "Enter Date" until a date is picked, then the formatted date.
 */
export const ReportDateButton = forwardRef<
  HTMLButtonElement,
  ReportDateButtonProps
>(function ReportDateButton({ value, onClick, disabled, label }, ref) {
  return (
    <DateButton
      ref={ref}
      onClick={onClick}
      disabled={disabled}
      aria-label={value ? `${label}: ${value}` : `Enter ${label}`}
    >
      <span>{value || "Enter Date"}</span>
      <Icon kind="CalendarSimple" size={12} color="currentColor" />
    </DateButton>
  );
});

const ClearButton = styled.button.attrs({ type: "button" })`
  ${reportLinkButtonStyles}
  color: ${palette.slate60};
`;

/**
 * The button beside a report field's value that clears it, such as a picked
 * month or age.
 *
 * @param label - Names the field it clears for screen readers, such as
 *   "Last Use".
 * @param onClick - Clears the field.
 */
export function ReportClearButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <ClearButton aria-label={`Clear ${label}`} onClick={onClick}>
      <Icon kind="Close" size={10} color="currentColor" />
    </ClearButton>
  );
}

/** A report dropdown's toggle, which shows the picked option and a caret. */
export const ReportDropdownToggle = styled(DropdownToggle).attrs({
  showCaret: true,
})`
  gap: ${rem(spacing.md)};
  color: ${palette.pine2};
`;

/**
 * A report dropdown's menu. A long list, such as every age from 1 to 100,
 * scrolls rather than running off the page.
 */
export const ReportDropdownMenu = styled(DropdownMenu).attrs({
  alignment: "left",
})`
  width: max-content;
  max-height: ${rem(240)};
  overflow-y: auto;
`;

/**
 * A report row list's text button, such as Save or Cancel. The design-system
 * pill is roomier than the design draws these.
 */
export const ReportCompactButton = styled(Button)`
  && {
    min-width: 0;
    min-height: ${rem(32)};
    padding: ${rem(6)} ${rem(spacing.md)};
  }
`;

const AddButtonContent = styled.span`
  display: inline-flex;
  align-items: center;
  gap: ${rem(spacing.sm)};
`;

// The design's Add button has a thin plus, which the design-system icons
// don't include.
function PlusIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
      <path
        d="M6 1v10M1 6h10"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * The button below a list of report rows that adds a row, such as "Add
 * Additional Programming".
 *
 * @param label - The button's text.
 * @param onClick - Adds the row.
 * @param disabled - Whether the button is disabled, such as while a new row
 *   is open.
 */
export function ReportAddButton({
  label,
  onClick,
  disabled = false,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <ReportCompactButton kind="secondary" onClick={onClick} disabled={disabled}>
      <AddButtonContent>
        <PlusIcon />
        {label}
      </AddButtonContent>
    </ReportCompactButton>
  );
}

/** A small icon button at the end of a report row, such as Edit or Remove. */
export const ReportIconButton = styled.button.attrs({ type: "button" })`
  display: inline-flex;
  padding: ${rem(spacing.xs)};
  border: none;
  border-radius: ${rem(4)};
  background: transparent;
  color: ${palette.pine4};
  cursor: pointer;

  &:hover {
    color: ${palette.pine2};
  }

  &:focus-visible {
    outline: 2px solid ${palette.signal.links};
  }
`;

/**
 * The button at the end of a report row that removes it.
 *
 * @param label - Names the button for screen readers, such as "Remove Past
 *   Action".
 * @param onClick - Removes the row.
 */
export function ReportRemoveRowButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <ReportIconButton aria-label={label} onClick={onClick}>
      {/* The Minus glyph is half as wide as its box, so it needs a taller box
          to match the edit icon's width. */}
      <Icon kind="Minus" width={9} height={18} color="currentColor" />
    </ReportIconButton>
  );
}
