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

import { CaseNotesInput, ParoleBoardReport, ParoleCase } from "~datatypes";

import { caseNoteReportRow, identifiedCaseNotes } from "../caseNotes";

/**
 * Returns a signed report in progress with every required field filled in for
 * the case: an answer for each Atlas offense, a status and date for each
 * Atlas program, a tag on the newest case note, and text in every required
 * box.
 *
 * @param caseDetail - The case the report is for.
 * @param overrides - Report fields to replace, such as its hearing.
 */
export function completeReport(
  caseDetail: ParoleCase,
  overrides: Partial<ParoleBoardReport> = {},
): ParoleBoardReport {
  const updatedAt = new Date("2026-12-04T15:00:00Z");
  const edit = <T>(value: T) => ({
    value,
    updatedBy: "phi@example.com",
    updatedAt,
  });
  const offenseIds = caseDetail.offenseHistory.offenses.flatMap((offense) =>
    offense.id ? [offense.id] : [],
  );
  const programIds = caseDetail.docPrograms.flatMap((program) =>
    program.externalId ? [program.externalId] : [],
  );
  const [newestNote] = identifiedCaseNotes(caseDetail.caseNotes).sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  const { id: noteId, ...noteRow } = caseNoteReportRow(newestNote);

  return {
    stateCode: "US_ID",
    pseudonymizedId: "anon_000001",
    hearing: { hearingDate: "2026-12-01" },
    status: "IN_PROGRESS",
    createdBy: "phi@example.com",
    createdAt: updatedAt,
    updatedBy: "phi@example.com",
    updatedAt,
    signature: {
      name: "John Doe",
      title: "PHI",
      signedBy: "phi@example.com",
      signedAt: updatedAt,
    },
    sections: {
      offenseInformation: {
        fields: {
          psychologicalEvaluation: edit("NO"),
          victim: edit("NO"),
        },
        rows: Object.fromEntries(
          offenseIds.map((id) => [
            id,
            {
              source: "ATLAS" as const,
              fields: { sentencingDate: edit("2020-01-15") },
            },
          ]),
        ),
      },
      descriptionOfCrimes: {
        rows: Object.fromEntries(
          offenseIds.map((id) => [
            id,
            {
              source: "ATLAS" as const,
              fields: {
                description: edit("Took a wallet outside a store."),
                residentComments: edit("Says they regret it."),
              },
            },
          ]),
        ),
      },
      institutionalWorkHistory: {
        fields: { workHistory: edit("Kitchen crew since 2024.") },
      },
      programming: {
        fields: { residentComments: edit("Wants to finish welding.") },
        rows: Object.fromEntries(
          programIds.map((id) => [
            id,
            {
              source: "ATLAS" as const,
              fields: { status: edit("ENROLLED"), date: edit("2026-01-05") },
            },
          ]),
        ),
      },
      disciplinaryReports: {
        fields: { residentComments: edit("Says it was self-defense.") },
      },
      caseNotes: {
        rows: { [noteId]: { ...noteRow, fields: { tag: edit("FACILITY") } } },
      } as CaseNotesInput,
      healthAssessments: {
        fields: { physicalHealth: edit("Managed hypertension.") },
      },
      personalHistory: {
        fields: {
          socialHistory: edit("Grew up in Boise."),
          relationships: edit("Close with a sibling."),
          education: edit("GED in 2025."),
          occupation: edit("Line cook."),
        },
      },
      summary: {
        fields: {
          summary: edit("Recommends parole."),
          fourthAmendmentWaiver: edit("YES"),
        },
      },
    },
    ...overrides,
  };
}
