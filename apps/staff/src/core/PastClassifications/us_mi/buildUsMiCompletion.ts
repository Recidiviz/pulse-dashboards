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
  serializeNote,
  summaryFromForm,
  US_MI_FORM_SCHEMA_VERSION,
  UsMiClassificationForm,
  UsMiSummaryQuestion,
} from "../../Paperwork/US_MI/MiClassification/classificationSummary";
import { ClassificationCompletion, toAssessmentDate } from "../completion";

export type { UsMiClassificationForm } from "../../Paperwork/US_MI/MiClassification/classificationSummary";
export { US_MI_FORM_SCHEMA_VERSION } from "../../Paperwork/US_MI/MiClassification/classificationSummary";

function incomplete(): never {
  throw new Error("The classification form is incomplete");
}

function answered(value: number | undefined): number {
  if (value === undefined) incomplete();
  return value;
}

/**
 * Returns the saved copy of one question, with a readable answer label such
 * as "3 misconducts x 1.5". Throws when the question isn't answered.
 */
function savedQuestion(question: UsMiSummaryQuestion, section: string) {
  const base = {
    id: question.key,
    section,
    prompt: question.title,
    points: answered(question.points),
    ...(question.noteInfo && { noteInfo: question.noteInfo }),
  };

  if (question.type === "SINGLE") {
    if (question.answer === undefined) incomplete();
    return {
      ...base,
      type: question.type,
      answer: question.answer,
      note: serializeNote(question.note),
    };
  }

  if (question.type === "NUMBER") {
    const count = answered(question.count);
    return {
      ...base,
      type: question.type,
      answer: `${[count, question.countDescriptor]
        .filter((part) => part !== undefined && part !== "")
        .join(" ")} x ${question.multiplier}`,
      count,
      multiplier: question.multiplier,
      ...(question.countDescriptor && {
        countDescriptor: question.countDescriptor,
      }),
      note: serializeNote(question.note),
    };
  }

  const subsections = question.subsections.map((subsection) => ({
    subtitle: subsection.subtitle,
    intervals: subsection.intervals.map((interval) => ({
      title: interval.title,
      count: answered(interval.count),
      multiplier: interval.multiplier,
      points: answered(interval.points),
    })),
    note: serializeNote(subsection.note),
  }));
  return {
    ...base,
    type: question.type,
    answer: subsections
      .flatMap((subsection) =>
        subsection.intervals.map(
          (interval) =>
            `${subsection.subtitle}, ${interval.title}: ${interval.count} x ${interval.multiplier}`,
        ),
      )
      .join("; "),
    subsections,
  };
}

/**
 * Builds the module record for a completed Michigan 2026 classification, with
 * a snapshot of everything the form shows. Throws when the form is incomplete.
 */
export function buildUsMiCompletion(
  form: UsMiClassificationForm,
  today: Date = new Date(),
): ClassificationCompletion {
  if (
    !form.questionList ||
    form.remainingFields > 0 ||
    !form.proceedToPreview
  ) {
    incomplete();
  }

  const summary = summaryFromForm(form);
  const { workUnit, currentLevel } = summary;
  const { gender } = form.person;

  return {
    personExternalId: form.person.externalId,
    opportunityType: form.opportunity.type,
    assessmentDate: toAssessmentDate(today),
    calculatedLevel: summary.calculatedLevel,
    actualLevel: summary.actualLevel,
    totalScore: summary.totalScore,
    formSchemaVersion: US_MI_FORM_SCHEMA_VERSION,
    formData: {
      formTitle: summary.formTitle,
      ...(workUnit && { workUnit }),
      ...(gender && { gender }),
      levelBreakdowns: summary.levelBreakdowns,
      questions: summary.sections.flatMap((section) =>
        section.questions.map((question) =>
          savedQuestion(question, section.title),
        ),
      ),
      sectionScores: summary.sections.map((section) => ({
        section: section.title,
        points: section.points,
      })),
      ...(currentLevel && { currentLevel }),
      ...(summary.departureReason && {
        departureReason: summary.departureReason,
      }),
      trueSecurityLevel: summary.trueLevel,
      ...(summary.waiverReason && { waiverReason: summary.waiverReason }),
      actualPlacementLevel: summary.actualLevel,
      summary: [
        { label: "Total score", value: String(summary.totalScore) },
        { label: "Calculated level", value: summary.calculatedLevel },
        { label: "True security level", value: summary.trueLevel },
        { label: "Actual placement level", value: summary.actualLevel },
      ],
    },
  };
}
