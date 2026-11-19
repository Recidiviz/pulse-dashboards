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
  miFemaleInitialClassificationQuestions,
  miMaleInitialClassificationQuestions,
  miMaleReviewClassificationQuestions,
  UsMiAssessmentSectionsSpec,
  usMiMaleLevelBreakdowns,
} from "~datatypes";

import { UsMiInitialClassificationForm } from "../../../WorkflowsStore/Opportunity/Forms/UsMiInitialClassification2026Form";
import { UsMiReviewClassificationForm } from "../../../WorkflowsStore/Opportunity/Forms/UsMiReviewClassification2026Form";
import { Resident } from "../../../WorkflowsStore/Resident";
import {
  buildUsMiCompletion,
  UsMiClassificationForm,
} from "../us_mi/buildUsMiCompletion";

const questionList: UsMiAssessmentSectionsSpec[] = [
  {
    title: "Criminal history",
    questions: [
      {
        title: "Prior escapes",
        type: "SINGLE",
        description: "Synthetic question",
        options: [
          { text: "None", score: 0 },
          { text: "One or more", score: 8 },
        ],
      },
    ],
  },
  {
    title: "Disciplinary history",
    questions: [
      {
        title: "Misconducts",
        type: "NUMBER",
        description: "Synthetic question",
        bounds: 5,
        multiplier: 1.5,
        countDescriptor: "misconducts",
      },
    ],
  },
];

function makeForm(
  draft: Record<string, unknown> = {},
  overrides: Partial<Record<string, unknown>> = {},
): UsMiClassificationForm {
  return {
    questionList,
    remainingFields: 0,
    proceedToPreview: true,
    formTitle: "Initial",
    displayCustodyLevel: "Level II",
    formData: { s1q1Selection: 1, s2q2Selection: 3, ...draft },
    derivedData: {
      s1q1Score: 8,
      s2q2Score: 4.5,
      subscores: [8, 4.5],
      totalScore: 12.5,
    },
    person: { externalId: "000001", gender: "MALE", unitId: "Unit 4" },
    opportunity: { type: "usMiInitialClassificationReview2026Policy" },
    ...overrides,
  } as unknown as UsMiClassificationForm;
}

const today = new Date(2026, 10, 10, 23, 30);

describe("buildUsMiCompletion", () => {
  test("snapshots each answer with its wording and points", () => {
    expect(buildUsMiCompletion(makeForm(), today)).toEqual({
      personExternalId: "000001",
      opportunityType: "usMiInitialClassificationReview2026Policy",
      assessmentDate: new Date(Date.UTC(2026, 10, 10)),
      calculatedLevel: "Level II",
      actualLevel: "Level II",
      totalScore: 12.5,
      formSchemaVersion: "US_MI_2026_V1",
      formData: {
        formTitle: "Initial",
        workUnit: "Unit 4",
        gender: "MALE",
        levelBreakdowns: usMiMaleLevelBreakdowns,
        questions: [
          {
            id: "s1q1",
            section: "Criminal history",
            prompt: "Prior escapes",
            points: 8,
            type: "SINGLE",
            answer: "One or more",
            note: null,
          },
          {
            id: "s2q2",
            section: "Disciplinary history",
            prompt: "Misconducts",
            points: 4.5,
            type: "NUMBER",
            answer: "3 misconducts x 1.5",
            count: 3,
            multiplier: 1.5,
            countDescriptor: "misconducts",
            note: null,
          },
        ],
        sectionScores: [
          { section: "Criminal history", points: 8 },
          { section: "Disciplinary history", points: 4.5 },
        ],
        currentLevel: "Level II",
        trueSecurityLevel: "Level II",
        actualPlacementLevel: "Level II",
        summary: [
          { label: "Total score", value: "12.5" },
          { label: "Calculated level", value: "Level II" },
          { label: "True security level", value: "Level II" },
          { label: "Actual placement level", value: "Level II" },
        ],
      },
    });
  });

  test("keeps a count of 0 in the answer label", () => {
    const completion = buildUsMiCompletion(
      makeForm(
        { s2q2Selection: 0 },
        {
          derivedData: {
            s1q1Score: 8,
            s2q2Score: 0,
            subscores: [8, 0],
            totalScore: 8,
          },
        },
      ),
      today,
    );

    const { questions } = completion.formData as { questions: unknown[] };
    expect(questions).toContainEqual(
      expect.objectContaining({ id: "s2q2", answer: "0 misconducts x 1.5" }),
    );
  });

  test("reads the 1-based override levels", () => {
    const completion = buildUsMiCompletion(
      makeForm({
        override1_1Selection: 1,
        override1_2Selection: 3,
        override2_1Selection: 3,
        override2_2Selection: 4,
      }),
      today,
    );

    expect(completion.calculatedLevel).toBe("Level II");
    expect(completion.actualLevel).toBe("Level V");
    expect(completion.formData).toMatchObject({
      departureReason:
        "Nature of recent misconduct(s) warrants increased security level.",
      trueSecurityLevel: "Level IV",
      waiverReason: "Lack of bedspace",
      actualPlacementLevel: "Level V",
    });
  });

  test("uses the departure level when there is no waiver", () => {
    const completion = buildUsMiCompletion(
      makeForm({ override1_1Selection: 1, override1_2Selection: 1 }),
      today,
    );
    expect(completion.actualLevel).toBe("Level I");
  });

  test("uses the female level ranges for a female resident", () => {
    const derivedData = {
      s1q1Score: 8,
      s2q2Score: 11,
      subscores: [8, 11],
      totalScore: 19,
    };
    const female = buildUsMiCompletion(
      makeForm({}, { derivedData, person: { externalId: "000001" } }),
      today,
    );
    const male = buildUsMiCompletion(makeForm({}, { derivedData }), today);

    expect(female.calculatedLevel).toBe("Level II");
    expect(male.calculatedLevel).toBe("Level IV");
  });

  test("leaves out the gender when the resident has none", () => {
    const completion = buildUsMiCompletion(
      makeForm({}, { person: { externalId: "000001" } }),
      today,
    );
    expect(completion.formData).not.toHaveProperty("gender");
  });

  test("saves each interval of a question answered per time interval", () => {
    const completion = buildUsMiCompletion(
      makeForm(
        { s1q1_1Selection: 2, s1q1_2Selection: 0 },
        {
          questionList: [
            {
              title: "Disciplinary history",
              questions: [
                {
                  title: "Assault misconducts",
                  type: "MULTIPLE",
                  description: "Synthetic question",
                  autofilled: false,
                  subsections: [
                    {
                      subtitle: "Current incarceration period",
                      subsubsections: [
                        { title: "In past 6 months", multiplier: 6, bounds: 0 },
                      ],
                    },
                    {
                      subtitle: "Previous incarceration period(s)",
                      subsubsections: [
                        {
                          title: "In past 36 months",
                          multiplier: 2,
                          bounds: 0,
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
          derivedData: {
            s1q1Score: 12,
            s1q1_1Score: 12,
            s1q1_2Score: 0,
            subscores: [12],
            totalScore: 12,
          },
        },
      ),
      today,
    );

    expect(completion.formData).toMatchObject({
      questions: [
        {
          id: "s1q1",
          answer:
            "Current incarceration period, In past 6 months: 2 x 6; Previous incarceration period(s), In past 36 months: 0 x 2",
          points: 12,
          type: "MULTIPLE",
          subsections: [
            {
              subtitle: "Current incarceration period",
              intervals: [
                {
                  title: "In past 6 months",
                  count: 2,
                  multiplier: 6,
                  points: 12,
                },
              ],
              note: null,
            },
            {
              subtitle: "Previous incarceration period(s)",
              intervals: [
                {
                  title: "In past 36 months",
                  count: 0,
                  multiplier: 2,
                  points: 0,
                },
              ],
              note: null,
            },
          ],
        },
      ],
    });
  });

  test("keeps a current level that isn't on the resident's gender scale", () => {
    const completion = buildUsMiCompletion(
      makeForm(
        {},
        {
          displayCustodyLevel: "Level V",
          person: { externalId: "000001" },
        },
      ),
      today,
    );
    expect(completion.formData).toMatchObject({ currentLevel: "Level V" });
  });

  test("keeps a current level that isn't a security level, as shown", () => {
    const completion = buildUsMiCompletion(
      makeForm({}, { displayCustodyLevel: "Unknown" }),
      today,
    );
    expect(completion.formData).toMatchObject({ currentLevel: "Unknown" });
  });

  test("throws for an incomplete form", () => {
    expect(() =>
      buildUsMiCompletion(makeForm({}, { remainingFields: 1 }), today),
    ).toThrow("The classification form is incomplete");
    expect(() =>
      buildUsMiCompletion(makeForm({ s1q1Selection: undefined }), today),
    ).toThrow("The classification form is incomplete");
  });

  test("throws for an override reason without its level", () => {
    expect(() =>
      buildUsMiCompletion(makeForm({}, { proceedToPreview: false }), today),
    ).toThrow("The classification form is incomplete");
  });
});

type SavedFormData = { questions: unknown[]; summary: unknown[] };

describe("buildUsMiCompletion with the real Michigan forms", () => {
  function residentWithGender(gender: string): Resident {
    return {
      stateCode: "US_MI",
      gender,
      externalId: "000001",
      displayCustodyLevel: "Security Level II",
    } as Resident;
  }

  // Answers every question in questions with 0, except the selections in
  // answers, keyed as the form keys them (s1q1Selection, s3q7_1Selection).
  function answerAll(
    questions: UsMiAssessmentSectionsSpec[],
    answers: Record<string, number>,
  ): Record<string, number> {
    const formData: Record<string, number> = {};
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

  // A real form class reading formData directly, so its own getters derive
  // the scores, remaining fields and override checks.
  function realForm<T extends UsMiClassificationForm>(
    formClass: { prototype: T },
    type: string,
    person: Resident,
    formData: Record<string, number>,
  ): T {
    return Object.create(formClass.prototype, {
      formData: { value: formData },
      person: { value: person },
      opportunity: { value: { type } },
    });
  }

  test("saves a best case review with a negative total score", () => {
    const form = realForm(
      UsMiReviewClassificationForm,
      "usMiAnnualClassificationReview2026Policy",
      residentWithGender("MALE"),
      answerAll(miMaleReviewClassificationQuestions, {
        s1q1Selection: 6,
        s3q8Selection: 2,
        s3q10Selection: 3,
      }),
    );
    expect(form.questionList).toBe(miMaleReviewClassificationQuestions);

    const completion = buildUsMiCompletion(form, today);

    expect(completion).toMatchObject({
      totalScore: -5.3,
      calculatedLevel: "Level I",
      actualLevel: "Level I",
      formData: {
        sectionScores: [
          { section: "Background factors", points: 6.8 },
          { section: "Disciplinary history", points: 0 },
          { section: "Good behavior and programming", points: -12.1 },
        ],
        currentLevel: "Level II",
        actualPlacementLevel: "Level I",
      },
    });
    const { questions, summary } = completion.formData as SavedFormData;
    expect(questions).toHaveLength(10);
    expect(questions).toContainEqual(
      expect.objectContaining({
        id: "s3q8",
        answer: "2 Programs x -2.1",
        points: -4.2,
      }),
    );
    expect(summary).toContainEqual({ label: "Total score", value: "-5.3" });
  });

  test("saves a worst case initial capped at 60 points", () => {
    const form = realForm(
      UsMiInitialClassificationForm,
      "usMiInitialClassificationReview2026Policy",
      residentWithGender("MALE"),
      answerAll(miMaleInitialClassificationQuestions, {
        s1q2Selection: 2,
        s3q5Selection: 30,
        s3q6Selection: 4,
        s3q7_1Selection: 1,
      }),
    );
    expect(form.questionList).toBe(miMaleInitialClassificationQuestions);

    const completion = buildUsMiCompletion(form, today);

    expect(completion).toMatchObject({
      totalScore: 60,
      calculatedLevel: "Level V",
      actualLevel: "Level V",
    });
    const { questions } = completion.formData as SavedFormData;
    expect(questions).toHaveLength(9);
    expect(questions).toContainEqual(
      expect.objectContaining({
        id: "s3q5",
        answer: "30 Placements x 4.2",
        points: 126,
      }),
    );
    expect(questions).toContainEqual(
      expect.objectContaining({
        id: "s3q7",
        answer:
          "Current incarceration period, In past 6 months: 1 x 24.1; Previous incarceration period(s), In past 36 months: 0 x 9.7",
        points: 24.1,
      }),
    );
  });

  test("saves a female initial with the female level ranges", () => {
    const form = realForm(
      UsMiInitialClassificationForm,
      "usMiInitialClassificationReview2026Policy",
      residentWithGender("FEMALE"),
      answerAll(miFemaleInitialClassificationQuestions, {
        s2q3Selection: 1,
        s3q5Selection: 1,
      }),
    );
    expect(form.questionList).toBe(miFemaleInitialClassificationQuestions);

    const completion = buildUsMiCompletion(form, today);

    expect(completion).toMatchObject({
      totalScore: 18.4,
      calculatedLevel: "Level II",
      actualLevel: "Level II",
      formData: { gender: "FEMALE" },
    });
  });

  test("throws for a real form with an override reason but no level", () => {
    const form = realForm(
      UsMiInitialClassificationForm,
      "usMiInitialClassificationReview2026Policy",
      residentWithGender("MALE"),
      answerAll(miMaleInitialClassificationQuestions, {
        override1_1Selection: 1,
        override1_2Selection: 0,
      }),
    );
    expect(form.remainingFields).toBe(0);
    expect(form.proceedToPreview).toBe(false);

    expect(() => buildUsMiCompletion(form, today)).toThrow(
      "The classification form is incomplete",
    );
  });
});
