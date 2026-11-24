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

import type { EntryDto } from "~@parole-board/common";
import { pluralize } from "~utils";

import { formatMonthDay } from "./month";

/**
 * What an action in the action bar acts on: the one selected entry, by its
 * label and day, or how many entries are selected, two or more.
 */
export type EntrySelection =
  | {
      /** The selected entry's name as the grid shows it, such as "FCF". */
      label: string;
      /** The selected entry's day, "YYYY-MM-DD". */
      date: string;
    }
  | {
      /** How many entries are selected, two or more. */
      count: number;
    };

/** The selection as the action bar's actions name it. */
export function toEntrySelection(
  selected: readonly Pick<EntryDto, "label" | "date">[],
): EntrySelection {
  return selected.length === 1
    ? { label: selected[0].label, date: selected[0].date }
    : { count: selected.length };
}

/** A key that changes whenever the selected entries do. */
export function selectionKey(selected: readonly Pick<EntryDto, "id">[]) {
  return selected.map(({ id }) => id).join(",");
}

/**
 * Names entries in a toast, as a move's toast does. One entry is its label
 * and day, "FCF from September 14". Several are a count of noun, with the
 * day only when they share one: "3 hearings from September 14", or "3
 * hearings" across several days.
 */
export function describeEntries(
  entries: readonly Pick<EntryDto, "label" | "date">[],
  noun: string,
  preposition: "from" | "on",
): string {
  const [first] = entries;
  const what =
    entries.length === 1 ? first.label : pluralize(entries.length, noun);
  return entries.every(({ date }) => date === first.date)
    ? `${what} ${preposition} ${formatMonthDay(first.date)}`
    : what;
}
