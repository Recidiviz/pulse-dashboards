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
  calculateUsMiAgeOptionSelection,
  calculateUsMiVfoOptionSelection,
  countUsMiIncidents,
  deriveMiReviewClassification,
  getUsMiIncidentsInPeriod,
  hasUsMiFourMonthGoodBehavior,
  miFemaleReviewClassificationQuestions,
  miMaleReviewClassificationQuestions,
  US_MI_GOOD_BEHAVIOR_PAST_YEAR_SCORE,
  UsMiAssessmentSectionsSpec,
  UsMiFormReviewInformation,
  usMiOverrideSelections,
  UsMiReviewClassification2026DraftData,
  usMiSecurityLevelsForGender,
} from "~datatypes";

import { OpportunityFormComponentName } from "../../../core/WorkflowsLayouts";
import { Resident } from "../../Resident";
import { FormBase } from "./FormBase";
import {
  calculateRemaining,
  overridesCompleted,
} from "./UsMiInitialClassification2026Form";

function getHighProgramCompletion(count: number | null | undefined) {
  if (count === undefined || count === null) return 1;
  return count > 0 ? 0 : 1;
}

// With neither score on record, the selection is left for the user to fill in.
function getGoodBehaviorSelection(
  pastFourMonthsScore: number | null,
  pastYearScore: number | null,
) {
  if (pastFourMonthsScore === null && pastYearScore === null) return undefined;
  if (hasUsMiFourMonthGoodBehavior(pastFourMonthsScore)) return 0;
  if (pastYearScore === US_MI_GOOD_BEHAVIOR_PAST_YEAR_SCORE) return 1;
  return 2;
}

// With no recorded completions, the count is 0 rather than left for the user
// to fill in.
function getCoreProgramCompletion(
  notes: UsMiFormReviewInformation["programCompleteCoreNotes"],
) {
  return (
    notes?.coreProgramCompletionCount ??
    notes?.coreProgramCompletionsList?.length ??
    0
  );
}

function getMisconductNotes(
  formInformation: Partial<UsMiFormReviewInformation>,
) {
  const violentIncidents =
    formInformation.currentViolentIncNotes?.incidentsList;
  const fightIncidents =
    formInformation.currentFightThreatPowIncNotes?.incidentsList;

  return {
    s2q4_1Notes: getUsMiIncidentsInPeriod(violentIncidents, "0-6 months"),
    s2q4_2Notes: getUsMiIncidentsInPeriod(violentIncidents, "6-12 months"),
    s2q4_3Notes: getUsMiIncidentsInPeriod(violentIncidents, "12-24 months"),
    s2q4_4Notes: getUsMiIncidentsInPeriod(violentIncidents, "24-36 months"),
    s2q4_5Notes: formInformation.pastViolentIncNotes,

    s2q5_1Notes: getUsMiIncidentsInPeriod(fightIncidents, "0-6 months"),
    s2q5_2Notes: getUsMiIncidentsInPeriod(fightIncidents, "6-12 months"),
    s2q5_3Notes: getUsMiIncidentsInPeriod(fightIncidents, "12-36 months"),
    s2q5_4Notes: formInformation.pastFightThreatPowIncNotes,
  };
}

function inferredMiClassificationData(
  formInformation: UsMiFormReviewInformation,
  gender: string | undefined,
): Partial<UsMiReviewClassification2026DraftData> {
  if (gender === undefined) return {};
  const questionsList =
    gender === "MALE"
      ? miMaleReviewClassificationQuestions
      : miFemaleReviewClassificationQuestions;

  const misconducts = getMisconductNotes(formInformation);

  return {
    // section 1
    s1q1Selection: calculateUsMiAgeOptionSelection(
      questionsList[0].questions[0],
      formInformation.ageNotes,
    ),
    s1q2Selection: calculateUsMiVfoOptionSelection(
      questionsList[0].questions[1],
      formInformation.vfoNotes?.vfoLevelDetail,
    ),

    // section 2
    s2q3Selection:
      formInformation.pastAdSegNotes?.numAdSegStartsInPast36Months ?? undefined,
    s2q4_1Selection: countUsMiIncidents(misconducts.s2q4_1Notes),
    s2q4_2Selection: countUsMiIncidents(misconducts.s2q4_2Notes),
    s2q4_3Selection: countUsMiIncidents(misconducts.s2q4_3Notes),
    s2q4_4Selection: countUsMiIncidents(misconducts.s2q4_4Notes),
    s2q4_5Selection: countUsMiIncidents(misconducts.s2q4_5Notes),
    s2q5_1Selection: countUsMiIncidents(misconducts.s2q5_1Notes),
    s2q5_2Selection: countUsMiIncidents(misconducts.s2q5_2Notes),
    s2q5_3Selection: countUsMiIncidents(misconducts.s2q5_3Notes),
    s2q5_4Selection: countUsMiIncidents(misconducts.s2q5_4Notes),
    s2q6Selection: countUsMiIncidents(formInformation.currentOtherIncNotes),

    // section 3
    s3q7Selection: getGoodBehaviorSelection(
      formInformation.goodBehPastFourMonthScore,
      formInformation.goodBehPastYearScore,
    ),
    s3q8Selection: getCoreProgramCompletion(
      formInformation.programCompleteCoreNotes,
    ),
    s3q9Selection: getHighProgramCompletion(
      formInformation.programCompleteHighNotes?.highProgramCompletionCount,
    ),
  };
}

const ReviewKeySelections = [
  "s1q1Selection",
  "s1q2Selection",

  "s2q3Selection",
  "s2q4_1Selection",
  "s2q4_2Selection",
  "s2q4_3Selection",
  "s2q4_4Selection",
  "s2q4_5Selection",
  "s2q5_1Selection",
  "s2q5_2Selection",
  "s2q5_3Selection",
  "s2q5_4Selection",
  "s2q6Selection",

  "s3q7Selection",
  "s3q8Selection",
  "s3q9Selection",
  "s3q10Selection",
] as const;

export class UsMiReviewClassificationForm extends FormBase<UsMiReviewClassification2026DraftData> {
  /**
   * Keys the draft by opportunity instance, so a resident's next
   * classification starts from a blank form while a completed one keeps its
   * answers for the read-only view, the PDF, and the ingest export.
   */
  get formId(): string {
    return `${this.formType}-${this.opportunity.firestoreUpdateDocId}`;
  }

  get navigateToFormText(): string {
    return this.opportunity.isCompleted
      ? "View classification"
      : "Start classification";
  }

  get formContents(): OpportunityFormComponentName {
    return "FormUsMiClassification";
  }

  get formTitle() {
    return "Review";
  }

  get remainingFields() {
    return calculateRemaining(this.formData, ReviewKeySelections);
  }

  prefilledDataTransformer() {
    const {
      opportunity: {
        record: { formInformation },
      },
      person,
    } = this;

    const inferredData = inferredMiClassificationData(
      formInformation,
      (person as Resident).gender,
    );

    return {
      ...formInformation,
      ...inferredData,
    };
  }

  get questionList(): UsMiAssessmentSectionsSpec[] | undefined {
    const person = this.person as Resident;
    if (person.stateCode === "US_MI") {
      const questionList =
        person.gender === "MALE"
          ? miMaleReviewClassificationQuestions
          : miFemaleReviewClassificationQuestions;
      return questionList;
    }
  }

  get displayCustodyLevel() {
    const person = this.person as Resident;
    if (person.stateCode === "US_MI") {
      const level = person.displayCustodyLevel.split("Security");
      if (level[0].trim() === "Unknown") return "Unknown";
      return level[1].trim();
    }
  }

  get subsections() {
    const list: string[] = [];
    miMaleReviewClassificationQuestions.forEach((section) => {
      list.push(section.title);
    });
    return list;
  }

  get derivedData() {
    const { person } = this;
    return deriveMiReviewClassification(
      this.formData,
      (person as Resident).gender,
    );
  }

  get proceedToPreview() {
    return overridesCompleted(
      this.formData,
      usMiOverrideSelections,
      usMiSecurityLevelsForGender((this.person as Resident).gender),
    );
  }

  isQuestionUnanswered(
    selectionKey: string,
    questionNumber: number,
    questionType: string,
  ) {
    // if question type is not multiple, check if selection key is
    // undefined or ""
    if (questionType !== "MULTIPLE") {
      return (
        this.formData[selectionKey] === "" ||
        this.formData[selectionKey] === undefined
      );
    }
    // else you need to look through each subsection question
    // to determine if required
    const regex = RegExp(`[a-zA-Z\\d]+q${questionNumber}_[\\da-zA-Z]+`);
    const keys = Object.keys(this.formData).filter((key) => regex.test(key));

    const required = keys.some((key) => {
      if (this.formData[key] === undefined || this.formData[key] === "")
        return true;
      return false;
    });

    return required;
  }
}
