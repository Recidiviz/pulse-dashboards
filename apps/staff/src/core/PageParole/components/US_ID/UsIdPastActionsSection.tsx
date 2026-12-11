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

import { ParoleBoardReportMode } from "../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import {
  PastActionFields,
  ResolvedPastActions,
} from "../../../../ParoleStore/report/pastActions";
import { ResolvedRow } from "../../../../ParoleStore/report/resolveSection";
import { ParoleSectionTitle } from "../ParoleCaseProfileStyles";
import { formatReportMonth } from "./report/reportMonth";
import { ReportMonthInput } from "./report/ReportMonthInput";
import { ReportRowColumn } from "./report/reportRowColumn";
import { ReportRowList } from "./report/ReportRowList";
import { ReportRowValues } from "./report/reportRowValues";
import { ReportTextInput } from "./report/ReportTextInput";
import { Removal } from "./report/useRemoveWithUndo";

export const PAST_ACTION_NOTES_LIMIT = 250;
const PAST_ACTIONS_COLUMNS: ReadonlyArray<ReportRowColumn<PastActionFields>> = [
  {
    header: "Date",
    fields: ["date"],
    width: "10rem",
    secondary: true,
    display: ({ date }) => date && formatReportMonth(date),
    input: ({ values, onChange, label, disabled }) => (
      <ReportMonthInput
        value={values.date}
        onChange={(date) => onChange({ date })}
        label={label}
        disabled={disabled}
        // A past action has already happened.
        maxDate={new Date()}
      />
    ),
  },
  {
    header: "Action",
    fields: ["notes"],
    display: ({ notes }) => notes,
    input: ({ values, onChange, label, disabled }) => (
      <ReportTextInput
        value={values.notes}
        onChange={(notes) => onChange({ notes })}
        label={label}
        maxLength={PAST_ACTION_NOTES_LIMIT}
        disabled={disabled}
      />
    ),
  },
];

/**
 *US_ID's Past action section: contains a table listing out the PHI notes for the resident's
 * Past Action events (convictions, entering custody, parole, release, etc.). As a PHI adds
 * rows to the table, they save upon confirmation in the modal.
 *
 * @param mode - EDIT or READ, usually set by the report presenter context.
 * @param pastActions - the resolved Past Action section.
 * @param onSave - callback to handle the saving logic, triggered on row addition
 *                 or modification
 * @param onRemove - callback to handle row removal, triggered when deleted from
 *                   the table
 * @param isMissing - Whether a row's field is required and empty, which read
 *   mode marks Missing.
 */
export function UsIdPastActionsSection({
  mode,
  pastActions,
  onSave,
  onRemove,
  isMissing,
}: {
  mode: ParoleBoardReportMode;
  pastActions: ResolvedPastActions;
  onSave: (
    rowId: string,
    changes: Partial<ReportRowValues<PastActionFields>>,
  ) => Promise<void>;
  onRemove: (row: ResolvedRow<PastActionFields>) => Removal;
  isMissing?: (field: keyof PastActionFields, rowId: string) => boolean;
}) {
  return (
    <>
      <ParoleSectionTitle>Past Actions</ParoleSectionTitle>
      <ReportRowList
        mode={mode}
        rows={pastActions.rows}
        columns={PAST_ACTIONS_COLUMNS}
        itemName="Past Action"
        emptyState="No past actions recorded"
        onSave={onSave}
        onRemove={onRemove}
        isMissing={isMissing}
      />
    </>
  );
}
