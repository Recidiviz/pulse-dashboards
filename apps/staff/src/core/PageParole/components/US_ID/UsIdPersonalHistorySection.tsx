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

import { mapValues } from "lodash";

import { ParoleBoardReportMode } from "../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import {
  blankSubstanceUseRow,
  PersonalHistoryFields,
  ResolvedPersonalHistory,
  SubstanceUseFields,
} from "../../../../ParoleStore/report/personalHistory";
import { IsMissing } from "../../../../ParoleStore/report/requiredFields";
import { ResolvedRow } from "../../../../ParoleStore/report/resolveSection";
import {
  ParoleSectionTitle,
  ParoleSubsection,
  ParoleSubsectionTitle,
} from "../ParoleCaseProfileStyles";
import {
  ReportMonthCell,
  ReportSelectCell,
  ReportTextCell,
} from "./report/ReportEditableCells";
import {
  ReportEditableColumn,
  ReportEditableTable,
} from "./report/ReportEditableTable";
import { formatReportMonth } from "./report/reportMonth";
import { ReportRowValues } from "./report/reportRowValues";
import { ReportTextBox, ReportTextBoxes } from "./report/ReportTextBoxes";
import { Removal } from "./report/useRemoveWithUndo";

type Field = keyof PersonalHistoryFields;

// The data sheet's labels and character limits, in the order the design shows
// the boxes.
export const PERSONAL_HISTORY_BOXES: ReadonlyArray<ReportTextBox<Field>> = [
  {
    field: "socialHistory",
    label: "Social History/Early Life",
    maxLength: 2500,
  },
  { field: "relationships", label: "Relationships/Children", maxLength: 1500 },
  { field: "education", label: "Education Background", maxLength: 1000 },
  { field: "occupation", label: "Occupational Background", maxLength: 1000 },
  { field: "military", label: "Military Background", maxLength: 500 },
];

// Ends the section, after the substance use rows.
export const RESIDENT_COMMENTS_BOX: ReportTextBox<Field> = {
  field: "residentComments",
  label: "Resident's Comments",
  maxLength: 1500,
};

// The data sheet's limit for the Substance and Heaviest Use columns.
export const SUBSTANCE_USE_TEXT_MAX_LENGTH = 100;

// Ages 1 to 100, as the Missouri SAR Builder offers for its drug history.
const AGE_OPTIONS = Array.from({ length: 100 }, (_, index) => ({
  value: index + 1,
  label: String(index + 1),
}));

// Every substance row is one the PHI added, so no cell has an Atlas value to
// mark an edit against or to revert to.
const NO_ATLAS_VALUE = {
  marksEdits: false,
  onRevert: () => Promise.resolve(),
  describeAtlas: () => "",
};

// The Substance Use History table's columns, in the order the design shows
// them.
export const SUBSTANCE_USE_COLUMNS: ReadonlyArray<
  ReportEditableColumn<SubstanceUseFields>
> = [
  {
    header: "Substance",
    field: "substance",
    read: (row) => row.fields.substance.value,
    edit: ({ row, save }) => (
      <ReportTextCell
        {...NO_ATLAS_VALUE}
        field={row.fields.substance}
        label="Substance"
        onSave={(substance) => save({ substance })}
        maxLength={SUBSTANCE_USE_TEXT_MAX_LENGTH}
      />
    ),
  },
  {
    header: "Age of First Use",
    width: "11rem",
    field: "ageOfFirstUse",
    read: (row) => {
      const age = row.fields.ageOfFirstUse.value;
      return age === null ? null : String(age);
    },
    edit: ({ row, save }) => (
      <ReportSelectCell
        {...NO_ATLAS_VALUE}
        field={row.fields.ageOfFirstUse}
        label="Age of First Use"
        options={AGE_OPTIONS}
        onSave={(ageOfFirstUse) => save({ ageOfFirstUse })}
      />
    ),
  },
  {
    header: "Last Use",
    width: "11rem",
    field: "lastUse",
    read: (row) =>
      row.fields.lastUse.value && formatReportMonth(row.fields.lastUse.value),
    edit: ({ row, save }) => (
      <ReportMonthCell
        {...NO_ATLAS_VALUE}
        field={row.fields.lastUse}
        label="Last Use"
        onSave={(lastUse) => save({ lastUse })}
      />
    ),
  },
  {
    header: "Heaviest Use",
    field: "heaviestUse",
    read: (row) => row.fields.heaviestUse.value,
    edit: ({ row, save }) => (
      <ReportTextCell
        {...NO_ATLAS_VALUE}
        field={row.fields.heaviestUse}
        label="Heaviest Use"
        onSave={(heaviestUse) => save({ heaviestUse })}
        maxLength={SUBSTANCE_USE_TEXT_MAX_LENGTH}
      />
    ),
  },
];

/**
 * US_ID's Personal History card: the PHI's notes on the resident's background,
 * in one box each for their early life, relationships and children,
 * education, occupation, and military service. A table below them lists the
 * resident's substance use, one row per substance, and a last box holds the
 * resident's comments. Each box saves as the PHI types, and each value in the
 * table saves as the PHI enters it. Add puts a blank row at the bottom of the
 * table, which its first value creates.
 *
 * @param mode - EDIT or READ. The report presenter picks it.
 * @param history - The resolved Personal History section.
 * @param onSave - Saves one box's text, or null when the PHI emptied it.
 * @param onSaveSubstance - Saves some of a substance row's values. A new
 *   row's first save creates it. A null value clears the field.
 * @param onRemoveSubstance - Starts removing a substance row and returns the
 *   write and its undo, as ParoleBoardReportPresenter.removeRow does.
 * @param isMissing - Whether a box, or a field on a substance row, is
 *   required and empty, which read mode marks Missing.
 */
export function UsIdPersonalHistorySection({
  mode,
  history,
  onSave,
  onSaveSubstance,
  onRemoveSubstance,
  isMissing,
}: {
  mode: ParoleBoardReportMode;
  history: ResolvedPersonalHistory;
  onSave: (field: Field, value: string | null) => Promise<void>;
  onSaveSubstance: (
    row: ResolvedRow<SubstanceUseFields>,
    changes: Partial<ReportRowValues<SubstanceUseFields>>,
  ) => Promise<void>;
  onRemoveSubstance: (row: ResolvedRow<SubstanceUseFields>) => Removal;
  isMissing?: IsMissing;
}) {
  const values = mapValues(history.fields, (field) => field.value);

  return (
    <>
      <ParoleSectionTitle>Personal History</ParoleSectionTitle>
      <ReportTextBoxes
        mode={mode}
        boxes={PERSONAL_HISTORY_BOXES}
        values={values}
        onSave={onSave}
        isMissing={isMissing}
      />
      <ParoleSubsection>
        <ParoleSubsectionTitle>Substance Use History</ParoleSubsectionTitle>
        <ReportEditableTable
          mode={mode}
          rows={history.rows}
          columns={SUBSTANCE_USE_COLUMNS}
          itemName="Substance"
          emptyState="No substance use entered"
          addLabel="Add"
          newRow={blankSubstanceUseRow}
          onSave={onSaveSubstance}
          onRevert={NO_ATLAS_VALUE.onRevert}
          onRemove={onRemoveSubstance}
          isMissing={isMissing}
        />
      </ParoleSubsection>
      <ReportTextBoxes
        mode={mode}
        boxes={[RESIDENT_COMMENTS_BOX]}
        values={values}
        onSave={onSave}
      />
    </>
  );
}
