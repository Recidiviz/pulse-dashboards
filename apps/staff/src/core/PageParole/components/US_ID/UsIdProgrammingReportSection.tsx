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

import {
  PAROLE_REPORT_PROGRAM_STATUS,
  ParoleReportProgramStatus,
} from "~datatypes";
import { palette } from "~design-system";

import { ParoleBoardReportMode } from "../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import {
  blankProgramRow,
  PROGRAM_REPORT_STATUS_LABELS,
  programDateChanges,
  ProgramRowFields,
  ResolvedProgramming,
  ResolvedProgramRow,
} from "../../../../ParoleStore/report/programming";
import { IsMissing } from "../../../../ParoleStore/report/requiredFields";
import {
  ParoleSubsection,
  ParoleSubsectionHeading,
  ParoleSubsectionTitle,
} from "../ParoleCaseProfileStyles";
import { MISSING_VALUE_TEXT } from "./report/constants";
import { formatReportDate } from "./report/reportDate";
import {
  ReportCheckboxCell,
  ReportDateCell,
  ReportSelectCell,
  ReportTextCell,
} from "./report/ReportEditableCells";
import {
  ReportEditableColumn,
  ReportEditableTable,
} from "./report/ReportEditableTable";
import { ReportLongTextField } from "./report/ReportLongTextField";
import { ReportRowValues } from "./report/reportRowValues";
import { Removal } from "./report/useRemoveWithUndo";

const PROGRAM_NAME_LIMIT = 150;
const COMMENTS_LIMIT = 1500;

const SectionBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.lg)};
`;

const AtlasStatus = styled.div`
  ${typography.Sans12}
  color: ${palette.slate70};
`;

/** A program row field the PHI can change. Atlas's own status isn't one. */
export type ProgramEditableField = Exclude<
  keyof ProgramRowFields,
  "statusRawText"
>;

/**
 * What the Programming subsection needs to show the PHI report's
 * Programming: the resolved section, and how to save the PHI's changes.
 */
export type UsIdProgrammingReport = {
  mode: ParoleBoardReportMode;
  section: ResolvedProgramming;
  onSaveRow: (
    row: ResolvedProgramRow,
    changes: Partial<ReportRowValues<ProgramRowFields>>,
  ) => Promise<void>;
  onRevert: (
    row: ResolvedProgramRow,
    field: ProgramEditableField,
  ) => Promise<void>;
  onRemove: (row: ResolvedProgramRow) => Removal;
  onSaveComments: (value: string | null) => Promise<void>;
  // Whether a required field is empty, which the review page marks Missing.
  isMissing?: IsMissing;
};

const STATUS_OPTIONS = PAROLE_REPORT_PROGRAM_STATUS.options.map((value) => ({
  value,
  label: PROGRAM_REPORT_STATUS_LABELS[value],
}));

// Words in Atlas's statuses that stay lowercase after the first word.
const SMALL_WORDS = new Set(["from", "of", "to", "and"]);

/**
 * Returns Atlas's own program status, which Atlas keeps in capitals, in title
 * case, such as "Removed: Disciplinary" for "REMOVED: DISCIPLINARY" and
 * "Removed from Wait List" for "REMOVED FROM WAIT LIST".
 *
 * @param status - Atlas's status as the profile sends it.
 */
export function formatAtlasProgramStatus(status: string): string {
  return status
    .toLowerCase()
    .split(" ")
    .map((word, index) =>
      index > 0 && SMALL_WORDS.has(word)
        ? word
        : word.replace(
            /(^|[/-])([a-z])/g,
            (_, before: string, letter: string) =>
              before + letter.toUpperCase(),
          ),
    )
    .join(" ");
}

const statusLabel = (status: ParoleReportProgramStatus | null) =>
  status && PROGRAM_REPORT_STATUS_LABELS[status];

// Atlas's own status, which shows under the status while the status matches
// Atlas's and Atlas's says more: the reason for a removal, such as "Removed:
// Disciplinary", or a status with no match, such as Suspended. Atlas's
// Enrolled, Waitlisted, and Complete would only repeat the status. Once the
// PHI picks a different status, only theirs shows. This compares values,
// like the status's Edited marker, because changing the date saves the
// status shown too.
function atlasStatus(row: ResolvedProgramRow) {
  const raw = row.fields.statusRawText.value;
  const status = row.fields.status;
  if (!raw || status.value !== status.atlasValue) return null;
  if (status.value !== null && status.value !== "REMOVED") return null;
  return <AtlasStatus>{formatAtlasProgramStatus(raw)}</AtlasStatus>;
}

const COLUMNS: ReadonlyArray<ReportEditableColumn<ProgramRowFields>> = [
  {
    header: "Date",
    width: "9.5rem",
    field: "date",
    read: (row) =>
      row.fields.date.value && formatReportDate(row.fields.date.value),
    edit: ({ row, save, revert, marksEdits }) => (
      <ReportDateCell
        field={row.fields.date}
        label="Date"
        // Saves the status the row shows too, so the date stays with it.
        onSave={(date) => save(programDateChanges(row, date))}
        onRevert={() => revert("date")}
        marksEdits={marksEdits}
        describeAtlas={(date) => (date ? formatReportDate(date) : "no date")}
      />
    ),
  },
  {
    header: "Program",
    field: "program",
    read: (row) => row.fields.program.value,
    edit: ({ row, save, revert, marksEdits }) => (
      <ReportTextCell
        field={row.fields.program}
        label="Program"
        onSave={(program) => save({ program })}
        onRevert={() => revert("program")}
        marksEdits={marksEdits}
        describeAtlas={(program) => program ?? "no program name"}
        maxLength={PROGRAM_NAME_LIMIT}
      />
    ),
  },
  {
    header: "Status",
    width: "13rem",
    field: "status",
    read: (row) => {
      const label = statusLabel(row.fields.status.value);
      const note = atlasStatus(row);
      if (!label && !note) return null;
      return (
        <>
          {label ?? MISSING_VALUE_TEXT}
          {note}
        </>
      );
    },
    edit: ({ row, save, revert, marksEdits }) => (
      <ReportSelectCell
        field={row.fields.status}
        label="Status"
        options={STATUS_OPTIONS}
        onSave={(status) => save({ status })}
        onRevert={() => revert("status")}
        marksEdits={marksEdits}
        // Changing the date also saves the status the row shows, which the
        // PHI didn't pick, so a status counts as edited only once it differs
        // from Atlas's.
        isEdited={(field) => field.value !== field.atlasValue}
        describeAtlas={(status) => statusLabel(status) ?? "no status"}
      >
        {atlasStatus(row)}
      </ReportSelectCell>
    ),
  },
  {
    header: "Currently Assigned",
    width: "9.5rem",
    read: (row) => (row.fields.currentlyAssigned.value ? "Yes" : "No"),
    edit: ({ row, save, revert, marksEdits }) => (
      <ReportCheckboxCell
        field={row.fields.currentlyAssigned}
        label="Currently Assigned"
        onSave={(currentlyAssigned) => save({ currentlyAssigned })}
        onRevert={() => revert("currentlyAssigned")}
        marksEdits={marksEdits}
        describeAtlas={(assigned) => {
          if (assigned === null) return "nothing";
          return assigned ? "assigned" : "not assigned";
        }}
      />
    ),
  },
];

/**
 * US_ID's Programming subsection with the PHI report: a table of the
 * resident's program enrollments that the PHI edits in place, and the
 * resident's comments on their programming. The table starts from Atlas and
 * shows the PHI's corrections, and the PHI can remove a program or add one
 * of their own. See resolveProgramming for what each value shows.
 *
 * In read mode, for the review page and commissioners, it shows the programs
 * and comments as text.
 */
export function UsIdProgrammingReportSection({
  mode,
  section,
  onSaveRow,
  onRevert,
  onRemove,
  onSaveComments,
  isMissing,
}: UsIdProgrammingReport) {
  return (
    <ParoleSubsection>
      <ParoleSubsectionHeading>
        <ParoleSubsectionTitle>Programming</ParoleSubsectionTitle>
      </ParoleSubsectionHeading>
      <SectionBody>
        <ReportEditableTable
          mode={mode}
          rows={section.rows}
          columns={COLUMNS}
          itemName="Program"
          emptyState="No programming on record in Atlas"
          addLabel="Add Additional Programming"
          newRow={blankProgramRow}
          onSave={onSaveRow}
          // Atlas's own status is read-only, so it has nothing to revert.
          onRevert={(row, field) =>
            field === "statusRawText" ? Promise.resolve() : onRevert(row, field)
          }
          onRemove={onRemove}
          isMissing={isMissing}
        />
        <ReportLongTextField
          mode={mode}
          label="Resident's Comments"
          value={section.fields.residentComments.value}
          onSave={onSaveComments}
          maxLength={COMMENTS_LIMIT}
          placeholder="Enter notes"
          missing={isMissing?.("residentComments")}
        />
      </SectionBody>
    </ParoleSubsection>
  );
}
