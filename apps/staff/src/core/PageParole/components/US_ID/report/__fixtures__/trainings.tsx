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

import {
  ResolvedRow,
  resolveSection,
  SectionConfig,
  SectionInput,
} from "../../../../../../ParoleStore/report/resolveSection";
import { formatReportDate } from "../reportDate";
import {
  ReportCheckboxCell,
  ReportDateCell,
  ReportSelectCell,
  ReportTextCell,
} from "../ReportEditableCells";
import { ReportEditableColumn } from "../ReportEditableTable";

// A made-up Trainings section for the editable table's examples and tests,
// with a column of each kind. Real sections define their own config and
// columns.

type TrainingStatus = "SCHEDULED" | "FINISHED";

export type TrainingFields = {
  date: string;
  name: string;
  status: TrainingStatus;
  required: boolean;
};

// Trainings has no section-level fields.
type NoFields = Record<never, never>;

export type TrainingsInput = SectionInput<NoFields, TrainingFields>;

export type AtlasTraining = {
  id: string;
  name: string;
  date?: string;
  status: TrainingStatus;
  required?: boolean;
};

export const FORKLIFT_ID = "7001";
export const FOOD_HANDLING_ID = "7002";
export const ADDED_ID = "phi_1793800000000_a1b2c3d4";
export const GONE_ID = "6990";

export const ATLAS_TRAININGS: AtlasTraining[] = [
  {
    id: FORKLIFT_ID,
    name: "Forklift Safety",
    date: "2026-03-02",
    status: "FINISHED",
    required: true,
  },
  {
    id: FOOD_HANDLING_ID,
    name: "Food Handling",
    date: "2026-05-18",
    status: "SCHEDULED",
  },
];

const STATUS_OPTIONS = [
  { value: "SCHEDULED", label: "Scheduled" },
  { value: "FINISHED", label: "Finished" },
] as const;

const statusLabel = (status: TrainingStatus | null) =>
  STATUS_OPTIONS.find((option) => option.value === status)?.label ?? null;

const trainingsConfig: SectionConfig<
  AtlasTraining[],
  AtlasTraining,
  NoFields,
  TrainingFields
> = {
  fields: {},
  rows: {
    fromAtlas: (trainings) => trainings,
    id: (training) => training.id,
    label: (training) => training.name,
    fields: {
      date: { fromAtlas: (training) => training.date },
      name: { fromAtlas: (training) => training.name },
      status: { fromAtlas: (training) => training.status },
      required: { fromAtlas: (training) => training.required },
    },
  },
};

/**
 * Returns the Trainings rows the table shows.
 *
 * @param input - The PHI's input for the section.
 * @param atlas - Atlas's trainings. Defaults to ATLAS_TRAININGS.
 */
export function resolveTrainings(
  input: TrainingsInput | undefined,
  atlas: AtlasTraining[] = ATLAS_TRAININGS,
): Array<ResolvedRow<TrainingFields>> {
  return resolveSection(trainingsConfig, atlas, input).rows;
}

/** Returns a blank training the PHI is adding. */
export function newTraining(id: string): ResolvedRow<TrainingFields> {
  return resolveTrainings({ rows: { [id]: { source: "PHI" } } }, [])[0];
}

const phiValue = <Value,>(value: Value) => ({
  value,
  updatedBy: "phi@us_id.gov",
  updatedAt: new Date("2026-11-02T15:00:00Z"),
});

/**
 * The PHI corrected Forklift Safety's date, added a training of their own,
 * and dated a training that has since dropped out of Atlas.
 */
export const trainingsInput: TrainingsInput = {
  rows: {
    [FORKLIFT_ID]: {
      source: "ATLAS",
      atlasLabel: "Forklift Safety",
      fields: { date: phiValue("2026-03-09") },
    },
    [ADDED_ID]: {
      source: "PHI",
      fields: {
        name: phiValue("Resume Writing"),
        status: phiValue("FINISHED"),
      },
    },
    [GONE_ID]: {
      source: "ATLAS",
      atlasLabel: "Welding I",
      fields: { date: phiValue("2025-08-14") },
    },
  },
};

export const trainingColumns: ReadonlyArray<
  ReportEditableColumn<TrainingFields>
> = [
  {
    header: "Date",
    width: "9rem",
    read: (row) =>
      row.fields.date.value && formatReportDate(row.fields.date.value),
    edit: ({ row, save, revert, marksEdits }) => (
      <ReportDateCell
        field={row.fields.date}
        label="Date"
        onSave={(date) => save({ date })}
        onRevert={() => revert("date")}
        marksEdits={marksEdits}
        describeAtlas={(date) => (date ? formatReportDate(date) : "no date")}
      />
    ),
  },
  {
    header: "Training",
    read: (row) => row.fields.name.value,
    edit: ({ row, save, revert, marksEdits }) => (
      <ReportTextCell
        field={row.fields.name}
        label="Training"
        onSave={(name) => save({ name })}
        onRevert={() => revert("name")}
        marksEdits={marksEdits}
        describeAtlas={(name) => name ?? "no name"}
        maxLength={100}
      />
    ),
  },
  {
    header: "Status",
    field: "status",
    width: "12rem",
    read: (row) => statusLabel(row.fields.status.value),
    edit: ({ row, save, revert, marksEdits }) => (
      <ReportSelectCell
        field={row.fields.status}
        label="Status"
        options={STATUS_OPTIONS}
        onSave={(status) => save({ status })}
        onRevert={() => revert("status")}
        marksEdits={marksEdits}
        describeAtlas={(status) => statusLabel(status) ?? "no status"}
      />
    ),
  },
  {
    header: "Required",
    width: "7rem",
    read: (row) => (row.fields.required.value ? "Yes" : "No"),
    edit: ({ row, save, revert, marksEdits }) => (
      <ReportCheckboxCell
        field={row.fields.required}
        label="Required"
        onSave={(required) => save({ required })}
        onRevert={() => revert("required")}
        marksEdits={marksEdits}
        describeAtlas={(required) => (required ? "required" : "not required")}
      />
    ),
  },
];
