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
  miMaleInitialClassificationQuestions,
  UsMiAssessmentSectionsSpec,
} from "~datatypes";

import { UsMiInitialClassificationForm } from "../../../../../WorkflowsStore/Opportunity/Forms/UsMiInitialClassification2026Form";
import { Resident } from "../../../../../WorkflowsStore/Resident";
import { buildUsMiCompletion } from "../../../../PastClassifications/us_mi/buildUsMiCompletion";
import {
  reviveNote,
  serializeNote,
  summaryFromForm,
  summaryFromSnapshot,
} from "../classificationSummary";

// All people and notes here are synthetic.
const person = {
  stateCode: "US_MI",
  gender: "MALE",
  externalId: "000001",
  displayCustodyLevel: "Security Level II",
  unitId: "Unit 4",
} as Resident;

const ageNotes = { age: 29, birthdate: new Date(1997, 2, 4) };
const incident = {
  incarcerationIncidentId: 7,
  incidentClass: "I",
  incidentDate: new Date(2026, 4, 1),
  incidentTimePeriod: "In past 6 months",
  infractionTypeRawText: "Assault",
};

// Answers every question in questions with 0, except the given selections.
function answerAll(
  questions: UsMiAssessmentSectionsSpec[],
  answers: Record<string, unknown>,
): Record<string, unknown> {
  const formData: Record<string, unknown> = {};
  let questionNumber = 0;
  questions.forEach((section, sectionIndex) =>
    section.questions.forEach((question) => {
      questionNumber += 1;
      const key = `s${sectionIndex + 1}q${questionNumber}`;
      const keys =
        question.type === "MULTIPLE"
          ? question.subsections
              .flatMap((subsection) => subsection.subsubsections)
              .map((_, index) => `${key}_${index + 1}Selection`)
          : [`${key}Selection`];
      keys.forEach((selectionKey) => {
        formData[selectionKey] = 0;
      });
    }),
  );
  return { ...formData, ...answers };
}

function initialForm(
  resident: Resident = person,
): UsMiInitialClassificationForm {
  return Object.create(UsMiInitialClassificationForm.prototype, {
    formData: {
      value: answerAll(miMaleInitialClassificationQuestions, {
        s1q1Selection: 1,
        s3q5Selection: 2,
        s3q7_1Selection: 1,
        override1_1Selection: 1,
        override1_2Selection: 3,
        ageNotes,
        currentViolentIncNotes: {
          incidentsList: [incident],
          latestIncidentDate: incident.incidentDate,
        },
      }),
    },
    person: { value: resident },
    opportunity: {
      value: { type: "usMiInitialClassificationReview2026Policy" },
    },
  });
}

describe("summaryFromSnapshot", () => {
  test("reads back exactly what the form showed when it was completed", () => {
    const form = initialForm();
    const completion = buildUsMiCompletion(form);
    // The module stores formData as JSON.
    const formData: unknown = JSON.parse(JSON.stringify(completion.formData));

    const saved = summaryFromSnapshot({
      formSchemaVersion: completion.formSchemaVersion,
      calculatedLevel: completion.calculatedLevel,
      totalScore: completion.totalScore ?? null,
      formData,
    });

    expect(saved).toEqual(summaryFromForm(form));
  });

  test("keeps the notes, with their dates", () => {
    const form = initialForm();
    const completion = buildUsMiCompletion(form);
    const saved = summaryFromSnapshot({
      formSchemaVersion: completion.formSchemaVersion,
      calculatedLevel: completion.calculatedLevel,
      totalScore: completion.totalScore ?? null,
      formData: JSON.parse(JSON.stringify(completion.formData)),
    });

    const questions = saved?.sections.flatMap((section) => section.questions);
    expect(questions?.[0]).toMatchObject({
      key: "s1q1",
      note: { kind: "age", data: ageNotes },
    });
    expect(
      questions?.find((question) => question.key === "s3q7"),
    ).toMatchObject({
      subsections: [
        { note: { kind: "incidents", data: { incidentsList: [incident] } } },
        { note: null },
      ],
    });
  });

  test("is undefined for a form saved before the snapshot held the printed form", () => {
    expect(
      summaryFromSnapshot({
        formSchemaVersion: "US_MI_2026_V1",
        calculatedLevel: "Level II",
        totalScore: 12.5,
        formData: {
          questions: [{ id: "s1q1", prompt: "1: Age", answer: "26-30" }],
        },
      }),
    ).toBeUndefined();
  });

  test("is undefined for another schema version", () => {
    const completion = buildUsMiCompletion(initialForm());
    expect(
      summaryFromSnapshot({
        formSchemaVersion: "US_MI_2027_V1",
        calculatedLevel: completion.calculatedLevel,
        totalScore: completion.totalScore ?? null,
        formData: JSON.parse(JSON.stringify(completion.formData)),
      }),
    ).toBeUndefined();
  });

  test("shows a current level that isn't a level, as the form did", () => {
    const form = initialForm({
      ...person,
      displayCustodyLevel: "Unknown",
    } as Resident);
    const completion = buildUsMiCompletion(form);
    const saved = summaryFromSnapshot({
      formSchemaVersion: completion.formSchemaVersion,
      calculatedLevel: completion.calculatedLevel,
      totalScore: completion.totalScore ?? null,
      formData: JSON.parse(JSON.stringify(completion.formData)),
    });

    expect(completion.formData).toMatchObject({ currentLevel: "Unknown" });
    expect(saved?.currentLevel).toBe("Unknown");
    expect(saved).toEqual(summaryFromForm(form));
  });

  test("marks a note it can't read instead of printing it as not found", () => {
    const completion = buildUsMiCompletion(initialForm());
    const formData = JSON.parse(JSON.stringify(completion.formData));
    formData.questions[0].note = { kind: "age", data: { age: "unknown" } };

    const saved = summaryFromSnapshot({
      formSchemaVersion: completion.formSchemaVersion,
      calculatedLevel: completion.calculatedLevel,
      totalScore: completion.totalScore ?? null,
      formData,
    });

    const [first, second] = saved?.sections[0].questions ?? [];
    expect(first).toMatchObject({
      note: null,
      noteInfo: { notfound: "These notes can't be shown." },
    });
    expect(second?.noteInfo?.notfound).not.toBe("These notes can't be shown.");
  });
});

describe("serializeNote and reviveNote", () => {
  test("write dates as calendar dates and read them back as Dates", () => {
    const saved = serializeNote({ kind: "age", data: ageNotes });

    expect(saved).toEqual({
      kind: "age",
      data: { age: 29, birthdate: "1997-03-04" },
    });
    expect(reviveNote(saved)).toEqual({ kind: "age", data: ageNotes });
  });

  test.each([
    ["a missing note", null],
    ["an unknown kind", { kind: "unknown", data: {} }],
    ["a prototype key", { kind: "constructor", data: {} }],
    ["data of the wrong shape", { kind: "age", data: { age: "old" } }],
  ])("revive %s as null", (_, saved) => {
    expect(reviveNote(saved)).toBeNull();
  });
});
