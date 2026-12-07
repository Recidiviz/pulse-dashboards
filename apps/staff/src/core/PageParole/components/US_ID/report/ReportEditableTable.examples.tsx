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

import { omit } from "lodash";
import { useState } from "react";

import StyledToaster from "../../../../../components/StyledToaster";
import { ParoleBoardReportMode } from "../../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import {
  AtlasTraining,
  newTraining,
  resolveTrainings,
  trainingColumns,
  TrainingsInput,
  trainingsInput,
} from "./__fixtures__/trainings";
import { ReportEditableTable } from "./ReportEditableTable";

// Required by the custom CSF indexer. Title auto-derives from the file path.
export default {};

type Rows = NonNullable<TrainingsInput["rows"]>;

const phiValue = <Value,>(value: Value) => ({
  value,
  updatedBy: "phi@us_id.gov",
  updatedAt: new Date(),
});

/**
 * A made-up Trainings section backed by local state, so edits, reverts,
 * removals, and undo work as they would against the report. With
 * markMissing, every empty field counts as required, as on the review page.
 */
function Trainings({
  mode,
  startingRows = {},
  atlas,
  markMissing = false,
}: {
  mode: ParoleBoardReportMode;
  startingRows?: Rows;
  atlas?: AtlasTraining[];
  markMissing?: boolean;
}) {
  const [rows, setRows] = useState<Rows>(startingRows);
  const resolvedRows = resolveTrainings({ rows }, atlas);

  return (
    <div style={{ width: 900, padding: 24 }}>
      <ReportEditableTable
        mode={mode}
        rows={resolvedRows}
        isMissing={
          markMissing
            ? (field, rowId) =>
                resolvedRows.find((row) => row.id === rowId)?.fields[field]
                  .value == null
            : undefined
        }
        columns={trainingColumns}
        itemName="Training"
        emptyState="No trainings on record in Atlas"
        addLabel="Add Training"
        newRow={newTraining}
        onSave={async (row, changes) =>
          setRows((current) => {
            const entry = current[row.id] ?? {
              source: row.status === "ADDED_BY_PHI" ? "PHI" : "ATLAS",
              atlasLabel: row.label ?? undefined,
            };
            const fields = { ...entry.fields };
            Object.entries(changes).forEach(([name, value]) => {
              Object.assign(fields, { [name]: phiValue(value) });
            });
            return { ...current, [row.id]: { ...entry, fields } };
          })
        }
        onRevert={async (row, field) =>
          setRows((current) => {
            const entry = current[row.id];
            if (!entry) return current;
            return {
              ...current,
              [row.id]: { ...entry, fields: omit(entry.fields, field) },
            };
          })
        }
        onRemove={(row) => {
          const entry = rows[row.id];
          if (row.status === "IN_ATLAS") {
            const setRemoved = (removed: boolean) =>
              setRows((current) => ({
                ...current,
                [row.id]: {
                  ...(current[row.id] ?? {
                    source: "ATLAS",
                    atlasLabel: row.label ?? undefined,
                  }),
                  removed: removed || undefined,
                },
              }));
            setRemoved(true);
            return {
              done: Promise.resolve(),
              undo: async () => setRemoved(false),
            };
          }
          setRows((current) => omit(current, row.id));
          return {
            done: Promise.resolve(),
            undo: async () => {
              if (entry)
                setRows((current) => ({ ...current, [row.id]: entry }));
            },
          };
        }}
      />
      <StyledToaster />
    </div>
  );
}

export const EditMode = () => (
  <Trainings mode="EDIT" startingRows={trainingsInput.rows} />
);

export const AtlasOnly = () => <Trainings mode="EDIT" />;

export const NothingInAtlas = () => <Trainings mode="EDIT" atlas={[]} />;

export const ReadMode = () => (
  <Trainings mode="READ" startingRows={trainingsInput.rows} />
);

/**
 * Every training with no status, as the review page shows it: the Status
 * column marks Missing on one the PHI added without a status, and on Welding
 * I, which is no longer in Atlas.
 */
export const MissingReadMode = () => (
  <Trainings
    mode="READ"
    markMissing
    startingRows={{
      ...trainingsInput.rows,
      phi_1793800000000_e5f6a7b8: {
        source: "PHI",
        fields: { name: phiValue("Customer Service") },
      },
    }}
  />
);
