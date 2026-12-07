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

import { ParoleBoardReportMode } from "../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import { ResolvedInstitutionalWorkHistory } from "../../../../ParoleStore/report/institutionalHistory";
import type { ParoleConfig } from "../../../models/types";
import { ParoleSectionTitle } from "../ParoleCaseProfileStyles";
import { ReportLongTextField } from "./report/ReportLongTextField";
import {
  UsIdCaseNotesReport,
  UsIdCaseNotesSection,
} from "./UsIdCaseNotesSection";
import {
  UsIdDisciplinaryReportsReport,
  UsIdDisciplinaryReportsSection,
} from "./UsIdDisciplinaryReportsSection";
import {
  UsIdHealthAndAssessmentsReport,
  UsIdHealthAndAssessmentsSection,
} from "./UsIdHealthAndAssessmentsSection";
import { UsIdProgrammingReport } from "./UsIdProgrammingReportSection";
import { UsIdProgrammingSection } from "./UsIdProgrammingSection";
import { UsIdStgReport, UsIdStgSection } from "./UsIdStgSection";

/**
 * What the card needs to show the PHI report's Institutional History
 * sections: each section the report resolved, and how to save the PHI's text
 * in it. The card passes the mode on to each subsection.
 */
export type UsIdInstitutionalHistoryReport = {
  mode: ParoleBoardReportMode;
  workHistory: ResolvedInstitutionalWorkHistory;
  onSaveWorkHistory: (value: string | null) => Promise<void>;
  // Whether the work history box is empty, which the review page marks
  // Missing.
  workHistoryMissing?: boolean;
  programming: Omit<UsIdProgrammingReport, "mode">;
  disciplinaryReports: Omit<UsIdDisciplinaryReportsReport, "mode">;
  caseNotes: Omit<UsIdCaseNotesReport, "mode">;
  securityThreatGroup: Omit<UsIdStgReport, "mode">;
  healthAssessments: Omit<UsIdHealthAndAssessmentsReport, "mode">;
};

/**
 * US_ID's Institutional History card. The V1 design folds what were four
 * separate cards into this one, as subsections. With the PHI report, the card
 * opens with an Institutional Work History box, the Programming, DORs,
 * Gang/STG, and Health and Assessments subsections show the report's
 * sections, and the PHI tags case notes to put them in the report.
 *
 * @param caseDetail - The case whose institutional record to show.
 * @param config - Idaho's paroleConfig, for its conduct classification colors
 *   and risk assessment tool set.
 * @param report - The PHI report's Institutional History sections, or
 *   undefined when the profile shows no report.
 */
export function UsIdInstitutionalHistorySection({
  caseDetail,
  config,
  report,
}: {
  caseDetail: ParoleCase;
  config: ParoleConfig;
  report?: UsIdInstitutionalHistoryReport;
}) {
  return (
    <>
      <ParoleSectionTitle>Institutional History</ParoleSectionTitle>
      {report && (
        <ReportLongTextField
          mode={report.mode}
          label="Institutional Work History"
          value={report.workHistory.fields.workHistory.value}
          onSave={report.onSaveWorkHistory}
          maxLength={1000}
          placeholder="Enter notes"
          missing={report.workHistoryMissing}
        />
      )}
      <UsIdProgrammingSection
        docPrograms={caseDetail.docPrograms}
        edovoPrograms={caseDetail.edovoPrograms}
        report={report && { mode: report.mode, ...report.programming }}
      />
      <UsIdDisciplinaryReportsSection
        conductHistory={caseDetail.conductHistory}
        conductClassificationColors={
          config.conductHistoryConfig.classificationColors
        }
        report={report && { mode: report.mode, ...report.disciplinaryReports }}
      />
      <UsIdCaseNotesSection
        caseNotes={caseDetail.caseNotes}
        report={report && { mode: report.mode, ...report.caseNotes }}
      />
      <UsIdStgSection
        stg={caseDetail.stg}
        report={report && { mode: report.mode, ...report.securityThreatGroup }}
      />
      <UsIdHealthAndAssessmentsSection
        riskAssessments={caseDetail.riskAssessments}
        riskAndNeedsFactors={caseDetail.riskAndNeedsFactors}
        tools={config.riskAssessmentConfig?.tools ?? []}
        report={report && { mode: report.mode, ...report.healthAssessments }}
      />
    </>
  );
}
