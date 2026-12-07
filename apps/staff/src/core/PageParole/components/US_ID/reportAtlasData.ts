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

import { ParoleCase } from "~datatypes";

import type { ReportAtlasData } from "../../../../ParoleStore/report/reportSections";
import type { ParoleConfig } from "../../../models/types";
import { usIdHasTaggableCaseNotes } from "./UsIdCaseNotesSection";
import { usIdVisibleDisciplinaryReports } from "./UsIdDisciplinaryReportsSection";
import {
  usIdAssessmentsOnFile,
  usIdMentalHealthLevelOfCare,
} from "./UsIdHealthAndAssessmentsSection";

/**
 * Returns the Atlas data Idaho's PHI report resolves from. The DORs, level of
 * care, and assessments come from the same helpers the profile's subsections
 * use, so the report holds exactly what the PHI saw: DORs from the last three
 * years, and each tracked tool's latest assessment.
 *
 * @param caseDetail - The case the profile shows.
 * @param config - Idaho's paroleConfig, for its risk assessment tool set.
 */
export function usIdReportAtlasData(
  caseDetail: ParoleCase,
  config: ParoleConfig,
): ReportAtlasData {
  return {
    offenses: caseDetail.offenseHistory.offenses,
    programs: caseDetail.docPrograms,
    disciplinaryReports: usIdVisibleDisciplinaryReports(
      caseDetail.conductHistory,
    ),
    caseNotes: caseDetail.caseNotes,
    hasTaggableCaseNotes: usIdHasTaggableCaseNotes(caseDetail.caseNotes),
    securityThreatGroup: caseDetail.stg,
    healthAssessments: {
      mentalHealthLevelOfCare: usIdMentalHealthLevelOfCare(
        caseDetail.riskAndNeedsFactors,
      ),
      assessments: usIdAssessmentsOnFile(
        caseDetail.riskAssessments,
        config.riskAssessmentConfig?.tools ?? [],
      ),
    },
    hearingHistory: caseDetail.hearingHistory ?? [],
  };
}
