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
  HearingHistoryInput,
  PAROLE_UNKNOWN_TEXT,
  ParoleHearingHistoryEntry,
} from "~datatypes";

import {
  byDate,
  ResolvedSection,
  resolveSection,
  SectionConfig,
} from "./resolveSection";

// Hearing History has no section-level fields.
type NoFields = Record<never, never>;

export type HearingHistoryRowFields = {
  // A month, YYYY-MM.
  date: string;
  hearingType: string;
  outcome: string;
};

export type ResolvedHearingHistory = ResolvedSection<
  NoFields,
  HearingHistoryRowFields
>;

type IdentifiedHearing = ParoleHearingHistoryEntry & { externalId: string };

/**
 * Returns Atlas's type for a hearing, or null when Atlas has none. The API
 * client fills a missing type with PAROLE_UNKNOWN_TEXT for the list to show,
 * which the report would otherwise pre-fill and save as Atlas's value.
 */
function atlasHearingType(
  hearing: Pick<ParoleHearingHistoryEntry, "hearingType">,
): string | null {
  return hearing.hearingType === PAROLE_UNKNOWN_TEXT
    ? null
    : hearing.hearingType;
}

/**
 * Names a hearing by its month, type, and decision, for example "1/2018,
 * Hearing, Grant Parole", with the month written the way the list shows it.
 * It labels the hearing's row once the hearing drops out of Atlas.
 *
 * @param hearing - The hearing to name, with its date as YYYY-MM-DD.
 */
export function hearingLabel(
  hearing: Pick<
    ParoleHearingHistoryEntry,
    "hearingDate" | "hearingType" | "hearingDecision"
  >,
): string {
  const [year, month] = hearing.hearingDate.split("-");
  return [
    `${Number(month)}/${year}`,
    atlasHearingType(hearing),
    hearing.hearingDecision,
  ]
    .filter(Boolean)
    .join(", ");
}

const hearingHistoryConfig: SectionConfig<
  ParoleHearingHistoryEntry[],
  IdentifiedHearing,
  NoFields,
  HearingHistoryRowFields
> = {
  fields: {},
  rows: {
    // A hearing without an ID has nothing to key the PHI's input on.
    fromAtlas: (hearings) =>
      hearings.filter(
        (hearing): hearing is IdentifiedHearing =>
          hearing.externalId !== undefined,
      ),
    id: (hearing) => hearing.externalId,
    label: hearingLabel,
    fields: {
      // Slicing keeps the month of a YYYY-MM-DD date. new Date() would parse
      // it as UTC midnight, which falls in the previous day, and on the 1st
      // the previous month, in US time zones.
      date: { fromAtlas: (hearing) => hearing.hearingDate.slice(0, 7) },
      hearingType: { fromAtlas: atlasHearingType },
      outcome: { fromAtlas: (hearing) => hearing.hearingDecision },
    },
    compare: byDate,
  },
};

/**
 * Returns the Hearing History the report shows: one row per hearing Atlas
 * lists, keyed by its Atlas hearing ID, plus the hearings the PHI added, all
 * sorted by date, oldest first. Each value is the PHI's correction if they
 * made one, and otherwise Atlas's. Rows without a date come last, in the order
 * the PHI added them.
 *
 * For example, if Atlas sends these hearings, and the PHI corrected the second
 * one's outcome, removed the third, and added one of their own (ids, editors,
 * and times abridged):
 *
 *   Atlas:  930101     2018-01-15  Hearing             Grant Parole
 *           930102     2019-11-20  Hearing             Deny Parole & Pass to FTRD
 *           930103     2021-05-04  Executive Decision  Schedule Hearing
 *   PHI:    930102     outcome "Denied, passed to full term release date"
 *           930103     removed
 *           phi_..832  date 2016-03, hearingType "Initial Hearing",
 *                      outcome "Denied"
 *
 * the rows resolve to:
 *
 *   id         status        date     hearingType      outcome
 *   phi_..832  ADDED_BY_PHI  2016-03  Initial Hearing  Denied
 *   930101     IN_ATLAS      2018-01  Hearing          Grant Parole
 *   930102     IN_ATLAS      2019-11  Hearing          Denied, passed to full term...
 *
 * A hearing without an Atlas ID is left out. A hearing that has dropped out of
 * Atlas stays under its saved label as long as the PHI's values are on it.
 *
 * @param hearings - The resident's held hearings as Atlas has them today.
 * @param input - The report's Hearing History input, or undefined if the PHI
 *   has entered nothing in the section.
 */
export function resolveHearingHistory(
  hearings: ParoleHearingHistoryEntry[],
  input: HearingHistoryInput | undefined,
): ResolvedHearingHistory {
  return resolveSection(hearingHistoryConfig, hearings, input);
}
