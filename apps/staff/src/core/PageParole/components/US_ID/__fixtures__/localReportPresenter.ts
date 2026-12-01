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

import { ParoleBoardReport } from "~datatypes";

import { ParoleBoardReportPresenter } from "../../../../../ParoleStore/presenters/ParoleBoardReportPresenter";

type Sections = ParoleBoardReport["sections"];

// The shape every section's input shares, so one stand-in can edit any of
// them.
type RowEntry = {
  source: "ATLAS" | "PHI";
  atlasLabel?: string;
  atlasCopy?: unknown;
  removed?: { by: string; at: Date };
  fields?: Record<string, unknown>;
};
type Section = {
  fields?: Record<string, unknown>;
  rows?: Record<string, RowEntry>;
};

export type LocalReportPresenter = {
  report: Pick<ParoleBoardReport, "sections">;
} & Pick<
  ParoleBoardReportPresenter,
  | "setFieldValue"
  | "setRowValues"
  | "revertRowValue"
  | "removeRow"
  | "deleteRow"
>;

const PHI_EMAIL = "phi@us_id.gov";

const phiValue = (value: unknown) => ({
  value,
  updatedBy: PHI_EMAIL,
  updatedAt: new Date(),
});

/**
 * A stand-in for ParoleBoardReportPresenter that keeps the report's sections
 * in local state, for examples. It saves, reverts, removes, deletes, and
 * undoes the way the presenter's writes do, so a section's examples behave as they would
 * against the report.
 *
 * @param startingSections - The sections the example starts with.
 */
export function useLocalReportPresenter(
  startingSections: Sections = {},
): LocalReportPresenter {
  const [sections, setSections] = useState<Sections>(startingSections);

  const updateSection = (key: string, change: (section: Section) => Section) =>
    setSections((current) => {
      const all = current as Record<string, Section>;
      return { ...all, [key]: change(all[key] ?? {}) } as Sections;
    });

  const updateRow = (
    key: string,
    id: string,
    change: (entry: RowEntry | undefined) => RowEntry | undefined,
  ) =>
    updateSection(key, (section) => {
      const next = change(section.rows?.[id]);
      const rows = omit(section.rows, id);
      return { ...section, rows: next ? { ...rows, [id]: next } : rows };
    });

  const entryFor = (key: string, id: string) =>
    (sections as Record<string, Section>)[key]?.rows?.[id];

  return {
    report: { sections },
    setFieldValue: async (section, field, value) =>
      updateSection(section, (current) => ({
        ...current,
        fields: { ...current.fields, [field]: phiValue(value) },
      })),
    setRowValues: async (section, row, values) =>
      updateRow(section, row.id, (entry) => ({
        source: row.source,
        atlasLabel: row.atlasLabel,
        atlasCopy: row.atlasCopy,
        ...entry,
        fields: {
          ...entry?.fields,
          ...Object.fromEntries(
            Object.entries(values).map(([name, value]) => [
              name,
              phiValue(value),
            ]),
          ),
        },
      })),
    revertRowValue: async (section, rowId, ...fields) =>
      updateRow(
        section,
        rowId,
        (entry) => entry && { ...entry, fields: omit(entry.fields, fields) },
      ),
    removeRow: (section, row) => {
      if (row.status === "IN_ATLAS") {
        const setRemoved = async (removed: boolean) =>
          updateRow(section, row.id, (entry) => {
            const base: RowEntry = entry
              ? omit(entry, "removed")
              : { source: "ATLAS", atlasLabel: row.label ?? undefined };
            return removed
              ? { ...base, removed: { by: PHI_EMAIL, at: new Date() } }
              : base;
          });
        return { done: setRemoved(true), undo: () => setRemoved(false) };
      }
      const entry = entryFor(section, row.id);
      updateRow(section, row.id, () => undefined);
      return {
        done: Promise.resolve(),
        undo: async () => {
          if (entry) updateRow(section, row.id, () => entry);
        },
      };
    },
    deleteRow: async (section, rowId) =>
      updateRow(section, rowId, () => undefined),
  };
}
