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

import { HearingHistoryInput, ParoleHearingHistoryEntry } from "~datatypes";

import StyledToaster from "../../../../components/StyledToaster";
import { ParoleBoardReportMode } from "../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import { resolveHearingHistory } from "../../../../ParoleStore/report/hearingHistory";
import { ParoleSectionCard } from "../ParoleCaseProfileStyles";
import {
  HearingHistoryRow,
  UsIdHearingHistorySection,
} from "./UsIdHearingHistorySection";

// Required by the custom CSF indexer. Title auto-derives from the file path.
export default {};

// -- types & utils --

type Rows = NonNullable<HearingHistoryInput["rows"]>;
type RowFields = NonNullable<Rows[string]["fields"]>;

const PHI_EMAIL = "phi@us_id.gov";
const EDITED_AT = new Date("2026-11-18T15:00:00Z");

const phiValue = <T,>(value: T) => ({
  value,
  updatedBy: PHI_EMAIL,
  updatedAt: EDITED_AT,
});

const ATLAS_HEARINGS: ParoleHearingHistoryEntry[] = [
  {
    externalId: "930101",
    hearingDate: "2018-01-15",
    hearingType: "Hearing",
    hearingDecision: "Grant Parole",
  },
  {
    externalId: "930102",
    hearingDate: "2019-11-20",
    hearingType: "Hearing",
    hearingDecision: "Deny Parole & Pass to FTRD",
  },
  {
    externalId: "930103",
    hearingDate: "2021-05-04",
    hearingType: "Executive Decision",
    hearingDecision: "Schedule Hearing",
  },
  {
    externalId: "930104",
    hearingDate: "2023-09-12",
    hearingType: "Review",
    hearingDecision: "Pass to Next Hearing",
  },
];

// A corrected outcome, a removed scheduling decision, a hearing that has
// left Atlas, and a hearing the PHI added.
const DEFAULT_INPUT: HearingHistoryInput = {
  rows: {
    "930102": {
      source: "ATLAS",
      atlasLabel: "11/2019, Hearing, Deny Parole & Pass to FTRD",
      fields: {
        outcome: phiValue("Denied, passed to the full term release date"),
      },
    },
    "930103": {
      source: "ATLAS",
      atlasLabel: "5/2021, Executive Decision, Schedule Hearing",
      removed: { by: PHI_EMAIL, at: EDITED_AT },
    },
    "930099": {
      source: "ATLAS",
      atlasLabel: "6/2016, Hearing, Deny Parole",
      fields: { outcome: phiValue("Denied, to reapply in two years") },
    },
    phi_1793800120000_c9d0e1f2: {
      source: "PHI",
      fields: {
        date: phiValue("2017-08"),
        hearingType: phiValue("Self-Initiated Parole Reconsideration"),
        outcome: phiValue("Denied"),
      },
    },
  },
};

// Returns what a write saves about the row besides its fields, as
// reportRowFor gives it to FirestoreStore.
const savedRow = (row: Pick<HearingHistoryRow, "status" | "label">) =>
  row.status === "ADDED_BY_PHI"
    ? { source: "PHI" as const }
    : {
        source: "ATLAS" as const,
        ...(row.label !== null && { atlasLabel: row.label }),
      };

// -- base component --

/**
 * Renders the section against the report input held in local state, writing
 * the way FirestoreStore does: an edit saves the row's source and label, a
 * revert deletes the field, and removing marks a hearing from Atlas removed
 * and deletes any other.
 */
function HearingHistory({
  mode,
  hearings = ATLAS_HEARINGS,
  initialInput,
}: {
  mode: ParoleBoardReportMode;
  hearings?: ParoleHearingHistoryEntry[];
  initialInput?: HearingHistoryInput;
}) {
  const [input, setInput] = useState<HearingHistoryInput>(initialInput ?? {});
  const setRow = (id: string, row: Rows[string] | undefined) =>
    setInput((current) => ({
      ...current,
      rows: row ? { ...current.rows, [id]: row } : omit(current.rows ?? {}, id),
    }));

  return (
    <div style={{ width: 800, padding: 16 }}>
      <ParoleSectionCard>
        <UsIdHearingHistorySection
          hearingHistory={hearings}
          report={{
            mode,
            section: resolveHearingHistory(hearings, input),
            onSave: async (row, changes) => {
              const { id } = row;
              const changedFields = Object.fromEntries(
                Object.entries(changes).map(([name, value]) => [
                  name,
                  phiValue(value),
                ]),
              ) as RowFields;
              setRow(id, {
                ...input.rows?.[id],
                ...savedRow(row),
                fields: { ...input.rows?.[id]?.fields, ...changedFields },
              });
            },
            onRevert: async (row, field) => {
              const entry = input.rows?.[row.id];
              if (entry) {
                setRow(row.id, { ...entry, fields: omit(entry.fields, field) });
              }
            },
            onRemove: (row) => {
              const entry = input.rows?.[row.id];
              setRow(
                row.id,
                row.status === "IN_ATLAS"
                  ? {
                      ...entry,
                      ...savedRow(row),
                      removed: { by: PHI_EMAIL, at: EDITED_AT },
                    }
                  : undefined,
              );
              return {
                done: Promise.resolve(),
                undo: async () => setRow(row.id, entry),
              };
            },
          }}
        />{" "}
      </ParoleSectionCard>
      <StyledToaster />
    </div>
  );
}

// -- export hooks --

export const EditMode = () => (
  <HearingHistory mode="EDIT" initialInput={DEFAULT_INPUT} />
);

export const EmptyEditMode = () => <HearingHistory mode="EDIT" hearings={[]} />;

export const ReadMode = () => (
  <HearingHistory mode="READ" initialInput={DEFAULT_INPUT} />
);

export const WithoutTheReport = () => (
  <div style={{ width: 800, padding: 16 }}>
    <UsIdHearingHistorySection hearingHistory={ATLAS_HEARINGS} />
  </div>
);
