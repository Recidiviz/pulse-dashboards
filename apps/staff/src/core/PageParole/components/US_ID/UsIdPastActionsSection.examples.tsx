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
import { useEffect, useState } from "react";

import { PastActionsInput } from "~datatypes";

import StyledToaster from "../../../../components/StyledToaster";
import { ParoleBoardReportMode } from "../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import { resolvePastActions } from "../../../../ParoleStore/report/pastActions";
import { ParoleSectionCard } from "../ParoleCaseProfileStyles";
import { UsIdPastActionsSection } from "./UsIdPastActionsSection";

// Required by the custom CSF indexer. Title auto-derives from the file path.
export default {};

// -- types & utils --

type Rows = NonNullable<PastActionsInput["rows"]>;
type RowFields = NonNullable<Rows[string]["fields"]>;

const phiValue = <T,>(value: T) => ({
  value,
  updatedBy: "phi@us_id.gov",
  updatedAt: new Date("2026-11-12T15:00:00Z"),
});

const DEFAULT_INPUT: PastActionsInput = {
  fields: {},
  rows: {
    phi_1234567891011_a1b2c3d4: {
      source: "PHI",
      fields: {
        date: phiValue("2012-03"),
        notes: phiValue("test note #1"),
      },
    },
    phi_1234567891012_e5f6a7b8: {
      source: "PHI",
      fields: {
        notes: phiValue("no date row test"),
      },
    },
    phi_1234567891013_abcd1234: {
      source: "PHI",
      fields: {
        date: phiValue("2023-04"),
      },
    },
  },
};

// -- base component --

function PastActions({
  mode,
  initialInput,
}: {
  mode: ParoleBoardReportMode;
  initialInput?: PastActionsInput;
}) {
  const [pastActionsInput, setInput] = useState<PastActionsInput>(
    initialInput ?? {},
  );
  return (
    <div style={{ width: 800, padding: 16 }}>
      <ParoleSectionCard>
        <UsIdPastActionsSection
          mode={mode}
          pastActions={resolvePastActions(pastActionsInput)}
          onSave={async (rowId, changes) =>
            setInput((current) => {
              const changedFields = Object.fromEntries(
                Object.entries(changes).map(([name, value]) => [
                  name,
                  phiValue(value),
                ]),
              ) as RowFields;
              return {
                ...current,
                rows: {
                  ...current.rows,
                  [rowId]: {
                    source: "PHI",
                    fields: {
                      ...current.rows?.[rowId]?.fields,
                      ...changedFields,
                    },
                  },
                },
              };
            })
          }
          onRemove={(row) => {
            const removed = pastActionsInput.rows?.[row.id];
            setInput((current) => ({
              ...current,
              rows: omit(current.rows, row.id),
            }));
            return {
              done: Promise.resolve(),
              undo: async () => {
                if (!removed) return;
                setInput((current) => ({
                  ...current,
                  rows: { ...current.rows, [row.id]: removed },
                }));
              },
            };
          }}
        />{" "}
      </ParoleSectionCard>
      <StyledToaster />
    </div>
  );
}

// -- export hooks --

export const EditMode = () => (
  <PastActions mode="EDIT" initialInput={DEFAULT_INPUT} />
);

export const EmptyEditMode = () => <PastActions mode="EDIT" />;

export const AddingAction = () => {
  useEffect(() => {
    Array.from(document.querySelectorAll("button"))
      .find((button) => button.textContent === "Add")
      ?.click();
  }, []);
  return <PastActions mode="EDIT" initialInput={DEFAULT_INPUT} />;
};

export const ReadMode = () => (
  <PastActions mode="READ" initialInput={DEFAULT_INPUT} />
);
