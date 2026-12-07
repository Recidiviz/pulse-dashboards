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
  ParoleBoardReportMode,
  ParoleBoardReportPresenter,
  reportRowFor,
} from "../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import { caseNoteReportRow } from "../../../../ParoleStore/report/caseNotes";
import { programRevertFields } from "../../../../ParoleStore/report/programming";
import type { ResolvedReportSections } from "../../../../ParoleStore/report/reportSections";
import {
  isFieldMissing,
  isMissingIn,
  MissingRequiredField,
} from "../../../../ParoleStore/report/requiredFields";
import type { UsIdInstitutionalHistoryReport } from "./UsIdInstitutionalHistorySection";

/**
 * Returns the PHI report's Institutional History sections for the case
 * profile's card, each with a callback that saves the PHI's input to the
 * report. Returns undefined if any of them is missing, as in a submitted
 * report that predates one, so the card shows today's read-only view rather
 * than part of the report.
 *
 * @param mode - How the profile shows the report.
 * @param sections - The report's sections, from
 *   ParoleBoardReportPresenter.sections.
 * @param presenter - The report's presenter, for its writers. The examples
 *   pass a stand-in that keeps the sections in local state.
 * @param missing - The report's missing required fields, which the review
 *   page marks Missing. Empty everywhere else.
 */
export function institutionalHistoryReport(
  mode: ParoleBoardReportMode,
  sections: Partial<ResolvedReportSections>,
  presenter: Pick<
    ParoleBoardReportPresenter,
    | "setFieldValue"
    | "setRowValues"
    | "revertRowValue"
    | "removeRow"
    | "deleteRow"
  >,
  missing: MissingRequiredField[] = [],
): UsIdInstitutionalHistoryReport | undefined {
  const {
    institutionalWorkHistory,
    programming,
    disciplinaryReports,
    caseNotes,
    securityThreatGroup,
    healthAssessments,
  } = sections;
  if (
    !institutionalWorkHistory ||
    !programming ||
    !disciplinaryReports ||
    !caseNotes ||
    !securityThreatGroup ||
    !healthAssessments
  ) {
    return undefined;
  }

  return {
    mode,
    workHistory: institutionalWorkHistory,
    onSaveWorkHistory: (value) =>
      presenter.setFieldValue("institutionalWorkHistory", "workHistory", value),
    workHistoryMissing: isFieldMissing(
      missing,
      "institutionalWorkHistory",
      "workHistory",
    ),
    programming: {
      section: programming,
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
      section: disciplinaryReports,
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
      section: caseNotes,
      onTag: (note, tag) =>
        presenter.setRowValues("caseNotes", caseNoteReportRow(note), { tag }),
      onUntag: (noteId) => presenter.deleteRow("caseNotes", noteId),
      tagMissing: isFieldMissing(missing, "caseNotes", "tag"),
    },
    securityThreatGroup: {
      section: securityThreatGroup,
      onSaveComments: (value) =>
        presenter.setFieldValue(
          "securityThreatGroup",
          "residentComments",
          value,
        ),
    },
    healthAssessments: {
      section: healthAssessments,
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
