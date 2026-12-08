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

import { Timestamp } from "firebase/firestore";
import { z } from "zod";

/**
 * A timestamp on a report document: a Firestore Timestamp, or a Date in tests
 * and offline fixtures. Read report documents with serverTimestamps:
 * "estimate", so a serverTimestamp() write that is still pending also arrives
 * as a Timestamp rather than null.
 */
const firestoreTimestampSchema = z.union([z.instanceof(Timestamp), z.date()]);

// The Firestore rules for paroleBoardReports compare status against these
// exact values.
export const PAROLE_BOARD_REPORT_STATUS = z.enum([
  "IN_PROGRESS",
  "SUBMITTED",
  "ARCHIVED",
]);
export type ParoleBoardReportStatus = z.infer<
  typeof PAROLE_BOARD_REPORT_STATUS
>;

/**
 * A value a Pre-Hearing Investigator (PHI) entered, either in a field Atlas
 * does not have or as a correction of an Atlas value. A null value means the
 * PHI cleared the field. A field with no entry at all shows its Atlas value.
 *
 * @param valueSchema - The schema for the value the PHI entered.
 */
export function phiValueSchema<T extends z.ZodTypeAny>(valueSchema: T) {
  return z.object({
    value: valueSchema.nullable(),
    updatedBy: z.string(),
    updatedAt: firestoreTimestampSchema,
  });
}

/**
 * The PHI's input for one row of a section, such as one instant offense.
 * Writers set source on the row's first edit, along with atlasLabel for a row
 * that came from Atlas.
 *
 * @param fields - The row's editable fields, each a phiValueSchema marked
 *   optional.
 * @param atlasCopy - The schema for a copy of the row's Atlas data, for a
 *   section that shows a row from its copy once it leaves Atlas, such as a
 *   tagged case note. Other sections leave it out, and their rows carry no
 *   copy.
 */
export function reportRowEntrySchema<
  Fields extends z.ZodRawShape,
  Copy extends z.ZodTypeAny = z.ZodUndefined,
>(fields: Fields, atlasCopy?: Copy) {
  return z.object({
    // ATLAS for a row keyed by its Atlas id, PHI for a row the PHI added.
    source: z.enum(["ATLAS", "PHI"]),
    // A label copied from Atlas, so the row can still be named after it drops
    // out of Atlas.
    atlasLabel: z.string().optional(),
    // A copy of the row's Atlas data, which writers refresh with every edit,
    // so the row can still be shown in full after it drops out of Atlas.
    atlasCopy: (atlasCopy ?? z.undefined()).optional() as z.ZodOptional<Copy>,
    // Set when the PHI removes an Atlas row. Undo deletes it.
    removed: z
      .object({ by: z.string(), at: firestoreTimestampSchema })
      .optional(),
    fields: z.object(fields).optional(),
  });
}

/**
 * The PHI's input for one section of the report: fields that belong to the
 * section as a whole, and rows keyed by their Atlas id, or by a generated id
 * for a row the PHI added.
 *
 * @param fields - The section-level fields, each a phiValueSchema marked
 *   optional.
 * @param rowFields - The fields on each row, each a phiValueSchema marked
 *   optional.
 * @param atlasCopy - The schema for each row's copy of its Atlas data, for a
 *   section that keeps one. See reportRowEntrySchema.
 */
export function reportSectionInputSchema<
  Fields extends z.ZodRawShape,
  RowFields extends z.ZodRawShape,
  Copy extends z.ZodTypeAny = z.ZodUndefined,
>(fields: Fields, rowFields: RowFields, atlasCopy?: Copy) {
  return z.object({
    fields: z.object(fields).optional(),
    rows: z
      .record(z.string(), reportRowEntrySchema(rowFields, atlasCopy))
      .optional(),
  });
}

export const PAROLE_REPORT_PSYCHOLOGICAL_EVALUATION = z.enum(["YES", "NO"]);
export type ParoleReportPsychologicalEvaluation = z.infer<
  typeof PAROLE_REPORT_PSYCHOLOGICAL_EVALUATION
>;

// Reports saved before Psychological Evaluation offered Yes and No can hold
// its old placeholder, NONE. It reads as null, the value of a cleared field, so
// the report still loads and the PHI picks an answer again.
const storedPsychologicalEvaluationSchema =
  PAROLE_REPORT_PSYCHOLOGICAL_EVALUATION.or(
    z.literal("NONE").transform(() => null),
  );

export const PAROLE_REPORT_VICTIM = z.enum(["YES", "NO"]);
export type ParoleReportVictim = z.infer<typeof PAROLE_REPORT_VICTIM>;

/**
 * Offense Information: the Case Details fields, and one row per instant
 * offense keyed by the original Atlas SentenceId of its sentence
 * (originalSentenceExternalId), which stays the same when Atlas corrects the
 * sentence.
 */
export const offenseInformationInputSchema = reportSectionInputSchema(
  {
    psychologicalEvaluation: phiValueSchema(
      storedPsychologicalEvaluationSchema,
    ).optional(),
    victim: phiValueSchema(PAROLE_REPORT_VICTIM).optional(),
  },
  {
    sentencingDate: phiValueSchema(z.string().date()).optional(),
  },
);
export type OffenseInformationInput = z.infer<
  typeof offenseInformationInputSchema
>;

// A month and year, such as "2015-03", for a field where the PHI picks a month
// rather than a day.
const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Expected a month as YYYY-MM");

/**
 * Past Actions: events in the resident's history that the PHI enters, one row
 * per event. Atlas has no source for them, so every row is one the PHI added.
 */
export const pastActionsInputSchema = reportSectionInputSchema(
  {},
  {
    date: phiValueSchema(monthSchema).optional(),
    // The input limits notes to 250 characters. The schema doesn't, because a
    // note that failed validation would make the whole report fail to parse.
    notes: phiValueSchema(z.string()).optional(),
  },
);
export type PastActionsInput = z.infer<typeof pastActionsInputSchema>;

/**
 * Description of Crime(s): the PHI's description of each instant offense and
 * the resident's comments on it, one row per offense, keyed the same way as
 * Offense Information. Atlas has neither, and the PHI can't add or remove an
 * offense, so every row is an instant offense from Atlas.
 */
export const descriptionOfCrimesInputSchema = reportSectionInputSchema(
  {},
  {
    // The inputs limit each box to 1,500 characters. The schema doesn't, for
    // the same reason as Past Actions' notes.
    description: phiValueSchema(z.string()).optional(),
    residentComments: phiValueSchema(z.string()).optional(),
  },
);
export type DescriptionOfCrimesInput = z.infer<
  typeof descriptionOfCrimesInputSchema
>;

/**
 * Institutional Work History: the PHI's notes on the jobs the resident held
 * while incarcerated. Atlas has no source for them, and the section has no
 * rows.
 */
export const institutionalWorkHistoryInputSchema = reportSectionInputSchema(
  {
    // The input limits the box to 1,000 characters. The schema doesn't, for
    // the same reason as Past Actions' notes.
    workHistory: phiValueSchema(z.string()).optional(),
  },
  {},
);
export type InstitutionalWorkHistoryInput = z.infer<
  typeof institutionalWorkHistoryInputSchema
>;

// The statuses a PHI can give a program. Each of Atlas's statuses maps onto
// one of them, or onto none, as Suspended does. Every reason Atlas gives for a
// removal, such as "REMOVED: DISCIPLINARY", is REMOVED.
export const PAROLE_REPORT_PROGRAM_STATUS = z.enum([
  "ENROLLED",
  "WAITLISTED",
  "REMOVED",
  "COMPLETED",
]);
export type ParoleReportProgramStatus = z.infer<
  typeof PAROLE_REPORT_PROGRAM_STATUS
>;

/**
 * Programming: one row per program enrollment, keyed by its Atlas enrollment
 * ID, or by a generated ID for a program the PHI added, and the resident's
 * comments on their programming. The PHI can correct any value on a row from
 * Atlas, and remove the row.
 */
export const programmingInputSchema = reportSectionInputSchema(
  {
    // The input limits the comments to 1,500 characters. The schema doesn't,
    // for the same reason as Past Actions' notes.
    residentComments: phiValueSchema(z.string()).optional(),
  },
  {
    // The input limits the name to 150 characters, for the same reason.
    program: phiValueSchema(z.string()).optional(),
    status: phiValueSchema(PAROLE_REPORT_PROGRAM_STATUS).optional(),
    // Which date this is follows the row's status: the start date for
    // ENROLLED, the waitlist date for WAITLISTED, and the end date for
    // REMOVED and COMPLETED.
    date: phiValueSchema(z.string().date()).optional(),
    // Whether the resident has to complete the program before release.
    currentlyAssigned: phiValueSchema(z.boolean()).optional(),
  },
);
export type ProgrammingInput = z.infer<typeof programmingInputSchema>;

/**
 * Disciplinary Offense Reports (DORs): the resident's comments on their DORs.
 * The DORs themselves are read-only Atlas data, so the report stores only the
 * comments.
 */
export const disciplinaryReportsInputSchema = reportSectionInputSchema(
  {
    // The input limits the comments to 1,500 characters. The schema doesn't,
    // for the same reason as Past Actions' notes.
    residentComments: phiValueSchema(z.string()).optional(),
  },
  {},
);
export type DisciplinaryReportsInput = z.infer<
  typeof disciplinaryReportsInputSchema
>;

// The tags a PHI can give a case note to put it in the report, shown as
// Facility Notes and Disciplinary Notes.
export const PAROLE_REPORT_CASE_NOTE_TAG = z.enum(["FACILITY", "DISCIPLINARY"]);
export type ParoleReportCaseNoteTag = z.infer<
  typeof PAROLE_REPORT_CASE_NOTE_TAG
>;

/**
 * A tagged case note's copy of itself, which keeps the note in the report
 * after it ages out of the profile or Atlas strikes it out. Dates are
 * YYYY-MM-DD.
 */
export const caseNoteCopySchema = z.object({
  date: z.string(),
  type: z.string(),
  contactTypes: z.array(z.string()),
  contactTypeCodes: z.array(z.string()),
  body: z.string(),
});
export type CaseNoteCopy = z.infer<typeof caseNoteCopySchema>;

/**
 * Case Notes: the PHI's tag on each case note they put in the report, one row
 * per tagged note, keyed by the note's Atlas ID. A note carries one tag at
 * most, and an untagged note has no row. Each row keeps a copy of its note.
 */
export const caseNotesInputSchema = reportSectionInputSchema(
  {},
  {
    tag: phiValueSchema(PAROLE_REPORT_CASE_NOTE_TAG).optional(),
  },
  caseNoteCopySchema,
);
export type CaseNotesInput = z.infer<typeof caseNotesInputSchema>;

/**
 * Gang/Security Threat Group (STG): the resident's comments on their STG
 * status. The status itself is read-only Atlas data, so the report stores
 * only the comments.
 */
export const securityThreatGroupInputSchema = reportSectionInputSchema(
  {
    // The input limits the comments to 1,000 characters. The schema doesn't,
    // for the same reason as Past Actions' notes.
    residentComments: phiValueSchema(z.string()).optional(),
  },
  {},
);
export type SecurityThreatGroupInput = z.infer<
  typeof securityThreatGroupInputSchema
>;

/**
 * Health and Assessments: the PHI's notes on the resident's physical health.
 * The mental health level of care and the assessments are read-only Atlas
 * data, so the report stores only the notes.
 */
export const healthAssessmentsInputSchema = reportSectionInputSchema(
  {
    // The input limits the notes to 1,000 characters. The schema doesn't, for
    // the same reason as Past Actions' notes.
    physicalHealth: phiValueSchema(z.string()).optional(),
  },
  {},
);
export type HealthAssessmentsInput = z.infer<
  typeof healthAssessmentsInputSchema
>;

// Whether the PHI contacted the prosecutor's office about the resident, and
// whether the office commented in time for the report.
export const PAROLE_REPORT_PROSECUTOR_CONTACT = z.enum([
  "NOT_CONTACTED",
  "CONTACTED_WITH_COMMENT",
  "CONTACTED_NO_RESPONSE",
]);
export type ParoleReportProsecutorContact = z.infer<
  typeof PAROLE_REPORT_PROSECUTOR_CONTACT
>;

/**
 * Criminal History: the resident's criminal history, one row per case, and
 * the PHI's notes on detainers and on the prosecutor's office. The PHI types
 * every value, so every row is one the PHI added.
 */
export const criminalHistoryInputSchema = reportSectionInputSchema(
  {
    // The inputs limit the text in this section to between 150 and 1,500
    // characters. The schema doesn't, for the same reason as Past Actions'
    // notes.
    detainersWarrantsNoContactOrders: phiValueSchema(z.string()).optional(),
    prosecutorContact: phiValueSchema(
      PAROLE_REPORT_PROSECUTOR_CONTACT,
    ).optional(),
    // The office's comment. It stays saved when the PHI picks another
    // prosecutorContact, but the report shows it only under
    // CONTACTED_WITH_COMMENT.
    prosecutorComment: phiValueSchema(z.string()).optional(),
  },
  {
    // The PHI decides which event the date records, such as the offense or
    // the disposition.
    date: phiValueSchema(z.string().date()).optional(),
    // The text keeps the PHI's line breaks, such as one charge per line.
    jurisdictionAndCaseNumber: phiValueSchema(z.string()).optional(),
    crime: phiValueSchema(z.string()).optional(),
    disposition: phiValueSchema(z.string()).optional(),
  },
);
export type CriminalHistoryInput = z.infer<typeof criminalHistoryInputSchema>;

/**
 * Personal History: the PHI's notes on the resident's background, one box for
 * each part of it, and the resident's substance use, one row per substance.
 * The PHI writes every box and adds every row, because Atlas has no current
 * source for any of them.
 */
export const personalHistoryInputSchema = reportSectionInputSchema(
  {
    // The inputs limit each box to between 500 and 2,500 characters. The
    // schema doesn't, for the same reason as Past Actions' notes.
    socialHistory: phiValueSchema(z.string()).optional(),
    relationships: phiValueSchema(z.string()).optional(),
    education: phiValueSchema(z.string()).optional(),
    occupation: phiValueSchema(z.string()).optional(),
    military: phiValueSchema(z.string()).optional(),
    // The resident's comments, which follow the substance use rows.
    residentComments: phiValueSchema(z.string()).optional(),
  },
  {
    substance: phiValueSchema(z.string()).optional(),
    // The input offers ages 1 to 100. The schema takes any whole number, so
    // an age outside that range can't make the report fail to parse.
    ageOfFirstUse: phiValueSchema(z.number().int()).optional(),
    lastUse: phiValueSchema(monthSchema).optional(),
    heaviestUse: phiValueSchema(z.string()).optional(),
  },
);
export type PersonalHistoryInput = z.infer<typeof personalHistoryInputSchema>;

/**
 * Hearing History: the resident's Board hearings, one row per hearing. Rows
 * start as the hearings Atlas lists, keyed by their Atlas hearing ID
 * (BOPHearingId), and the PHI can correct, remove, and add hearings.
 */
export const hearingHistoryInputSchema = reportSectionInputSchema(
  {},
  {
    date: phiValueSchema(monthSchema).optional(),
    // The inputs limit the type to 100 characters and the outcome to 250.
    // The schema doesn't, for the same reason as Past Actions' notes.
    hearingType: phiValueSchema(z.string()).optional(),
    outcome: phiValueSchema(z.string()).optional(),
  },
);
export type HearingHistoryInput = z.infer<typeof hearingHistoryInputSchema>;

/**
 * Community Reentry Plan: the PHI's notes on the resident's plan for release,
 * one box for each part of the plan. The PHI writes all five, and the section
 * has no rows.
 */
export const communityReentryPlanInputSchema = reportSectionInputSchema(
  {
    // The inputs limit each box to 1,000 or 1,500 characters. The schema
    // doesn't, for the same reason as Past Actions' notes.
    housing: phiValueSchema(z.string()).optional(),
    employment: phiValueSchema(z.string()).optional(),
    aftercare: phiValueSchema(z.string()).optional(),
    transportation: phiValueSchema(z.string()).optional(),
    supportNetwork: phiValueSchema(z.string()).optional(),
  },
  {},
);
export type CommunityReentryPlanInput = z.infer<
  typeof communityReentryPlanInputSchema
>;

// The PHI's answer under the Summary's statement that the Idaho Code 20-1007
// 4th Amendment Waiver was read and reviewed during the interview.
export const PAROLE_REPORT_FOURTH_AMENDMENT_WAIVER = z.enum([
  "YES",
  "INTERVIEW_NOT_CONDUCTED",
]);
export type ParoleReportFourthAmendmentWaiver = z.infer<
  typeof PAROLE_REPORT_FOURTH_AMENDMENT_WAIVER
>;

/**
 * Summary: the PHI's summary of the case and their answer about the 4th
 * Amendment Waiver. The PHI writes both, and the section has no rows.
 */
export const summaryInputSchema = reportSectionInputSchema(
  {
    // The input limits the summary to 10,000 characters. The schema doesn't,
    // for the same reason as Past Actions' notes.
    summary: phiValueSchema(z.string()).optional(),
    fourthAmendmentWaiver: phiValueSchema(
      PAROLE_REPORT_FOURTH_AMENDMENT_WAIVER,
    ).optional(),
  },
  {},
);
export type SummaryInput = z.infer<typeof summaryInputSchema>;

/**
 * One PHI report, at paroleBoardReports/{recordId}/reports/{reportId}. It
 * holds only what the PHI entered; Atlas data stays in the resident's
 * paroleBoardClientProfiles document, and the app combines the two to render
 * the report.
 *
 * For example, a report where the PHI set Victim and corrected one offense's
 * sentencing date has these sections (other fields abridged):
 *
 *   sections: {
 *     offenseInformation: {
 *       fields: { victim: { value: "YES", updatedBy: "phi@...", ... } },
 *       rows: {
 *         "1001": {
 *           source: "ATLAS",
 *           atlasLabel: "Robbery §18-6501, Case # CR25-08-1142",
 *           fields: { sentencingDate: { value: "2025-08-15", ... } },
 *         },
 *       },
 *     },
 *   }
 *
 * Every section key is optional, so a report written before a section existed
 * still parses. Zod drops keys it doesn't know, so update a report one field
 * at a time rather than writing a parsed report back whole.
 */
export const paroleBoardReportSchema = z.object({
  stateCode: z.string(),
  pseudonymizedId: z.string(),
  // The hearing the report is for. The app keeps it in step with the docket
  // while the report is in progress, and it is frozen at submission.
  hearing: z.object({
    // Atlas BOPHearingId, once Atlas has scheduled the hearing.
    atlasHearingId: z.string().optional(),
    hearingDate: z.string().date(),
    hearingType: z.string().optional(),
  }),
  status: PAROLE_BOARD_REPORT_STATUS,
  createdBy: z.string(),
  createdAt: firestoreTimestampSchema,
  updatedBy: z.string(),
  updatedAt: firestoreTimestampSchema,
  submittedBy: z.string().optional(),
  submittedAt: firestoreTimestampSchema.optional(),
  // From the review page's Signature card.
  signature: z
    .object({
      name: z.string(),
      title: z.string(),
      signedBy: z.string(),
      signedAt: firestoreTimestampSchema,
    })
    .optional(),
  sections: z
    .object({
      offenseInformation: offenseInformationInputSchema.optional(),
      pastActions: pastActionsInputSchema.optional(),
      descriptionOfCrimes: descriptionOfCrimesInputSchema.optional(),
      institutionalWorkHistory: institutionalWorkHistoryInputSchema.optional(),
      programming: programmingInputSchema.optional(),
      disciplinaryReports: disciplinaryReportsInputSchema.optional(),
      caseNotes: caseNotesInputSchema.optional(),
      securityThreatGroup: securityThreatGroupInputSchema.optional(),
      healthAssessments: healthAssessmentsInputSchema.optional(),
      criminalHistory: criminalHistoryInputSchema.optional(),
      personalHistory: personalHistoryInputSchema.optional(),
      hearingHistory: hearingHistoryInputSchema.optional(),
      communityReentryPlan: communityReentryPlanInputSchema.optional(),
      summary: summaryInputSchema.optional(),
    })
    .default({}),
});
export type ParoleBoardReport = z.infer<typeof paroleBoardReportSchema>;
export type ParoleBoardReportSectionKey = keyof ParoleBoardReport["sections"];

/**
 * The resident's parent document at paroleBoardReports/{recordId}, which
 * points at their reports. Only PHIs and Recidiviz users can read it, because
 * it shows whether a report is in progress.
 */
export const paroleBoardReportsForResidentSchema = z.object({
  stateCode: z.string(),
  // The report in progress, if any. Creating a report sets it in a
  // transaction that fails unless it is null, so a resident has at most one.
  activeReportId: z.string().nullable(),
  // What the PHI Report Dashboard's Status column shows.
  latestReport: z
    .object({
      reportId: z.string(),
      status: PAROLE_BOARD_REPORT_STATUS,
      hearingDate: z.string().date(),
    })
    .nullable(),
});
export type ParoleBoardReportsForResident = z.infer<
  typeof paroleBoardReportsForResidentSchema
>;

/**
 * The snapshot format that submitting a report writes. Bump it when a change
 * to a section's resolved output would misread snapshots written before the
 * change, and teach the reader the old version.
 */
export const PAROLE_BOARD_REPORT_SNAPSHOT_SCHEMA_VERSION = 1;

/**
 * The id of a submitted report's manifest document, which sits beside its
 * section snapshots at paroleBoardReports/{recordId}/reports/{reportId}/
 * snapshot. The Firestore rules require this document whenever a report is
 * submitted.
 */
export const PAROLE_BOARD_REPORT_SNAPSHOT_MANIFEST_ID = "manifest";

/**
 * A submitted report's manifest, which lists the sections snapshotted when
 * the PHI submitted it. A section added to the app after the report was
 * submitted has no snapshot and isn't listed. The keys are plain strings, so
 * a reader built before a section existed skips that section rather than
 * failing to parse the manifest.
 */
export const paroleBoardReportSnapshotManifestSchema = z.object({
  schemaVersion: z.number().int(),
  sectionKeys: z.array(z.string()),
});
export type ParoleBoardReportSnapshotManifest = z.infer<
  typeof paroleBoardReportSnapshotManifestSchema
>;

// Firestore reads a Date back as a Timestamp. Resolved sections hold Dates.
const snapshotDateSchema = firestoreTimestampSchema.transform((timestamp) =>
  timestamp instanceof Date ? timestamp : timestamp.toDate(),
);

const resolvedFieldSnapshotSchema = z.object({
  value: z.unknown(),
  source: z.enum(["ATLAS", "PHI"]),
  atlasValue: z.unknown(),
  editedBy: z.string().nullable(),
  editedAt: snapshotDateSchema.nullable(),
});

/**
 * One section of a submitted report, at snapshot/{sectionKey}. It holds the
 * section as the case profile resolved it when the PHI submitted the report,
 * Atlas values included, so a past report never shows later Atlas data. For
 * example, an Offense Information snapshot where the PHI set Victim and
 * corrected a sentencing date (other fields abridged):
 *
 *   fields: {
 *     victim: { value: "YES", source: "PHI", atlasValue: null,
 *               editedBy: "phi@...", editedAt: Timestamp },
 *   },
 *   rows: [{
 *     id: "1001",
 *     status: "IN_ATLAS",
 *     label: "Robbery §18-6501, Case # CR25-08-1142",
 *     fields: {
 *       sentencingDate: { value: "2025-08-15", source: "PHI",
 *                         atlasValue: "2025-08-12", ... },
 *       conviction: { value: "Robbery", source: "ATLAS",
 *                     atlasValue: "Robbery", editedBy: null,
 *                     editedAt: null },
 *     },
 *   }],
 *
 * The schema checks each field's shape but not the type of its value, which
 * differs by section and field. A section's snapshot is always its
 * resolver's output, and the rules forbid changing a snapshot once written.
 */
export const paroleBoardReportSectionSnapshotSchema = z.object({
  fields: z.record(z.string(), resolvedFieldSnapshotSchema),
  rows: z.array(
    z.object({
      id: z.string(),
      status: z.enum(["IN_ATLAS", "NO_LONGER_IN_ATLAS", "ADDED_BY_PHI"]),
      label: z.string().nullable(),
      fields: z.record(z.string(), resolvedFieldSnapshotSchema),
    }),
  ),
});
export type ParoleBoardReportSectionSnapshot = z.infer<
  typeof paroleBoardReportSectionSnapshotSchema
>;
