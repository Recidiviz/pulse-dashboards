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
  CriminalHistoryInput,
  ParoleReportProsecutorContact,
} from "~datatypes";

import {
  byDate,
  ResolvedField,
  ResolvedSection,
  resolveSection,
  SectionConfig,
} from "./resolveSection";

export type CriminalHistoryFields = {
  detainersWarrantsNoContactOrders: string;
  prosecutorContact: ParoleReportProsecutorContact;
  prosecutorComment: string;
};

// One case in the resident's criminal history.
export type CriminalHistoryCaseFields = {
  // A date, YYYY-MM-DD.
  date: string;
  jurisdictionAndCaseNumber: string;
  crime: string;
  disposition: string;
};

export type ResolvedCriminalHistory = ResolvedSection<
  CriminalHistoryFields,
  CriminalHistoryCaseFields
>;

// The PHI types the whole section, so no field reads from Atlas and every row
// is one the PHI added. Atlas's criminal history has no court, case number, or
// disposition date for most residents.
const criminalHistoryConfig: SectionConfig<
  undefined,
  never,
  CriminalHistoryFields,
  CriminalHistoryCaseFields
> = {
  fields: {
    detainersWarrantsNoContactOrders: {},
    prosecutorContact: {},
    prosecutorComment: {},
  },
  rows: {
    fields: {
      date: {},
      jurisdictionAndCaseNumber: {},
      crime: {},
      disposition: {},
    },
    compare: byDate,
  },
};

// What a comment resolves to while its option isn't picked: the same as a
// field the PHI never entered.
const HIDDEN_COMMENT: ResolvedField<string> = {
  value: null,
  source: "ATLAS",
  atlasValue: null,
  editedBy: null,
  editedAt: null,
};

/**
 * Returns the Criminal History the report shows: the PHI's cases, oldest date
 * first, and their text for the section's boxes. The prosecutor's comment
 * shows only while the PHI's answer is CONTACTED_WITH_COMMENT. A comment the
 * PHI wrote under that answer stays saved if they pick another, and returns
 * if they pick it again.
 *
 * For example, if the PHI added these cases in this order, then wrote a
 * comment and switched their answer to CONTACTED_NO_RESPONSE (ids, other
 * columns, editors, and times abridged):
 *
 *   id         date        crime
 *   phi_..832  2025-02-18  "1) Robbery (F)\n2) Unlawful Possession of a Firearm (F)"
 *   phi_..901              "Escape (F)"
 *   phi_..955  2019-11-02  "Petit Theft"
 *
 * the section resolves to:
 *
 *   rows:    phi_..955  2019-11-02  "Petit Theft"
 *            phi_..832  2025-02-18  "1) Robbery (F)\n2) Unlawful Possession..."
 *            phi_..901  null        "Escape (F)"
 *   fields:  prosecutorContact  CONTACTED_NO_RESPONSE  source PHI
 *            prosecutorComment  null                   source ATLAS
 *
 * @param input - The report's Criminal History input, or undefined if the PHI
 *   has entered nothing in the section.
 */
export function resolveCriminalHistory(
  input: CriminalHistoryInput | undefined,
): ResolvedCriminalHistory {
  const resolved = resolveSection(criminalHistoryConfig, undefined, input);
  if (resolved.fields.prosecutorContact.value === "CONTACTED_WITH_COMMENT") {
    return resolved;
  }
  return {
    ...resolved,
    fields: { ...resolved.fields, prosecutorComment: HIDDEN_COMMENT },
  };
}
