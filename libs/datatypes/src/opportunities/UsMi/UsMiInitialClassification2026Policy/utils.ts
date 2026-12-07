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

import { z } from "zod";

import { dateStringSchema } from "../../../utils/zod";
import { getSingleSectionQuestionScore } from "../../UsTn/reclassificationScoreUtils";
import {
  miFemaleReviewClassificationQuestions,
  miMaleReviewClassificationQuestions,
} from "../UsMiReviewClassification2026Policy/ReviewQuestionsSchema";
import type { UsMiReviewClassification2026DraftData } from "../UsMiReviewClassification2026Policy/schema";
import {
  miFemaleInitialClassificationQuestions,
  miMaleInitialClassificationQuestions,
  UsMiAssessmentQuestionSpec,
} from "./InitialQuestionSchema";
import type {
  ClassificationNoteData,
  prevLevelFiveNotes,
  UsMiInitialClassification2026DraftData,
} from "./schema";

export const usMiIncidentNotesSchema = z
  .object({
    incidentsList: z.array(
      z.object({
        incarcerationIncidentId: z.coerce.number(),
        incidentClass: z.string().nullable(),
        incidentDate: dateStringSchema,
        incidentTimePeriod: z.string(),
        infractionTypeRawText: z.string().nullable(),
      }),
    ),
    latestIncidentDate: dateStringSchema.nullable(),
  })
  .partial()
  .passthrough();

export const usMiAgeNotes = z
  .object({
    age: z.coerce.number(),
    noViolentOrFightThreatenPowIncInLast12Months: z.boolean(),
    servedAtLeastOneYear: z.boolean(),
    birthdate: dateStringSchema,
  })
  .partial()
  .passthrough();

export const usMiVfoNotes = z
  .object({
    assessmentDate: dateStringSchema,
    vfoLevelDetail: z.string().nullable(),
    vfoLevel: z.string(),
  })
  .passthrough();

export const usMiFelonyConvictionsNotes = z.array(
  z.object({
    description: z.string(),
    imposedDate: dateStringSchema,
    statute: z.string(),
  }),
);

export const usMiPastAdSegNotes = z
  .object({
    numAdSegStartsInPast36Months: z.coerce.number(),
    adSegStartsList: z
      .array(
        z.object({
          adSegEndDateExclusive: dateStringSchema.nullable(),
          adSegStartDate: dateStringSchema.nullable(),
        }),
      )
      .nullable(),
  })
  .passthrough();

export const usMiClassificationFormBaseSchema = z
  .object({
    ageNotes: usMiAgeNotes.nullable(),
    vfoNotes: usMiVfoNotes.nullable(),
    currentViolentIncNotes: usMiIncidentNotesSchema.nullable(),
    pastViolentIncNotes: usMiIncidentNotesSchema.nullable(),
    currentFightThreatPowIncNotes: usMiIncidentNotesSchema.nullable(),
    pastFightThreatPowIncNotes: usMiIncidentNotesSchema.nullable(),
    currentOtherIncNotes: usMiIncidentNotesSchema.nullable(),
    felonyConvictionsNotes: usMiFelonyConvictionsNotes.nullable(),
    pastAdSegNotes: usMiPastAdSegNotes.nullable(),
    ageScore: z.coerce.number().nullable(),
    calculatedTotalScore: z.coerce.number().nullable(),
    currentFightThreatPowIncScore: z.coerce.number().nullable(),
    currentOtherIncScore: z.coerce.number().nullable(),
    currentViolentIncScore: z.coerce.number().nullable(),
    pastAdSegScore: z.coerce.number().nullable(),
    pastFightThreatPowIncScore: z.coerce.number().nullable(),
    pastViolentIncScore: z.coerce.number().nullable(),
    vfoScore: z.coerce.number().nullable(),
    zeroMonthsAgo: dateStringSchema.nullish(),
    sixMonthsAgo: dateStringSchema.nullish(),
    twelveMonthsAgo: dateStringSchema.nullish(),
    twentyFourMonthsAgo: dateStringSchema.nullish(),
    thirtySixMonthsAgo: dateStringSchema.nullish(),
  })
  .partial()
  .passthrough();

export type usMiIncidentNotesSchema = z.infer<typeof usMiIncidentNotesSchema>;
export type usMiAgeNotes = z.infer<typeof usMiAgeNotes>;
export type usMiVfoNotes = z.infer<typeof usMiVfoNotes>;
export type usMiFelonyConvictionsNotes = z.infer<
  typeof usMiFelonyConvictionsNotes
>;
export type usMiPastAdSegNotes = z.infer<typeof usMiPastAdSegNotes>;

// utils

export const usMiDepartureReasons = [
  "No override",
  "Nature of recent misconduct(s) warrants increased security level.",
  "Behavior indicates that prisoner is not suitable for Level I at this time.",
  "Overall criminal history warrants security level increase.",
  "Overall institutional history warrants security level increase.",
  "Delay further security level reduction to monitor adjustment.",
  "Prisoner can be managed in reduced security level.",
  "Parole allows for security level reduction per policy.",
  "Escape history warrants higher security level.",
  "Assaultive behavior warrants higher security level.",
  "History of protection requests warrants higher security level.",
  "Investigation warrants increased security level.",
  "Former occupation warrants higher security level.",
  "Other with CFA approval.",
];

export const usMiWaiverReasons = [
  "No override",
  "Access to medical treatment",
  "Access to programming",
  "Lack of bedspace",
  "Facilitate a writ",
  "Investigation",
];

export type UsMiLevelBreakdown = { title: string; range: string };

export const usMiFemaleLevelBreakdowns: UsMiLevelBreakdown[] = [
  { title: "Level I", range: "0-7.4" },
  { title: "Level II", range: "7.5-21.6" },
  { title: "Level IV", range: "21.7-60.0" },
];

export const usMiMaleLevelBreakdowns: UsMiLevelBreakdown[] = [
  { title: "Level I", range: "0-7.4" },
  { title: "Level II", range: "7.5-16.8" },
  { title: "Level IV", range: "16.9-49.9" },
  { title: "Level V", range: "50-60" },
];

export const usMiMaleSecurityLevels = usMiMaleLevelBreakdowns.map(
  (level) => level.title,
);
export const usMiFemaleSecurityLevels = usMiFemaleLevelBreakdowns.map(
  (level) => level.title,
);

/**
 * Returns the security levels a resident of the given gender can be classified
 * at.
 */
export function usMiSecurityLevelsForGender(
  gender: string | undefined,
): string[] {
  return gender === "MALE" ? usMiMaleSecurityLevels : usMiFemaleSecurityLevels;
}

/**
 * Returns the index of the level in levelBreakdowns that totalScore falls in.
 * A score below every range counts as Level I.
 */
export function calculateUsMiLevelIndex(
  totalScore: number,
  levelBreakdowns: UsMiLevelBreakdown[],
): number {
  const index = levelBreakdowns.findLastIndex(
    (level) => Number(level.range.split("-")[0]) <= totalScore,
  );
  return Math.max(index, 0);
}

// Override level selections are dropdown indexes, and index 0 of that dropdown
// is the "Select a level..." placeholder, so level N is stored as N + 1.
function levelFromOverrideSelection(
  selection: number | undefined,
  securityLevels: string[],
): string | undefined {
  return selection ? securityLevels[selection - 1] : undefined;
}

export type UsMiClassificationLevels = {
  calculatedLevelIndex: number;
  calculatedLevel: string;
  trueLevel: string;
  actualLevel: string;
  levelChange: "INCREASE" | "DECREASE" | undefined;
};

/**
 * Returns whether actualLevel moves the resident up or down from currentLevel,
 * or undefined when currentLevel isn't in securityLevels or nothing changes.
 */
export function usMiLevelChange(
  currentLevel: string | undefined,
  actualLevel: string,
  securityLevels: string[],
): UsMiClassificationLevels["levelChange"] {
  const currentIndex = securityLevels.indexOf(currentLevel ?? "");
  const actualIndex = securityLevels.indexOf(actualLevel);
  if (currentIndex === -1) return undefined;
  if (actualIndex > currentIndex) return "INCREASE";
  if (actualIndex < currentIndex) return "DECREASE";
  return undefined;
}

/**
 * Returns the calculated, true, and actual security levels for a
 * classification form, and whether the actual level moves the resident up or
 * down from currentLevel.
 *
 * The true level is the departure override's level (override1_2Selection), or
 * the calculated level when there is no departure. The actual level is the
 * waiver override's level (override2_2Selection), or the true level when there
 * is no waiver. levelChange is undefined when currentLevel is not one of the
 * levels in levelBreakdowns, such as "Unknown", or equals the actual level.
 *
 * levelBreakdowns is the resident's gender-specific list,
 * usMiMaleLevelBreakdowns or usMiFemaleLevelBreakdowns.
 */
export function calculateUsMiClassificationLevels({
  totalScore,
  override1_2Selection,
  override2_2Selection,
  currentLevel,
  levelBreakdowns,
}: {
  totalScore: number;
  override1_2Selection?: number;
  override2_2Selection?: number;
  currentLevel: string | undefined;
  levelBreakdowns: UsMiLevelBreakdown[];
}): UsMiClassificationLevels {
  const securityLevels = levelBreakdowns.map((level) => level.title);
  const calculatedLevelIndex = calculateUsMiLevelIndex(
    totalScore,
    levelBreakdowns,
  );
  const calculatedLevel = securityLevels[calculatedLevelIndex];
  const trueLevel =
    levelFromOverrideSelection(override1_2Selection, securityLevels) ??
    calculatedLevel;
  const actualLevel =
    levelFromOverrideSelection(override2_2Selection, securityLevels) ??
    trueLevel;

  return {
    calculatedLevelIndex,
    calculatedLevel,
    trueLevel,
    actualLevel,
    levelChange: usMiLevelChange(currentLevel, actualLevel, securityLevels),
  };
}

// A bounds of 0 means the question has no maximum.
function capToBounds(
  question: Extract<UsMiAssessmentQuestionSpec, { type: "NUMBER" }>,
  amount: number,
): number {
  return question.bounds > 0 ? Math.min(amount, question.bounds) : amount;
}

function getMultiplierScore(
  question: UsMiAssessmentQuestionSpec,
  amount: number | undefined,
): number | undefined {
  if (amount === undefined || question.type !== "NUMBER") return undefined;

  if (typeof amount !== "number") return undefined;
  return Number(
    (question.multiplier * capToBounds(question, amount)).toFixed(2),
  );
}

function getSingleScore(
  question: UsMiAssessmentQuestionSpec,
  selection: number | undefined,
): number | undefined {
  if (question.type !== "SINGLE" || selection === undefined) return undefined;

  return getSingleSectionQuestionScore(question, selection);
}

export type UsMiOverrideType = {
  title: string;
  description: string;
  reasonsTitle: string;
  reasons: string[];
  levelTitle: string;
  levelSubText: string;
};

export const usMiOverrideQuestions: UsMiOverrideType[] = [
  {
    title: "Departure override based on resident's behavior",
    description:
      "Changes the resident's level based on their own behavior, history, or circumstances.",
    reasonsTitle: "Departure reason",
    reasons: usMiDepartureReasons,
    levelTitle: "True security level",
    levelSubText:
      "The level the resident should be classified at after a departure.",
  },
  {
    title: "Waiver override for facility operations",
    description:
      "Changes the resident's level for reasons unrelated to behavior, like facility, medical, or procedural needs.",
    reasonsTitle: "Waiver reason",
    reasons: usMiWaiverReasons,
    levelTitle: "Actual placement level",
    levelSubText:
      "Where this resident is actually housed, which can differ from their true security level for reasons unrelated to their behavior (space, medical, programming, etc.).",
  },
];
export function calculateUsMiAgeOptionSelection(
  question: UsMiAssessmentQuestionSpec,
  note: usMiAgeNotes | null | undefined,
) {
  const age = note?.age;
  if (!age || question.type !== "SINGLE") return;
  const re = / |-/;

  // Only the review age question has a second "25 or Younger" option, at index
  // 1, for residents with qualifying good behavior. In the initial question
  // index 1 is "26-30", so the behavior flags must not apply there.
  const hasGoodBehaviorOption =
    question.options[1]?.text === question.options[0]?.text;
  const goodBehavior =
    hasGoodBehaviorOption &&
    note?.noViolentOrFightThreatenPowIncInLast12Months &&
    note?.servedAtLeastOneYear;

  for (const [index, value] of question.options.entries()) {
    const lowerBounds = Number(value.text.split(re)[0]);
    if (age < lowerBounds) {
      if (index === 0) {
        // if good behavior is true then we want the option
        // with subtext of good behavior for 25 and younger
        if (goodBehavior) return 1;
        // if they are not both true
        // then we want to return the standard 25 and younger option
        else return 0;
      } else return index - 1;
    }

    if (age === lowerBounds) {
      // this is in the instance that 25 or younger is caught
      if (goodBehavior && index === 0) return 1;
      return index;
    }
  }

  return question.options.length - 1;
}

function getVfoOptionText(vfoLevelDetail: string | null | undefined) {
  switch (vfoLevelDetail?.toUpperCase()) {
    case "LOW":
      return "Low";
    case "MEDIUM":
      return "Medium";
    case "HIGH":
      return "High";
    default:
      return "None";
  }
}

export const US_MI_MAX_TOTAL_SCORE = 60;
export const US_MI_MIN_TOTAL_SCORE = 0;

// The top of men's Level IV. A man's review form with no assaultive
// misconducts in the past 36 months can't score above it. Women have no Level
// V, so the cap doesn't apply to them.
export const US_MI_NO_ASSAULTIVE_MISCONDUCT_MAX_SCORE = 49.9;

export const US_MI_NO_ASSAULTIVE_MISCONDUCT_CAP_NOTE = {
  title: "Capped at 49.9.",
  detail: "No serious assaultive incident in past 36 months (Review Q4 is 0).",
};

// The female VFO question has no "High" option, so a high score falls back to
// "None", which carries the same score as "Medium".
export function calculateUsMiVfoOptionSelection(
  question: UsMiAssessmentQuestionSpec,
  vfoLevelDetail: string | null | undefined,
) {
  if (question.type !== "SINGLE") return;
  const optionTexts = question.options.map((option) => option.text);
  const index = optionTexts.indexOf(getVfoOptionText(vfoLevelDetail));
  return index === -1 ? optionTexts.indexOf("None") : index;
}

export function calculateUsMiReleasedFromLevelFive(
  note: prevLevelFiveNotes | null,
) {
  // if the note is null or undefined or the hadPrevTrueLevel5Release is set to 0
  // then we want this question to be marked as 'No'
  if (!note || note.hadPrevTrueLevel5Release === 0) return 1;
  return 0;
}

export function countUsMiIncidents(
  note: usMiIncidentNotesSchema | null | undefined,
): number | undefined {
  return note?.incidentsList?.length ?? 0;
}

function classificationNote<K extends keyof ClassificationNoteData>(
  kind: K,
  data: ClassificationNoteData[K] | null | undefined,
): { kind: K; data: ClassificationNoteData[K] } | null {
  return data ? { kind, data } : null;
}

export const usMiOverrideSelections = {
  override1_1Selection: "override1_2Selection",
  override2_1Selection: "override2_2Selection",
};

// These match the option scores of the good behavior question in
// ReviewQuestionsSchema.ts.
const US_MI_GOOD_BEHAVIOR_FOUR_MONTH_SCORE = -2.6;
export const US_MI_GOOD_BEHAVIOR_PAST_YEAR_SCORE = -1.7;

export function hasUsMiFourMonthGoodBehavior(
  pastFourMonthsScore: number | null | undefined,
) {
  return pastFourMonthsScore === US_MI_GOOD_BEHAVIOR_FOUR_MONTH_SCORE;
}

export function getUsMiIncidentsInPeriod(
  note: usMiIncidentNotesSchema["incidentsList"] | undefined,
  period: string,
): usMiIncidentNotesSchema | undefined {
  if (!note) {
    return undefined;
  }
  const incidents = note.filter(
    (incident) => incident.incidentTimePeriod === period,
  );

  return incidents.length ? { incidentsList: incidents } : undefined;
}

// Returns the intervals of a MULTIPLE question in display order, current
// incarceration period first. In the review form's violent misconducts
// question, indexes 0-3 are the current period intervals and index 4 is
// previous periods.
function getSubsubsections(question: UsMiAssessmentQuestionSpec) {
  return question.type === "MULTIPLE"
    ? question.subsections.flatMap((section) => section.subsubsections)
    : [];
}

function getSubsubsectionScore(
  subsubsection: { multiplier: number; bounds: number } | undefined,
  amount: number | undefined,
): number | undefined {
  if (!subsubsection || typeof amount !== "number") return undefined;
  const capped =
    subsubsection.bounds > 0 ? Math.min(amount, subsubsection.bounds) : amount;
  return Number((subsubsection.multiplier * capped).toFixed(2));
}

export function deriveMiInitialClassification(
  formData: Partial<UsMiInitialClassification2026DraftData>,
  gender: string | undefined,
) {
  const {
    s1q1Selection,
    s1q2Selection,

    s2q3Selection,
    s2q4Selection,

    s3q5Selection,
    s3q6Selection,
    s3q9Selection,

    // overrides
    override1_1Selection,
    override1_2Selection,
    override2_1Selection,
    override2_2Selection,
  } = formData;

  // section 1
  const questionsList =
    gender === "MALE"
      ? miMaleInitialClassificationQuestions
      : miFemaleInitialClassificationQuestions;

  const s1q1 = questionsList[0].questions[0];
  const s1q1Score = getSingleScore(s1q1, s1q1Selection);
  const s1q2 = questionsList[0].questions[1];
  const s1q2Score = getSingleScore(s1q2, s1q2Selection);

  let s1SubScore = (s1q1Score || 0) + (s1q2Score || 0);
  s1SubScore = Number(s1SubScore.toFixed(2));

  // section 2

  const s2q3 = questionsList[1].questions[0];
  const s2q3Score = getSingleScore(s2q3, s2q3Selection);
  const s2q4 = questionsList[1].questions[1];
  const s2q4Score = getSingleScore(s2q4, s2q4Selection);

  let s2SubScore = (s2q3Score || 0) + (s2q4Score || 0);
  s2SubScore = Number(s2SubScore.toFixed(2));

  // section 3

  const s3q5 = questionsList[2].questions[0];
  const s3q5Score = getMultiplierScore(s3q5, s3q5Selection);

  const s3q6 = questionsList[2].questions[1];
  const s3q6Score = getSingleScore(s3q6, s3q6Selection);

  const s3q7Subsubsections = getSubsubsections(questionsList[2].questions[2]);
  const s3q7_1Score = getSubsubsectionScore(
    s3q7Subsubsections[0],
    formData.s3q7_1Selection,
  );
  const s3q7_2Score = getSubsubsectionScore(
    s3q7Subsubsections[1],
    formData.s3q7_2Selection,
  );
  const s3q7Score = Number(
    ((s3q7_1Score || 0) + (s3q7_2Score || 0)).toFixed(2),
  );

  const s3q8Subsubsections = getSubsubsections(questionsList[2].questions[3]);
  const s3q8_1Score = getSubsubsectionScore(
    s3q8Subsubsections[0],
    formData.s3q8_1Selection,
  );
  const s3q8_2Score = getSubsubsectionScore(
    s3q8Subsubsections[1],
    formData.s3q8_2Selection,
  );
  const s3q8Score = Number(
    ((s3q8_1Score || 0) + (s3q8_2Score || 0)).toFixed(2),
  );

  const s3q9 = questionsList[2].questions[4];
  const s3q9Score = getMultiplierScore(s3q9, s3q9Selection);

  let s3SubScore =
    (s3q5Score || 0) +
    (s3q6Score || 0) +
    s3q7Score +
    s3q8Score +
    (s3q9Score || 0);

  s3SubScore = Number(s3SubScore.toFixed(2));

  const s1q1Notes = classificationNote("age", formData.ageNotes);

  const s1q2Notes = classificationNote("vfo", formData.vfoNotes);

  const s2q3Notes = classificationNote("releases", formData.prevLevelFiveNotes);

  const s2q4Notes = classificationNote(
    "felony",
    formData.felonyConvictionsNotes,
  );

  const s3q5Notes = classificationNote("adSeg", formData.pastAdSegNotes);

  // MULTIPLE questions get a CurrentNotes and a PastNotes entry, one for each
  // incarceration period, instead of a single Notes entry.
  const s3q7CurrentNotes = classificationNote(
    "incidents",
    formData.currentViolentIncNotes,
  );
  const s3q7PastNotes = classificationNote(
    "incidents",
    formData.pastViolentIncNotes,
  );
  const s3q8CurrentNotes = classificationNote(
    "incidents",
    formData.currentFightThreatPowIncNotes,
  );
  const s3q8PastNotes = classificationNote(
    "incidents",
    formData.pastFightThreatPowIncNotes,
  );
  const s3q9Notes = classificationNote(
    "incidents",
    formData.currentOtherIncNotes,
  );

  const totalScore = Number((s1SubScore + s2SubScore + s3SubScore).toFixed(2));

  return {
    // section 1
    s1q1Score,
    s1q2Score,
    // section 2
    s2q3Score,
    s2q4Score,
    // section 3
    s3q5Score,
    s3q6Score,
    s3q7Score,
    s3q7_1Score,
    s3q7_2Score,
    s3q8Score,
    s3q8_1Score,
    s3q8_2Score,
    s3q9Score,
    subscores: [s1SubScore, s2SubScore, s3SubScore],
    totalScore: Math.max(
      US_MI_MIN_TOTAL_SCORE,
      Math.min(totalScore, US_MI_MAX_TOTAL_SCORE),
    ),
    s1q1Notes,
    s1q2Notes,
    s2q3Notes,
    s2q4Notes,
    s3q5Notes,
    s3q7CurrentNotes,
    s3q7PastNotes,
    s3q8CurrentNotes,
    s3q8PastNotes,
    s3q9Notes,

    // overrides
    override1_1Selection,
    override1_2Selection,
    override2_1Selection,
    override2_2Selection,
  };
}

export function deriveMiReviewClassification(
  formData: Partial<UsMiReviewClassification2026DraftData>,
  gender: string | undefined,
) {
  const {
    override1_1Selection,
    override1_2Selection,
    override2_1Selection,
    override2_2Selection,
  } = formData;

  const questionsList =
    gender === "MALE"
      ? miMaleReviewClassificationQuestions
      : miFemaleReviewClassificationQuestions;

  // section 1
  const s1q1Score = getSingleScore(
    questionsList[0].questions[0],
    formData.s1q1Selection,
  );
  const s1q2Score = getSingleScore(
    questionsList[0].questions[1],
    formData.s1q2Selection,
  );

  const s1SubScore = Number(((s1q1Score || 0) + (s1q2Score || 0)).toFixed(2));

  // section 2
  const s2q3Score = getMultiplierScore(
    questionsList[1].questions[0],
    formData.s2q3Selection,
  );

  const s2q4Subsubsections = getSubsubsections(questionsList[1].questions[1]);
  const s2q4_1Score = getSubsubsectionScore(
    s2q4Subsubsections[0],
    formData.s2q4_1Selection,
  );
  const s2q4_2Score = getSubsubsectionScore(
    s2q4Subsubsections[1],
    formData.s2q4_2Selection,
  );
  const s2q4_3Score = getSubsubsectionScore(
    s2q4Subsubsections[2],
    formData.s2q4_3Selection,
  );
  const s2q4_4Score = getSubsubsectionScore(
    s2q4Subsubsections[3],
    formData.s2q4_4Selection,
  );
  const s2q4_5Score = getSubsubsectionScore(
    s2q4Subsubsections[4],
    formData.s2q4_5Selection,
  );
  const s2q4Score = Number(
    (
      (s2q4_1Score || 0) +
      (s2q4_2Score || 0) +
      (s2q4_3Score || 0) +
      (s2q4_4Score || 0) +
      (s2q4_5Score || 0)
    ).toFixed(2),
  );

  const s2q5Subsubsections = getSubsubsections(questionsList[1].questions[2]);
  const s2q5_1Score = getSubsubsectionScore(
    s2q5Subsubsections[0],
    formData.s2q5_1Selection,
  );
  const s2q5_2Score = getSubsubsectionScore(
    s2q5Subsubsections[1],
    formData.s2q5_2Selection,
  );
  const s2q5_3Score = getSubsubsectionScore(
    s2q5Subsubsections[2],
    formData.s2q5_3Selection,
  );
  const s2q5_4Score = getSubsubsectionScore(
    s2q5Subsubsections[3],
    formData.s2q5_4Selection,
  );
  const s2q5Score = Number(
    (
      (s2q5_1Score || 0) +
      (s2q5_2Score || 0) +
      (s2q5_3Score || 0) +
      (s2q5_4Score || 0)
    ).toFixed(2),
  );

  const s2q6Score = getMultiplierScore(
    questionsList[1].questions[3],
    formData.s2q6Selection,
  );

  const s2SubScore = Number(
    ((s2q3Score || 0) + s2q4Score + s2q5Score + (s2q6Score || 0)).toFixed(2),
  );

  // section 3
  const s3q7Score = getSingleScore(
    questionsList[2].questions[0],
    formData.s3q7Selection,
  );
  const s3q8Score = getMultiplierScore(
    questionsList[2].questions[1],
    formData.s3q8Selection,
  );
  const s3q9Score = getSingleScore(
    questionsList[2].questions[2],
    formData.s3q9Selection,
  );
  const s3q10Score = getMultiplierScore(
    questionsList[2].questions[3],
    formData.s3q10Selection,
  );

  const s3SubScore = Number(
    (
      (s3q7Score || 0) +
      (s3q8Score || 0) +
      (s3q9Score || 0) +
      (s3q10Score || 0)
    ).toFixed(2),
  );

  const totalScore = Math.max(
    US_MI_MIN_TOTAL_SCORE,
    Math.min(
      Number((s1SubScore + s2SubScore + s3SubScore).toFixed(2)),
      US_MI_MAX_TOTAL_SCORE,
    ),
  );

  // Every Q4 interval, current and previous periods, covers the past 36
  // months, so all of them at 0 means no assaultive misconducts in that time.
  // That keeps a man out of Level V; women have no Level V to keep out of.
  const levelFourCapApplies =
    gender === "MALE" &&
    [
      formData.s2q4_1Selection,
      formData.s2q4_2Selection,
      formData.s2q4_3Selection,
      formData.s2q4_4Selection,
      formData.s2q4_5Selection,
    ].every((selection) => selection === 0);

  return {
    // section 1
    s1q1Score,
    s1q2Score,

    // section 2
    s2q3Score,
    s2q4Score,
    s2q4_1Score,
    s2q4_2Score,
    s2q4_3Score,
    s2q4_4Score,
    s2q4_5Score,
    s2q5Score,
    s2q5_1Score,
    s2q5_2Score,
    s2q5_3Score,
    s2q5_4Score,
    s2q6Score,

    // section 3
    s3q7Score,
    s3q8Score,
    s3q9Score,
    s3q10Score,

    subscores: [s1SubScore, s2SubScore, s3SubScore],
    totalScore: levelFourCapApplies
      ? Math.min(totalScore, US_MI_NO_ASSAULTIVE_MISCONDUCT_MAX_SCORE)
      : totalScore,
    levelFourCapApplies,

    s1q1Notes: classificationNote("age", formData.ageNotes),
    s1q2Notes: classificationNote("vfo", formData.vfoNotes),
    s2q3Notes: classificationNote("adSeg", formData.pastAdSegNotes),
    // MULTIPLE questions get a CurrentNotes and a PastNotes entry, one for
    // each incarceration period, instead of a single Notes entry.
    s2q4CurrentNotes: classificationNote(
      "incidents",
      formData.currentViolentIncNotes,
    ),
    s2q4PastNotes: classificationNote(
      "incidents",
      formData.pastViolentIncNotes,
    ),
    s2q5CurrentNotes: classificationNote(
      "incidents",
      formData.currentFightThreatPowIncNotes,
    ),
    s2q5PastNotes: classificationNote(
      "incidents",
      formData.pastFightThreatPowIncNotes,
    ),
    s2q6Notes: classificationNote("incidents", formData.currentOtherIncNotes),
    s3q7Notes: hasUsMiFourMonthGoodBehavior(formData.goodBehPastFourMonthScore)
      ? classificationNote(
          "goodBehaviorFourMonth",
          formData.goodBehPastFourMonthNotes ?? {
            latestAdSegPlacement: null,
            latestIncidents: [],
          },
        )
      : classificationNote(
          "goodBehaviorPastYear",
          formData.goodBehPastYearNotes ?? {},
        ),
    s3q8Notes: classificationNote(
      "programs",
      formData.programCompleteCoreNotes?.coreProgramCompletionsList,
    ),
    s3q9Notes: classificationNote(
      "programs",
      formData.programCompleteHighNotes?.highProgramCompletionsList,
    ),

    // overrides
    override1_1Selection,
    override1_2Selection,
    override2_1Selection,
    override2_2Selection,
  };
}
