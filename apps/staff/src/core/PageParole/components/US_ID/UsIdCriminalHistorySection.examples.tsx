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

import { CriminalHistoryInput } from "~datatypes";

import StyledToaster from "../../../../components/StyledToaster";
import { ParoleBoardReportMode } from "../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import { resolveCriminalHistory } from "../../../../ParoleStore/report/criminalHistory";
import { ParoleSectionCard } from "../ParoleCaseProfileStyles";
import { UsIdCriminalHistorySection } from "./UsIdCriminalHistorySection";

// Required by the custom CSF indexer. Title auto-derives from the file path.
export default {};

type Rows = NonNullable<CriminalHistoryInput["rows"]>;
type RowFields = NonNullable<Rows[string]["fields"]>;

const phiValue = <T,>(value: T) => ({
  value,
  updatedBy: "phi@us_id.gov",
  updatedAt: new Date("2026-11-16T15:00:00Z"),
});

const STARTING_INPUT: CriminalHistoryInput = {
  fields: {
    detainersWarrantsNoContactOrders: phiValue(
      "No contact order with the victim, issued by Canyon County, through 2030.",
    ),
    prosecutorContact: phiValue("CONTACTED_WITH_COMMENT"),
    prosecutorComment: phiValue(
      "The prosecutor's office opposes parole until the resident completes " +
        "the recommended programming.",
    ),
  },
  rows: {
    phi_1793800000000_a1b2c3d4: {
      source: "PHI",
      fields: {
        date: phiValue("2025-02-18"),
        jurisdictionAndCaseNumber: phiValue(
          "Canyon County, Idaho\nCR25-08-1142",
        ),
        crime: phiValue(
          "1) Robbery (F)\n2) Unlawful Possession of a Firearm (F)",
        ),
        disposition: phiValue(
          "1) 6 months fixed, 9 years 6 months indeterminate\n" +
            "2) 5 years fixed, concurrent",
        ),
      },
    },
    phi_1793800060000_e5f6a7b8: {
      source: "PHI",
      fields: {
        date: phiValue("2011-06-30"),
        jurisdictionAndCaseNumber: phiValue("Ada County, Idaho\nCR11-06-0877"),
        crime: phiValue("Petit Theft"),
        disposition: phiValue("Fines and fees, 1 year probation"),
      },
    },
  },
};

/**
 * Criminal History backed by local state, so the cases, the boxes, and the
 * prosecutor's answer save, edit, and remove as they would against the
 * report.
 */
function CriminalHistory({
  mode,
  startEmpty = false,
}: {
  mode: ParoleBoardReportMode;
  startEmpty?: boolean;
}) {
  const [input, setInput] = useState<CriminalHistoryInput>(
    startEmpty ? {} : STARTING_INPUT,
  );

  const setField = async (
    field: keyof NonNullable<CriminalHistoryInput["fields"]>,
    value: string | null,
  ) =>
    setInput((current) => ({
      ...current,
      fields: { ...current.fields, [field]: phiValue(value) },
    }));

  return (
    <div style={{ width: 1000, padding: 24 }}>
      <ParoleSectionCard>
        <UsIdCriminalHistorySection
          mode={mode}
          history={resolveCriminalHistory(input)}
          onSaveText={setField}
          onSaveProsecutorContact={(value) =>
            setField("prosecutorContact", value)
          }
          onSaveCase={async (rowId, changes) =>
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
          onRemoveCase={(row) => {
            const removed = input.rows?.[row.id];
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
        />
      </ParoleSectionCard>
      <StyledToaster />
    </div>
  );
}

export const EditMode = () => <CriminalHistory mode="EDIT" />;

export const NothingEntered = () => <CriminalHistory mode="EDIT" startEmpty />;

/** Opens the Add Case modal as the example loads, so its inputs show. */
export const AddingACase = () => {
  useEffect(() => {
    Array.from(document.querySelectorAll("button"))
      .find((button) => button.textContent === "Add")
      ?.click();
  }, []);
  return <CriminalHistory mode="EDIT" />;
};

export const ReadMode = () => <CriminalHistory mode="READ" />;
