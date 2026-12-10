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

import { ParoleBoardReport } from "~datatypes";

import { ResolvedCaseNotes } from "./caseNotes";
import { ResolvedCriminalHistory } from "./criminalHistory";
import { ResolvedDescriptionOfCrimes } from "./descriptionOfCrimes";
import {
  ResolvedDisciplinaryReports,
  ResolvedHealthAssessments,
  ResolvedInstitutionalWorkHistory,
} from "./institutionalHistory";
import { ResolvedOffenseInformation } from "./offenseInformation";
import { ResolvedPastActions } from "./pastActions";
import { ResolvedPersonalHistory } from "./personalHistory";
import { ResolvedProgramming } from "./programming";
import { ResolvedField } from "./resolveSection";
import { ResolvedSummary } from "./summary";

/**
 * The resolved report sections that have required fields. Gang/STG, Hearing
 * History, and the Community Reentry Plan have none.
 */
export type RequiredFieldSections = {
  offenseInformation: ResolvedOffenseInformation;
  pastActions: ResolvedPastActions;
  descriptionOfCrimes: ResolvedDescriptionOfCrimes;
  institutionalWorkHistory: ResolvedInstitutionalWorkHistory;
  programming: ResolvedProgramming;
  disciplinaryReports: ResolvedDisciplinaryReports;
  caseNotes: ResolvedCaseNotes;
  healthAssessments: ResolvedHealthAssessments;
  criminalHistory: ResolvedCriminalHistory;
  personalHistory: ResolvedPersonalHistory;
  summary: ResolvedSummary;
};

/** A required field the report is missing. */
export type MissingRequiredField = {
  // The section's key in the report, or "signature" for the report's
  // signature.
  section: keyof RequiredFieldSections | "signature";
  field: string;
  // The row the field belongs to, for a field each row requires.
  rowId?: string;
};

/**
 * Whether a required field is missing, given its name and, for a field each
 * row requires, the row's id. The review page marks each one Missing.
 */
export type IsMissing = (field: string, rowId?: string) => boolean;

/**
 * Returns whether one field is on a missingRequiredFields list.
 *
 * @param missing - The report's missing required fields.
 * @param section - The field's section key in the report, or "signature".
 * @param field - The field's name.
 * @param rowId - The row the field belongs to, for a field each row requires.
 */
export function isFieldMissing(
  missing: MissingRequiredField[],
  section: MissingRequiredField["section"],
  field: string,
  rowId?: string,
): boolean {
  return missing.some(
    (entry) =>
      entry.section === section &&
      entry.field === field &&
      entry.rowId === rowId,
  );
}

/**
 * Returns whether each field of one section is on a missingRequiredFields
 * list, for a section whose components mark more than one field or row
 * Missing.
 *
 * @param missing - The report's missing required fields.
 * @param section - The section's key in the report.
 */
export function isMissingIn(
  missing: MissingRequiredField[],
  section: MissingRequiredField["section"],
): IsMissing {
  return (field, rowId) => isFieldMissing(missing, section, field, rowId);
}

type FieldsOf<Fields> = {
  [Name in keyof Fields]: ResolvedField<Fields[Name]>;
};

// Text holding only spaces doesn't count as filled in.
function isFilledIn(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  return typeof value !== "string" || value.trim() !== "";
}

/**
 * Lists the required fields the PHI report is missing, in the order the
 * report shows them. Publish Report stays disabled until the list is empty.
 * A field counts as filled in when it has a value from Atlas or from the PHI,
 * so an instant offense's sentencing date from Atlas counts, and so does a
 * program's status mapped from Atlas's.
 *
 * For example, for a report where the PHI hasn't answered Victim, left a past
 * action's notes empty, and hasn't signed, the list is:
 *
 *   { section: "offenseInformation", field: "victim" }
 *   { section: "pastActions", field: "notes", rowId: "phi_1793800120000_a1b2" }
 *   { section: "signature", field: "name" }
 *   { section: "signature", field: "title" }
 *
 * A section that needs at least one row, as Case Notes needs a tagged note,
 * reports its missing row with no rowId.
 *
 * @param sections - The report's sections, as the case profile resolves them.
 * @param signature - The report's signature, or undefined before the PHI
 *   signs.
 * @param hasTaggableCaseNotes - Whether the case notes list shows a note the
 *   PHI can tag. The report needs a tagged note only when there's one to tag.
 */
export function missingRequiredFields(
  sections: RequiredFieldSections,
  signature: ParoleBoardReport["signature"] | undefined,
  hasTaggableCaseNotes: boolean,
): MissingRequiredField[] {
  const missing: MissingRequiredField[] = [];

  function requireFields<Fields>(
    section: MissingRequiredField["section"],
    fields: FieldsOf<Fields>,
    names: Array<keyof Fields & string>,
    rowId?: string,
  ) {
    names.forEach((name) => {
      if (!isFilledIn(fields[name].value)) {
        missing.push({ section, field: name, ...(rowId && { rowId }) });
      }
    });
  }

  const {
    offenseInformation,
    pastActions,
    descriptionOfCrimes,
    institutionalWorkHistory,
    programming,
    disciplinaryReports,
    caseNotes,
    healthAssessments,
    criminalHistory,
    personalHistory,
    summary,
  } = sections;

  requireFields("offenseInformation", offenseInformation.fields, [
    "psychologicalEvaluation",
    "victim",
  ]);
  offenseInformation.rows.forEach((row) =>
    requireFields("offenseInformation", row.fields, ["sentencingDate"], row.id),
  );

  pastActions.rows.forEach((row) =>
    requireFields("pastActions", row.fields, ["date", "notes"], row.id),
  );

  descriptionOfCrimes.rows.forEach((row) =>
    requireFields(
      "descriptionOfCrimes",
      row.fields,
      ["description", "residentComments"],
      row.id,
    ),
  );

  requireFields("institutionalWorkHistory", institutionalWorkHistory.fields, [
    "workHistory",
  ]);

  // Atlas fills in an Atlas program's name, and a program the PHI adds starts
  // without one. Every program needs a date, since Atlas can have none for
  // the status the row shows, such as an end date for a program the PHI
  // marked Completed.
  programming.rows.forEach((row) =>
    requireFields(
      "programming",
      row.fields,
      row.status === "ADDED_BY_PHI"
        ? ["program", "status", "date"]
        : ["status", "date"],
      row.id,
    ),
  );
  requireFields("programming", programming.fields, ["residentComments"]);

  if ((disciplinaryReports.fields.reports.value ?? []).length > 0) {
    requireFields("disciplinaryReports", disciplinaryReports.fields, [
      "residentComments",
    ]);
  }

  if (hasTaggableCaseNotes && caseNotes.rows.length === 0) {
    missing.push({ section: "caseNotes", field: "tag" });
  }

  requireFields("healthAssessments", healthAssessments.fields, [
    "physicalHealth",
  ]);

  criminalHistory.rows.forEach((row) =>
    requireFields(
      "criminalHistory",
      row.fields,
      ["date", "jurisdictionAndCaseNumber", "crime", "disposition"],
      row.id,
    ),
  );

  requireFields("personalHistory", personalHistory.fields, [
    "socialHistory",
    "relationships",
    "education",
    "occupation",
  ]);
  personalHistory.rows.forEach((row) =>
    requireFields("personalHistory", row.fields, ["substance"], row.id),
  );

  requireFields("summary", summary.fields, [
    "summary",
    "fourthAmendmentWaiver",
  ]);

  if (!isFilledIn(signature?.name)) {
    missing.push({ section: "signature", field: "name" });
  }
  if (!isFilledIn(signature?.title)) {
    missing.push({ section: "signature", field: "title" });
  }

  return missing;
}
