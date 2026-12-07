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

import { ParoleBoardReport, ParoleCase } from "~datatypes";

import { resolveCaseNotes } from "../../../../ParoleStore/report/caseNotes";
import { resolveCriminalHistory } from "../../../../ParoleStore/report/criminalHistory";
import { resolveDescriptionOfCrimes } from "../../../../ParoleStore/report/descriptionOfCrimes";
import {
  resolveDisciplinaryReports,
  resolveHealthAssessments,
  resolveInstitutionalWorkHistory,
} from "../../../../ParoleStore/report/institutionalHistory";
import { resolveOffenseInformation } from "../../../../ParoleStore/report/offenseInformation";
import { resolvePastActions } from "../../../../ParoleStore/report/pastActions";
import { resolvePersonalHistory } from "../../../../ParoleStore/report/personalHistory";
import { resolveProgramming } from "../../../../ParoleStore/report/programming";
import {
  MissingRequiredField,
  missingRequiredFields,
} from "../../../../ParoleStore/report/requiredFields";
import { resolveSummary } from "../../../../ParoleStore/report/summary";
import type { ParoleConfig } from "../../../models/types";
import { usIdHasTaggableCaseNotes } from "./UsIdCaseNotesSection";
import { usIdVisibleDisciplinaryReports } from "./UsIdDisciplinaryReportsSection";
import {
  usIdAssessmentsOnFile,
  usIdMentalHealthLevelOfCare,
} from "./UsIdHealthAndAssessmentsSection";

/**
 * Returns the required fields Idaho's PHI report is missing, resolving each
 * section from the case and the report with the same resolvers and Atlas
 * helpers the case profile uses.
 *
 * @param caseDetail - The case the profile shows.
 * @param config - Idaho's paroleConfig, for its risk assessment tool set.
 * @param report - The report in progress, or undefined before the PHI's
 *   first edit creates it.
 */
export function usIdMissingRequiredFields(
  caseDetail: ParoleCase,
  config: ParoleConfig,
  report: ParoleBoardReport | undefined,
): MissingRequiredField[] {
  const sections = report?.sections;
  const { offenses } = caseDetail.offenseHistory;
  return missingRequiredFields(
    {
      offenseInformation: resolveOffenseInformation(
        offenses,
        sections?.offenseInformation,
      ),
      pastActions: resolvePastActions(sections?.pastActions),
      descriptionOfCrimes: resolveDescriptionOfCrimes(
        offenses,
        sections?.descriptionOfCrimes,
      ),
      institutionalWorkHistory: resolveInstitutionalWorkHistory(
        sections?.institutionalWorkHistory,
      ),
      programming: resolveProgramming(
        caseDetail.docPrograms,
        sections?.programming,
      ),
      disciplinaryReports: resolveDisciplinaryReports(
        usIdVisibleDisciplinaryReports(caseDetail.conductHistory),
        sections?.disciplinaryReports,
      ),
      caseNotes: resolveCaseNotes(caseDetail.caseNotes, sections?.caseNotes),
      healthAssessments: resolveHealthAssessments(
        {
          mentalHealthLevelOfCare: usIdMentalHealthLevelOfCare(
            caseDetail.riskAndNeedsFactors,
          ),
          assessments: usIdAssessmentsOnFile(
            caseDetail.riskAssessments,
            config.riskAssessmentConfig?.tools ?? [],
          ),
        },
        sections?.healthAssessments,
      ),
      criminalHistory: resolveCriminalHistory(sections?.criminalHistory),
      personalHistory: resolvePersonalHistory(sections?.personalHistory),
      summary: resolveSummary(sections?.summary),
    },
    report?.signature,
    usIdHasTaggableCaseNotes(caseDetail.caseNotes),
  );
}
