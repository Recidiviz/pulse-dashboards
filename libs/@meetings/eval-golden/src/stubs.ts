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

/**
 * Minimal Person + AgencyConfig + TranscriptInput stubs for driving
 * `SpecialistCore.runExtraction()` from the eval. Extraction reads only
 * `transcript.rawText` and `agency.rules` (joined into the prompt),
 * `transcript.startTime` (the meeting date in the prompt, shown in the time
 * zone of `person.stateCode`), and `person.{pseudonymizedId, stateCode}` for
 * logging. None of these need to reflect real data, but the fixed startTime is
 * the "today" that Extraction resolves relative dates and deadline years
 * against.
 */

import type { AgencyConfig } from "~@meetings/config";
import type { Client } from "~@meetings/prisma/client";
import type { TranscriptInput } from "~@meetings/tasks/llm/schemas";

export function transcriptFromScript(rawText: string): TranscriptInput {
  return {
    rawText,
    startTime: "2026-01-01T15:00:00.000Z",
    durationSeconds: 900,
    poNotes: "",
  };
}

export const EVAL_PERSON: Client = {
  personId: BigInt(1),
  stablePersonExternalId: "EVAL_EXT",
  stablePersonExternalIdType: "STATE_ID",
  pseudonymizedId: "EVAL_PSEUDO",
  stateCode: "US_NE",
  givenNames: "Eval",
  middleNames: null,
  surname: "Test",
  suffix: null,
  displayPersonExternalId: "EVAL_DISPLAY",
  supervisionType: "PAROLE",
  isActive: true,
  staffEmails: [],
  supervisionLocation: null,
  supervisionLevel: null,
  expirationDate: null,
  lastRiskAssessmentDate: null,
  isSexOffenseCase: null,
  lastCaseNoteDate: null,
  lastCaseNoteAuthor: null,
  lastCaseNoteText: null,
  lastImportedAt: new Date(0),
};

export const EVAL_AGENCY: AgencyConfig = {
  baseVersion: 1,
  name: "Eval",
  stateCode: "US_XX",
  version: 1,
  showTranscriptions: true,
  showCNI: false,
  staffFeedbackEnabled: false,
  audioPlaybackEnabled: false,
  mobileAppEnabled: true,
  successPlannerEnabled: false,
  omsWritebackEnabled: false,
  audioTTLDays: 30,
  transcriptTTLDays: 30,
  glossary: {},
  rules: [],
  keywords: [],
  meetingTypes: [],
  labels: { supervisionStaff: "Staff", client: "Client" },
  outputs: [
    {
      id: "case_note",
      label: "Case Note",
      promptGuidance: "Brief summary",
    },
  ],
  additionalOutputs: [],
  labelStudioReviewPercent: 100,
  llmajTriageMinGrade: "BAD",
  labelStudioAlwaysReviewPartial: true,
  models: {
    extraction: "gpt-6-luna",
    drafting: "gpt-6-luna",
  },
  modelExperiment: null,
};
