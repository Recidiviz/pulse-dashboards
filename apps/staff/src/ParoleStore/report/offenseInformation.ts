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
  OffenseInformationInput,
  ParoleOffense,
  ParoleReportPsychologicalEvaluation,
  ParoleReportVictim,
} from "~datatypes";

import {
  ResolvedSection,
  resolveSection,
  SectionConfig,
} from "./resolveSection";

export type OffenseInformationFields = {
  psychologicalEvaluation: ParoleReportPsychologicalEvaluation;
  victim: ParoleReportVictim;
};

/**
 * One instant offense card. The PHI can correct only sentencingDate. The rest
 * are Atlas's read-only facts, named as on ParoleOffense, which the resolved
 * section carries so a submitted report keeps them as they were. Dates are
 * ISO dates, YYYY-MM-DD.
 */
export type InstantOffenseFields = {
  sentencingDate: string;
  conviction: string;
  statute: string;
  docket: string;
  sentenceStartDate: string;
  paroleEligibilityDate: string;
  fullTermDate: string;
  indeterminateStartDate: string;
  indeterminateEndDateInclusive: string;
  isLife: boolean;
  isOutOfState: boolean;
  isDeterminate: boolean;
};

export type ResolvedOffenseInformation = ResolvedSection<
  OffenseInformationFields,
  InstantOffenseFields
>;

export type IdentifiedOffense = ParoleOffense & { id: string };

/**
 * Returns the instant offenses a section can key the PHI's input on, in
 * Atlas's order. It leaves out an offense without an id, such as the
 * placeholder the profile shows for a resident with no sentences.
 *
 * @param offenses - The resident's instant offenses as Atlas has them today.
 */
export function identifiedOffenses(
  offenses: ParoleOffense[],
): IdentifiedOffense[] {
  return offenses.filter(
    (offense): offense is IdentifiedOffense => offense.id !== undefined,
  );
}

/**
 * Names an instant offense by its charge, statute, and case number, for
 * example "Robbery §18-6501, Case # CR25-08-1142". It labels the offense's row
 * once the offense drops out of Atlas, in Offense Information and in
 * Description of Crime(s).
 *
 * @param offense - The offense to name.
 */
export function instantOffenseLabel(
  offense: Pick<ParoleOffense, "conviction" | "statute" | "docket">,
): string {
  const charge = offense.statute
    ? `${offense.conviction} §${offense.statute}`
    : offense.conviction;
  return `${charge}, Case # ${offense.docket}`;
}

const offenseInformationConfig: SectionConfig<
  ParoleOffense[],
  IdentifiedOffense,
  OffenseInformationFields,
  InstantOffenseFields
> = {
  // Neither field comes from Atlas.
  fields: { psychologicalEvaluation: {}, victim: {} },
  rows: {
    fromAtlas: identifiedOffenses,
    id: (offense) => offense.id,
    label: instantOffenseLabel,
    phiAddsRows: false,
    fields: {
      sentencingDate: { fromAtlas: (offense) => offense.sentencingDate },
      conviction: { fromAtlas: (offense) => offense.conviction },
      statute: { fromAtlas: (offense) => offense.statute },
      docket: { fromAtlas: (offense) => offense.docket },
      sentenceStartDate: { fromAtlas: (offense) => offense.sentenceStartDate },
      paroleEligibilityDate: {
        fromAtlas: (offense) => offense.paroleEligibilityDate,
      },
      fullTermDate: { fromAtlas: (offense) => offense.fullTermDate },
      indeterminateStartDate: {
        fromAtlas: (offense) => offense.indeterminateStartDate,
      },
      indeterminateEndDateInclusive: {
        fromAtlas: (offense) => offense.indeterminateEndDateInclusive,
      },
      isLife: { fromAtlas: (offense) => offense.isLife },
      isOutOfState: { fromAtlas: (offense) => offense.isOutOfState },
      isDeterminate: { fromAtlas: (offense) => offense.isDeterminate },
    },
  },
};

/**
 * Returns the Offense Information the report shows: the PHI's Case Details
 * answers, null until the PHI picks them, and one row per instant offense in
 * Atlas's order, keyed by the offense's original Atlas SentenceId. A sentencing
 * date the PHI corrected wins over Atlas's, and an offense that dropped out of
 * Atlas stays as long as the PHI's date is on it.
 *
 * For example, if Atlas sends two offenses, the PHI corrected the first one's
 * sentencing date, and the PHI had also dated an offense that has since left
 * Atlas (read-only facts, editors, and times left out):
 *
 *   Atlas:  1001  Armed Robbery §18-6501  sentencing date 2022-11-17
 *           1002  Escape §18-2505          sentencing date 2024-11-17
 *   PHI:    1001  sentencingDate 2022-11-21
 *           0998  sentencingDate 2019-04-02
 *                 atlasLabel "Burglary §18-1401, Case # 2019-CF-0077"
 *
 * the rows resolve to:
 *
 *   id    status              sentencingDate  source  atlasValue
 *   1001  IN_ATLAS            2022-11-21      PHI     2022-11-17
 *   1002  IN_ATLAS            2024-11-17      ATLAS   2024-11-17
 *   0998  NO_LONGER_IN_ATLAS  2019-04-02      PHI     null
 *
 * @param offenses - The resident's instant offenses as Atlas has them today.
 * @param input - The report's Offense Information input, or undefined if the
 *   PHI has entered nothing in the section.
 */
export function resolveOffenseInformation(
  offenses: ParoleOffense[],
  input: OffenseInformationInput | undefined,
): ResolvedOffenseInformation {
  return resolveSection(offenseInformationConfig, offenses, input);
}
