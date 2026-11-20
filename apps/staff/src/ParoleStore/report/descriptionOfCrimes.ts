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

import { DescriptionOfCrimesInput, ParoleOffense } from "~datatypes";

import {
  IdentifiedOffense,
  identifiedOffenses,
  instantOffenseLabel,
} from "./offenseInformation";
import {
  ResolvedSection,
  resolveSection,
  SectionConfig,
} from "./resolveSection";

// Description of Crime(s) has no section-level fields.
type NoFields = Record<never, never>;

/**
 * One instant offense's card. The PHI writes description and
 * residentComments. The rest are the card header's read-only Atlas facts,
 * named as on ParoleOffense, which the resolved section carries so a
 * submitted report keeps them as they were.
 */
export type DescriptionOfCrimeFields = {
  description: string;
  residentComments: string;
  conviction: string;
  statute: string;
  docket: string;
};

export type ResolvedDescriptionOfCrimes = ResolvedSection<
  NoFields,
  DescriptionOfCrimeFields
>;

// The rows are Offense Information's instant offenses, with the same ids and
// order, so each offense's card lines up across the two sections.
const descriptionOfCrimesConfig: SectionConfig<
  ParoleOffense[],
  IdentifiedOffense,
  NoFields,
  DescriptionOfCrimeFields
> = {
  fields: {},
  rows: {
    fromAtlas: identifiedOffenses,
    id: (offense) => offense.id,
    label: instantOffenseLabel,
    phiAddsRows: false,
    fields: {
      // Atlas has no description of the crime, so the PHI writes both boxes.
      description: {},
      residentComments: {},
      conviction: { fromAtlas: (offense) => offense.conviction },
      statute: { fromAtlas: (offense) => offense.statute },
      docket: { fromAtlas: (offense) => offense.docket },
    },
  },
};

/**
 * Returns the Description of Crime(s) the report shows: one row per instant
 * offense, in Atlas's order and keyed by the offense's original Atlas
 * SentenceId, with the PHI's Description and Resident's Comments, null until
 * the PHI writes them. An offense that dropped out of Atlas stays as long as
 * the PHI's text is on it.
 *
 * For example, if Atlas sends two offenses, the PHI described the first, and
 * the PHI had also described an offense that has since left Atlas (comments,
 * editors, and times left out):
 *
 *   Atlas:  1001  Robbery §18-6501, Case # CR25-08-1142
 *           1002  Escape §18-2505, Case # CR25-11-0877
 *   PHI:    1001  description "Took about $300 from a store clerk at gunpoint."
 *           0998  description "Entered a closed business at night."
 *                 atlasLabel "Burglary §18-1401, Case # 2019-CF-0077"
 *
 * the rows resolve to:
 *
 *   id    status              description                                  source
 *   1001  IN_ATLAS            "Took about $300 from a store clerk at..."   PHI
 *   1002  IN_ATLAS            null                                         ATLAS
 *   0998  NO_LONGER_IN_ATLAS  "Entered a closed business at night."        PHI
 *
 * Each row's label is its Atlas label, or its saved atlasLabel once it has
 * left Atlas. Its conviction, statute, and docket are Atlas's, or null once it
 * has left.
 *
 * @param offenses - The resident's instant offenses as Atlas has them today.
 * @param input - The report's Description of Crime(s) input, or undefined if
 *   the PHI has entered nothing in the section.
 */
export function resolveDescriptionOfCrimes(
  offenses: ParoleOffense[],
  input: DescriptionOfCrimesInput | undefined,
): ResolvedDescriptionOfCrimes {
  return resolveSection(descriptionOfCrimesConfig, offenses, input);
}
