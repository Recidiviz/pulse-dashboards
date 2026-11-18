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
  calculateUsMiClassificationLevels,
  UsMiAssessmentQuestionSpec,
  usMiDepartureReasons,
  usMiFemaleLevelBreakdowns,
  usMiMaleLevelBreakdowns,
  usMiMaleSecurityLevels,
  usMiWaiverReasons,
} from "~datatypes";

import { UsMiInitialClassificationForm } from "../../../WorkflowsStore/Opportunity/Forms/UsMiInitialClassification2026Form";
import { UsMiReviewClassificationForm } from "../../../WorkflowsStore/Opportunity/Forms/UsMiReviewClassification2026Form";
import { ClassificationCompletion, toAssessmentDate } from "../completion";

export const US_MI_FORM_SCHEMA_VERSION = "US_MI_2026_V1";

export type UsMiClassificationForm =
  | UsMiInitialClassificationForm
  | UsMiReviewClassificationForm;

function incomplete(): never {
  throw new Error("The classification form is incomplete");
}

function numberSelection(value: unknown): number | undefined {
  return typeof value === "number" ? value : undefined;
}

/**
 * Returns the saved answer for the question at key, such as "One or more",
 * "3 misconducts x 1.5", or for a question answered per time interval,
 * "Current incarceration period, In past 6 months: 1 x 24.1; ...".
 */
function answerLabel(
  question: UsMiAssessmentQuestionSpec,
  key: string,
  draft: Record<string, unknown>,
): string {
  if (question.type === "MULTIPLE") {
    // Interval keys number the rows across all subsections, starting at 1.
    let interval = 0;
    return question.subsections
      .flatMap((subsection) =>
        subsection.subsubsections.map((row) => {
          interval += 1;
          const count = numberSelection(draft[`${key}_${interval}Selection`]);
          if (count === undefined) incomplete();
          return `${subsection.subtitle}, ${row.title}: ${count} x ${row.multiplier}`;
        }),
      )
      .join("; ");
  }

  const selection = numberSelection(draft[`${key}Selection`]);
  if (selection === undefined) incomplete();
  if (question.type === "NUMBER") {
    const count = [selection, question.countDescriptor]
      .filter((part) => part !== undefined && part !== "")
      .join(" ");
    return `${count} x ${question.multiplier}`;
  }
  const option = question.options[selection];
  if (!option)
    throw new Error("Selection is not one of the question's options");
  return option.text;
}

function overrideReason(
  reasons: string[],
  selection: unknown,
): string | undefined {
  return typeof selection === "number" && selection > 0
    ? reasons[selection]
    : undefined;
}

/**
 * Builds the record the Classification module saves when a Michigan 2026
 * classification is completed. The snapshot keeps each question's wording,
 * the chosen answer's label and its points, so the read-only view shows the
 * form as it was completed. It throws when the form has unanswered questions
 * or an override reason without its level.
 */
export function buildUsMiCompletion(
  form: UsMiClassificationForm,
  today: Date = new Date(),
): ClassificationCompletion {
  const { formData, derivedData, questionList } = form;
  if (!questionList || form.remainingFields > 0 || !form.proceedToPreview) {
    incomplete();
  }

  const draft = formData as Record<string, unknown>;
  const scores = derivedData as Record<string, unknown>;

  let questionNumber = 0;
  const questions = questionList.flatMap((section, sectionIndex) =>
    section.questions.map((question) => {
      questionNumber += 1;
      const key = `s${sectionIndex + 1}q${questionNumber}`;
      const answer = answerLabel(question, key, draft);
      const points = scores[`${key}Score`];
      if (typeof points !== "number") incomplete();
      return {
        id: key,
        section: section.title,
        prompt: `${questionNumber}: ${question.title}`,
        answer,
        points,
      };
    }),
  );

  const { totalScore, subscores } = derivedData;
  const levelBreakdowns =
    form.person.gender === "MALE"
      ? usMiMaleLevelBreakdowns
      : usMiFemaleLevelBreakdowns;
  const {
    calculatedLevel,
    trueLevel: trueSecurityLevel,
    actualLevel: actualPlacementLevel,
  } = calculateUsMiClassificationLevels({
    totalScore,
    override1_2Selection: numberSelection(draft["override1_2Selection"]),
    override2_2Selection: numberSelection(draft["override2_2Selection"]),
    currentLevel: form.displayCustodyLevel,
    levelBreakdowns,
  });
  const departureReason = overrideReason(
    usMiDepartureReasons,
    draft["override1_1Selection"],
  );
  const waiverReason = overrideReason(
    usMiWaiverReasons,
    draft["override2_1Selection"],
  );
  // The male levels include every MI level, so a current level from the
  // resident's record is kept even when it isn't on their gender's scale.
  const currentLevel = usMiMaleSecurityLevels.find(
    (level) => level === form.displayCustodyLevel,
  );

  return {
    personExternalId: form.person.externalId,
    opportunityType: form.opportunity.type,
    assessmentDate: toAssessmentDate(today),
    calculatedLevel,
    actualLevel: actualPlacementLevel,
    totalScore,
    formSchemaVersion: US_MI_FORM_SCHEMA_VERSION,
    formData: {
      questions,
      sectionScores: questionList.map((section, index) => ({
        section: section.title,
        points: subscores[index],
      })),
      ...(currentLevel && { currentLevel }),
      ...(departureReason && { departureReason }),
      trueSecurityLevel,
      ...(waiverReason && { waiverReason }),
      actualPlacementLevel,
      summary: [
        { label: "Total score", value: String(totalScore) },
        { label: "Calculated level", value: calculatedLevel },
        { label: "True security level", value: trueSecurityLevel },
        { label: "Actual placement level", value: actualPlacementLevel },
      ],
    },
  };
}
