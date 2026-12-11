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

import styled from "styled-components";

import {
  DatePicker,
  MonthYearHeader,
} from "../../../../../components/DatePicker";
import { ReportDateButton } from "./reportFieldControls";
import { parseReportMonth, toReportMonth } from "./reportMonth";

const MonthInputBox = styled.div`
  display: inline-flex;
  align-items: center;
`;

/**
 * Lets the PHI pick a month and year, for a report field stored as YYYY-MM.
 * It shows "Enter Date" until a month is picked, then the month, such as
 * "Mar 2015". Once picked, the month can change but not go back to empty.
 *
 * @param value - The month as YYYY-MM, or null when none is picked.
 * @param onChange - Receives the picked month as YYYY-MM.
 * @param label - Names the field for screen readers, such as "Date".
 * @param disabled - Whether the input is disabled, such as while a save is
 *   in flight.
 * @param maxDate - The latest month the PHI can pick is the one this date
 *   falls in, such as today for something that has already happened. Omit it
 *   to allow any month.
 */
export function ReportMonthInput({
  value,
  onChange,
  label,
  disabled = false,
  maxDate,
}: {
  value: string | null;
  onChange: (month: string) => void;
  label: string;
  disabled?: boolean;
  maxDate?: Date;
}) {
  return (
    <MonthInputBox>
      <DatePicker
        selected={value ? parseReportMonth(value) : null}
        onChange={(date: Date | null) => {
          if (date) onChange(toReportMonth(date));
        }}
        showMonthYearPicker
        dateFormat="MMM yyyy"
        maxDate={maxDate}
        shouldCloseOnSelect
        // The picker opens on click or Enter, not when focus lands on the
        // button, such as when Add focuses a new row's first input.
        preventOpenOnFocus
        disabled={disabled}
        renderCustomHeader={(headerProps) => (
          <MonthYearHeader {...headerProps} />
        )}
        customInput={<ReportDateButton label={label} />}
      />
    </MonthInputBox>
  );
}
