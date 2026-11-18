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

import { spacing } from "@recidiviz/design-system";
import { rem } from "polished";
import styled from "styled-components";

import { DatePicker } from "../../../../../components/DatePicker";
import { parseReportDate, toReportDate } from "./reportDate";
import { ReportClearButton, ReportDateButton } from "./reportFieldControls";

const DateInputRow = styled.div`
  display: inline-flex;
  align-items: center;
  gap: ${rem(spacing.xs)};
`;

/**
 * Lets the PHI pick a day, for a report field stored as YYYY-MM-DD. It shows
 * "Enter Date" until a day is picked, then the date, such as "02/18/2025",
 * with a button that clears it.
 *
 * @param value - The date as YYYY-MM-DD, or null when none is picked.
 * @param onChange - Receives the picked date as YYYY-MM-DD, or null when the
 *   PHI clears it.
 * @param label - Names the field for screen readers, such as "Date".
 * @param disabled - Whether the input is disabled, such as while a save is
 *   in flight.
 * @param dateFormat - How the button shows the picked date, as a date-fns
 *   pattern. Offense cards show their dates long, "MMMM d, yyyy", so a date
 *   on one matches the facts beside it.
 */
export function ReportDateInput({
  value,
  onChange,
  label,
  disabled = false,
  dateFormat = "MM/dd/yyyy",
}: {
  value: string | null;
  onChange: (date: string | null) => void;
  label: string;
  disabled?: boolean;
  dateFormat?: string;
}) {
  return (
    <DateInputRow>
      <DatePicker
        selected={value ? parseReportDate(value) : null}
        onChange={(date: Date | null) =>
          onChange(date ? toReportDate(date) : null)
        }
        dateFormat={dateFormat}
        shouldCloseOnSelect
        // The picker opens on click or Enter, not when focus lands on the
        // button, such as when Add focuses a new row's first input.
        preventOpenOnFocus
        disabled={disabled}
        customInput={<ReportDateButton label={label} />}
      />
      {value && !disabled && (
        <ReportClearButton label={label} onClick={() => onChange(null)} />
      )}
    </DateInputRow>
  );
}
