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

import {
  ParoleBoardReportMode,
  ParoleBoardReportPresenter,
  reportRowFor,
} from "../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import {
  caseNoteReportRow,
  resolveCaseNotes,
} from "../../../../ParoleStore/report/caseNotes";
import {
  resolveDisciplinaryReports,
  resolveHealthAssessments,
  resolveInstitutionalWorkHistory,
  resolveSecurityThreatGroup,
} from "../../../../ParoleStore/report/institutionalHistory";
import {
  programRevertFields,
  resolveProgramming,
} from "../../../../ParoleStore/report/programming";
import {
  isFieldMissing,
  isMissingIn,
  MissingRequiredField,
} from "../../../../ParoleStore/report/requiredFields";
import type { ParoleConfig } from "../../../models/types";
import { usIdVisibleDisciplinaryReports } from "./UsIdDisciplinaryReportsSection";
import {
  usIdAssessmentsOnFile,
  usIdMentalHealthLevelOfCare,
} from "./UsIdHealthAndAssessmentsSection";
import type { UsIdInstitutionalHistoryReport } from "./UsIdInstitutionalHistorySection";

/**
 * Returns the PHI report's Institutional History sections for the case
 * profile's card, each with a callback that saves the PHI's text to the
 * report. The DORs, level of care, and assessments come from the same helpers
 * the subsections use, so the report keeps exactly what the PHI saw.
 *
 * Call it while rendering an observer component, so the component re-renders
 * when the report changes.
 *
 * @param mode - How the profile shows the report.
 * @param presenter - The report's presenter. The examples pass a stand-in
 *   that keeps the sections in local state.
 * @param caseDetail - The case the profile shows.
 * @param config - Idaho's paroleConfig, for its risk assessment tool set.
 * @param missing - The report's missing required fields, which the review
 *   page marks Missing. Empty everywhere else.
 */
export function institutionalHistoryReport(
  mode: ParoleBoardReportMode,
  presenter: { report?: Pick<ParoleBoardReport, "sections"> } & Pick<
    ParoleBoardReportPresenter,
    | "setFieldValue"
    | "setRowValues"
    | "revertRowValue"
    | "removeRow"
    | "deleteRow"
  >,
  caseDetail: ParoleCase,
  config: ParoleConfig,
  missing: MissingRequiredField[] = [],
): UsIdInstitutionalHistoryReport {
  const sections = presenter.report?.sections;

  return {
    mode,
    workHistory: resolveInstitutionalWorkHistory(
      sections?.institutionalWorkHistory,
    ),
    onSaveWorkHistory: (value) =>
      presenter.setFieldValue("institutionalWorkHistory", "workHistory", value),
    workHistoryMissing: isFieldMissing(
      missing,
      "institutionalWorkHistory",
      "workHistory",
    ),
    programming: {
      section: resolveProgramming(
        caseDetail.docPrograms,
        sections?.programming,
      ),
      onSaveRow: (row, changes) =>
        presenter.setRowValues("programming", reportRowFor(row), changes),
      onRevert: (row, field) =>
        presenter.revertRowValue(
          "programming",
          row.id,
          ...programRevertFields(row, field),
        ),
      onRemove: (row) => presenter.removeRow("programming", row),
      onSaveComments: (value) =>
        presenter.setFieldValue("programming", "residentComments", value),
      isMissing: isMissingIn(missing, "programming"),
    },
    disciplinaryReports: {
      section: resolveDisciplinaryReports(
        usIdVisibleDisciplinaryReports(caseDetail.conductHistory),
        sections?.disciplinaryReports,
      ),
      onSaveComments: (value) =>
        presenter.setFieldValue(
          "disciplinaryReports",
          "residentComments",
          value,
        ),
      commentsMissing: isFieldMissing(
        missing,
        "disciplinaryReports",
        "residentComments",
      ),
    },
    caseNotes: {
      section: resolveCaseNotes(caseDetail.caseNotes, sections?.caseNotes),
      onTag: (note, tag) =>
        presenter.setRowValues("caseNotes", caseNoteReportRow(note), { tag }),
      onUntag: (noteId) => presenter.deleteRow("caseNotes", noteId),
      tagMissing: isFieldMissing(missing, "caseNotes", "tag"),
    },
    securityThreatGroup: {
      section: resolveSecurityThreatGroup(
        caseDetail.stg,
        sections?.securityThreatGroup,
      ),
      onSaveComments: (value) =>
        presenter.setFieldValue(
          "securityThreatGroup",
          "residentComments",
          value,
        ),
    },
    healthAssessments: {
      section: resolveHealthAssessments(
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
      onSavePhysicalHealth: (value) =>
        presenter.setFieldValue("healthAssessments", "physicalHealth", value),
      physicalHealthMissing: isFieldMissing(
        missing,
        "healthAssessments",
        "physicalHealth",
      ),
    },
  };
}
