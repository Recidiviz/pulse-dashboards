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
  DisciplinaryReportsInput,
  HealthAssessmentsInput,
  InstitutionalWorkHistoryInput,
  ParoleConductRecord,
  ParoleRiskAssessment,
  SecurityThreatGroupInput,
} from "~datatypes";

import {
  ResolvedSection,
  resolveSection,
  SectionConfig,
} from "./resolveSection";

// None of the four sections here has rows. Programming and Case Notes, the
// Institutional History sections that do, have their own configs.
type NoRowFields = Record<never, never>;

export type InstitutionalWorkHistoryFields = {
  workHistory: string;
};

export type ResolvedInstitutionalWorkHistory = ResolvedSection<
  InstitutionalWorkHistoryFields,
  NoRowFields
>;

/**
 * The resident's comments, which the PHI writes, and the DORs the profile
 * shows, which are read-only. The DORs are one value, a list, so a submitted
 * report keeps them as they were without keying each DOR.
 */
export type DisciplinaryReportsFields = {
  residentComments: string;
  reports: ParoleConductRecord[];
};

export type ResolvedDisciplinaryReports = ResolvedSection<
  DisciplinaryReportsFields,
  NoRowFields
>;

/**
 * The resident's comments, which the PHI writes, and the groups Atlas
 * records them as affiliated with, which are read-only. Affiliations are the
 * group names joined by "; ", as the profile sends them.
 */
export type SecurityThreatGroupFields = {
  residentComments: string;
  affiliations: string;
};

export type ResolvedSecurityThreatGroup = ResolvedSection<
  SecurityThreatGroupFields,
  NoRowFields
>;

/**
 * The PHI's notes on the resident's physical health, and two read-only
 * values from Atlas: the mental health level of care, such as "3/M — High",
 * and the latest assessment from each tool the profile shows.
 */
export type HealthAssessmentsFields = {
  physicalHealth: string;
  mentalHealthLevelOfCare: string;
  assessments: ParoleRiskAssessment[];
};

export type ResolvedHealthAssessments = ResolvedSection<
  HealthAssessmentsFields,
  NoRowFields
>;

/** The Atlas data Health and Assessments shows, as the profile shows it. */
export type HealthAssessmentsAtlas = {
  mentalHealthLevelOfCare: string | undefined;
  assessments: ParoleRiskAssessment[];
};

/**
 * Returns a copy of value without its undefined properties. Submitting a
 * report writes each resolved section to Firestore, which rejects undefined.
 */
function withoutUndefined<T extends object>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== undefined),
  ) as T;
}

// Atlas has nothing for Institutional Work History.
const institutionalWorkHistoryConfig: SectionConfig<
  undefined,
  never,
  InstitutionalWorkHistoryFields,
  NoRowFields
> = {
  fields: { workHistory: {} },
};

const disciplinaryReportsConfig: SectionConfig<
  ParoleConductRecord[],
  never,
  DisciplinaryReportsFields,
  NoRowFields
> = {
  fields: {
    residentComments: {},
    reports: { fromAtlas: (reports) => reports },
  },
};

const securityThreatGroupConfig: SectionConfig<
  string | undefined,
  never,
  SecurityThreatGroupFields,
  NoRowFields
> = {
  fields: {
    residentComments: {},
    // An empty string records no affiliation, the same as a missing one.
    affiliations: { fromAtlas: (affiliations) => affiliations || null },
  },
};

const healthAssessmentsConfig: SectionConfig<
  HealthAssessmentsAtlas,
  never,
  HealthAssessmentsFields,
  NoRowFields
> = {
  fields: {
    physicalHealth: {},
    mentalHealthLevelOfCare: {
      fromAtlas: (atlas) => atlas.mentalHealthLevelOfCare,
    },
    assessments: {
      fromAtlas: (atlas) => atlas.assessments.map(withoutUndefined),
    },
  },
};

/**
 * Returns the Institutional Work History the report shows: the PHI's notes on
 * the resident's jobs, null until the PHI writes them.
 *
 * @param input - The report's Institutional Work History input, or undefined
 *   if the PHI has entered nothing in the section.
 */
export function resolveInstitutionalWorkHistory(
  input: InstitutionalWorkHistoryInput | undefined,
): ResolvedInstitutionalWorkHistory {
  return resolveSection(institutionalWorkHistoryConfig, undefined, input);
}

/**
 * Returns the DORs section the report shows: the DORs the profile shows,
 * read-only, and the resident's comments, null until the PHI writes them.
 *
 * For example, with two DORs on the profile and nothing from the PHI yet
 * (each DOR abridged to its date and offense):
 *
 *   resolves: reports           [2025-11-03 FIGHTING, 2024-06-18 THEFT]  ATLAS
 *             residentComments  null                                     ATLAS
 *
 * @param reports - The DORs the profile shows: the last three years', newest
 *   first.
 * @param input - The report's DORs input, or undefined if the PHI has entered
 *   nothing in the section.
 */
export function resolveDisciplinaryReports(
  reports: ParoleConductRecord[],
  input: DisciplinaryReportsInput | undefined,
): ResolvedDisciplinaryReports {
  return resolveSection(disciplinaryReportsConfig, reports, input);
}

/**
 * Returns the Gang/STG section the report shows: Atlas's affiliations,
 * read-only and null when Atlas records none, and the resident's comments,
 * null until the PHI writes them.
 *
 * @param affiliations - The resident's STG affiliations from the profile,
 *   group names joined by "; ", or undefined when there are none.
 * @param input - The report's Gang/STG input, or undefined if the PHI has
 *   entered nothing in the section.
 */
export function resolveSecurityThreatGroup(
  affiliations: string | undefined,
  input: SecurityThreatGroupInput | undefined,
): ResolvedSecurityThreatGroup {
  return resolveSection(securityThreatGroupConfig, affiliations, input);
}

/**
 * Returns the Health and Assessments section the report shows: the mental
 * health level of care and the assessments, read-only, and the PHI's notes on
 * physical health, null until the PHI writes them.
 *
 * @param atlas - The mental health level of care and the assessments, as the
 *   profile shows them.
 * @param input - The report's Health and Assessments input, or undefined if
 *   the PHI has entered nothing in the section.
 */
export function resolveHealthAssessments(
  atlas: HealthAssessmentsAtlas,
  input: HealthAssessmentsInput | undefined,
): ResolvedHealthAssessments {
  return resolveSection(healthAssessmentsConfig, atlas, input);
}
