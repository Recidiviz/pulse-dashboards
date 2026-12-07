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
  ParoleBoardReport,
  ParoleBoardReportSectionKey,
  ParoleCaseNote,
  ParoleConductRecord,
  ParoleDocProgram,
  ParoleHearingHistoryEntry,
  ParoleOffense,
} from "~datatypes";

import { resolveCaseNotes, ResolvedCaseNotes } from "./caseNotes";
import {
  resolveCommunityReentryPlan,
  ResolvedCommunityReentryPlan,
} from "./communityReentryPlan";
import {
  resolveCriminalHistory,
  ResolvedCriminalHistory,
} from "./criminalHistory";
import {
  ResolvedDescriptionOfCrimes,
  resolveDescriptionOfCrimes,
} from "./descriptionOfCrimes";
import {
  ResolvedHearingHistory,
  resolveHearingHistory,
} from "./hearingHistory";
import {
  HealthAssessmentsAtlas,
  ResolvedDisciplinaryReports,
  ResolvedHealthAssessments,
  ResolvedInstitutionalWorkHistory,
  resolveDisciplinaryReports,
  ResolvedSecurityThreatGroup,
  resolveHealthAssessments,
  resolveInstitutionalWorkHistory,
  resolveSecurityThreatGroup,
} from "./institutionalHistory";
import {
  ResolvedOffenseInformation,
  resolveOffenseInformation,
} from "./offenseInformation";
import { ResolvedPastActions, resolvePastActions } from "./pastActions";
import {
  ResolvedPersonalHistory,
  resolvePersonalHistory,
} from "./personalHistory";
import { ResolvedProgramming, resolveProgramming } from "./programming";
import { ResolvedSummary, resolveSummary } from "./summary";

/**
 * The Atlas data the PHI report resolves from, narrowed to what the case
 * profile shows. A submitted report freezes these values, so each one has to
 * be exactly what the PHI saw, such as only the DORs the profile lists rather
 * than every DOR on file.
 */
export type ReportAtlasData = {
  offenses: ParoleOffense[];
  programs: ParoleDocProgram[];
  disciplinaryReports: ParoleConductRecord[];
  caseNotes: ParoleCaseNote[] | undefined;
  // Whether the case notes list shows a note the PHI can tag. The report
  // needs a tagged note only when there's one to tag.
  hasTaggableCaseNotes: boolean;
  // The groups Atlas records the resident as affiliated with, joined by "; ".
  securityThreatGroup: string | undefined;
  healthAssessments: HealthAssessmentsAtlas;
  hearingHistory: ParoleHearingHistoryEntry[];
};

type ResolvedSectionsByKey = {
  offenseInformation: ResolvedOffenseInformation;
  pastActions: ResolvedPastActions;
  descriptionOfCrimes: ResolvedDescriptionOfCrimes;
  institutionalWorkHistory: ResolvedInstitutionalWorkHistory;
  programming: ResolvedProgramming;
  disciplinaryReports: ResolvedDisciplinaryReports;
  caseNotes: ResolvedCaseNotes;
  securityThreatGroup: ResolvedSecurityThreatGroup;
  healthAssessments: ResolvedHealthAssessments;
  criminalHistory: ResolvedCriminalHistory;
  personalHistory: ResolvedPersonalHistory;
  hearingHistory: ResolvedHearingHistory;
  communityReentryPlan: ResolvedCommunityReentryPlan;
  summary: ResolvedSummary;
};

/**
 * Every report section's resolved output, keyed by its key in the report. It
 * maps over the report schema's section keys, so a section added to the
 * schema fails the type check until ResolvedSectionsByKey and
 * resolveReportSections resolve it too.
 */
export type ResolvedReportSections = {
  [Key in ParoleBoardReportSectionKey]: ResolvedSectionsByKey[Key];
};

/**
 * Resolves every section of the PHI report from the Atlas data and the PHI's
 * input, with each section's own resolver. The case profile renders these
 * sections, so anything that needs what the PHI sees, such as submitting the
 * report, should read them rather than resolving a section itself.
 *
 * @param atlas - The Atlas data the report resolves from.
 * @param sections - The report's sections, or undefined when there is no
 *   report to read yet, such as before the PHI's first edit creates it.
 */
export function resolveReportSections(
  atlas: ReportAtlasData,
  sections: ParoleBoardReport["sections"] | undefined,
): ResolvedReportSections {
  return {
    offenseInformation: resolveOffenseInformation(
      atlas.offenses,
      sections?.offenseInformation,
    ),
    pastActions: resolvePastActions(sections?.pastActions),
    descriptionOfCrimes: resolveDescriptionOfCrimes(
      atlas.offenses,
      sections?.descriptionOfCrimes,
    ),
    institutionalWorkHistory: resolveInstitutionalWorkHistory(
      sections?.institutionalWorkHistory,
    ),
    programming: resolveProgramming(atlas.programs, sections?.programming),
    disciplinaryReports: resolveDisciplinaryReports(
      atlas.disciplinaryReports,
      sections?.disciplinaryReports,
    ),
    caseNotes: resolveCaseNotes(atlas.caseNotes, sections?.caseNotes),
    securityThreatGroup: resolveSecurityThreatGroup(
      atlas.securityThreatGroup,
      sections?.securityThreatGroup,
    ),
    healthAssessments: resolveHealthAssessments(
      atlas.healthAssessments,
      sections?.healthAssessments,
    ),
    criminalHistory: resolveCriminalHistory(sections?.criminalHistory),
    personalHistory: resolvePersonalHistory(sections?.personalHistory),
    hearingHistory: resolveHearingHistory(
      atlas.hearingHistory,
      sections?.hearingHistory,
    ),
    communityReentryPlan: resolveCommunityReentryPlan(
      sections?.communityReentryPlan,
    ),
    summary: resolveSummary(sections?.summary),
  };
}
