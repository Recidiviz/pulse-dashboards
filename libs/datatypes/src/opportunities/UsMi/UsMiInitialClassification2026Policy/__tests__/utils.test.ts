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
  calculateUsMiLevelIndex,
  deriveMiInitialClassification,
  deriveMiReviewClassification,
  usMiFemaleLevelBreakdowns,
  usMiMaleLevelBreakdowns,
} from "../utils";

describe("calculateUsMiLevelIndex", () => {
  it.each([
    [0, 0],
    [7.4, 0],
    [7.5, 1],
    [16.8, 1],
    [16.9, 2],
    [49.9, 2],
    [50, 3],
    [60, 3],
    [-2.6, 0],
  ])("puts a male score of %s in level index %s", (score, expected) => {
    expect(calculateUsMiLevelIndex(score, usMiMaleLevelBreakdowns)).toBe(
      expected,
    );
  });

  it.each([
    [7.4, 0],
    [7.5, 1],
    [21.6, 1],
    [21.7, 2],
    [60, 2],
  ])("puts a female score of %s in level index %s", (score, expected) => {
    expect(calculateUsMiLevelIndex(score, usMiFemaleLevelBreakdowns)).toBe(
      expected,
    );
  });
});

describe("calculateUsMiClassificationLevels", () => {
  it("uses the calculated level for true and actual when there are no overrides", () => {
    expect(
      calculateUsMiClassificationLevels({
        totalScore: 10,
        currentLevel: "Level II",
        levelBreakdowns: usMiMaleLevelBreakdowns,
      }),
    ).toEqual({
      calculatedLevelIndex: 1,
      calculatedLevel: "Level II",
      trueLevel: "Level II",
      actualLevel: "Level II",
      levelChange: undefined,
    });
  });

  it("carries a departure through to the actual level when there is no waiver", () => {
    const levels = calculateUsMiClassificationLevels({
      totalScore: 10,
      // Selection 3 is the third level, Level IV
      override1_2Selection: 3,
      currentLevel: "Level II",
      levelBreakdowns: usMiMaleLevelBreakdowns,
    });
    expect(levels.trueLevel).toBe("Level IV");
    expect(levels.actualLevel).toBe("Level IV");
    expect(levels.levelChange).toBe("INCREASE");
  });

  it("uses the waiver level as the actual level over the departure", () => {
    const levels = calculateUsMiClassificationLevels({
      totalScore: 10,
      override1_2Selection: 3,
      override2_2Selection: 1,
      currentLevel: "Level II",
      levelBreakdowns: usMiMaleLevelBreakdowns,
    });
    expect(levels.trueLevel).toBe("Level IV");
    expect(levels.actualLevel).toBe("Level I");
    expect(levels.levelChange).toBe("DECREASE");
  });

  it("reports no change when the waiver level matches the current level", () => {
    const levels = calculateUsMiClassificationLevels({
      totalScore: 30,
      override2_2Selection: 2,
      currentLevel: "Level II",
      levelBreakdowns: usMiMaleLevelBreakdowns,
    });
    expect(levels.actualLevel).toBe("Level II");
    expect(levels.levelChange).toBeUndefined();
  });

  it("treats a selection of 0 as no override", () => {
    const levels = calculateUsMiClassificationLevels({
      totalScore: 30,
      override1_2Selection: 0,
      override2_2Selection: 0,
      currentLevel: "Level IV",
      levelBreakdowns: usMiMaleLevelBreakdowns,
    });
    expect(levels.trueLevel).toBe("Level IV");
    expect(levels.actualLevel).toBe("Level IV");
  });

  it.each([["Unknown"], [undefined]])(
    "reports no change when the current level is %s",
    (currentLevel) => {
      const levels = calculateUsMiClassificationLevels({
        totalScore: 55,
        currentLevel,
        levelBreakdowns: usMiMaleLevelBreakdowns,
      });
      expect(levels.actualLevel).toBe("Level V");
      expect(levels.levelChange).toBeUndefined();
    },
  );
});

describe("calculateUsMiClassificationLevels for female residents", () => {
  it("tops out at Level IV, since female residents have no Level V", () => {
    const levels = calculateUsMiClassificationLevels({
      totalScore: 55,
      currentLevel: "Level IV",
      levelBreakdowns: usMiFemaleLevelBreakdowns,
    });
    expect(levels.calculatedLevel).toBe("Level IV");
    expect(levels.levelChange).toBeUndefined();
  });
});

describe("deriveMiInitialClassification misconduct questions", () => {
  it("scores the current and previous incarceration periods separately", () => {
    const derived = deriveMiInitialClassification(
      {
        s3q7_1Selection: 1,
        s3q7_2Selection: 2,
        s3q8_1Selection: 3,
        s3q8_2Selection: 1,
      },
      "MALE",
    );

    expect(derived.s3q7_1Score).toBe(24.1);
    expect(derived.s3q7_2Score).toBe(19.4);
    expect(derived.s3q7Score).toBe(43.5);
    expect(derived.s3q8_1Score).toBe(18);
    expect(derived.s3q8_2Score).toBe(2);
    expect(derived.s3q8Score).toBe(20);
    expect(derived.subscores[2]).toBe(63.5);
  });

  it("counts at most 4 misconducts from previous incarceration periods", () => {
    const derived = deriveMiInitialClassification(
      { s3q7_2Selection: 6, s3q8_2Selection: 9 },
      "FEMALE",
    );

    expect(derived.s3q7_2Score).toBe(38.8);
    expect(derived.s3q8_2Score).toBe(8);
  });

  it("leaves an unanswered interval without a score", () => {
    const derived = deriveMiInitialClassification({}, "MALE");

    expect(derived.s3q7_1Score).toBeUndefined();
    expect(derived.s3q7Score).toBe(0);
  });
});

describe("deriveMiReviewClassification assaultive misconduct cap", () => {
  // Scores 13.1 (age) + 2.1 (VFO) + 42 (10 ad seg placements) = 57.2 before
  // any assaultive misconducts.
  const highScoringAnswers = {
    s1q1Selection: 0,
    s1q2Selection: 2,
    s2q3Selection: 10,
    s2q4_1Selection: 0,
    s2q4_2Selection: 0,
    s2q4_3Selection: 0,
    s2q4_4Selection: 0,
    s2q4_5Selection: 0,
    s2q5_1Selection: 0,
    s2q5_2Selection: 0,
    s2q5_3Selection: 0,
    s2q5_4Selection: 0,
    s2q6Selection: 0,
    s3q7Selection: 2,
    s3q8Selection: 0,
    s3q9Selection: 1,
    s3q10Selection: 0,
  };

  it("caps the score at the top of Level IV with no assaultive misconducts", () => {
    const derived = deriveMiReviewClassification(highScoringAnswers, "MALE");

    expect(derived.totalScore).toBe(49.9);
    expect(derived.levelFourCapApplies).toBe(true);
  });

  it("doesn't cap the score when any interval has an assaultive misconduct", () => {
    const derived = deriveMiReviewClassification(
      { ...highScoringAnswers, s2q4_5Selection: 1 },
      "MALE",
    );

    expect(derived.totalScore).toBe(60);
    expect(derived.levelFourCapApplies).toBe(false);
  });

  it("leaves a score that is already below the cap unchanged", () => {
    const derived = deriveMiReviewClassification(
      { ...highScoringAnswers, s2q3Selection: 0 },
      "MALE",
    );

    expect(derived.totalScore).toBe(15.2);
    expect(derived.levelFourCapApplies).toBe(true);
  });

  it("doesn't cap a woman's score, since women have no Level V", () => {
    const derived = deriveMiReviewClassification(highScoringAnswers, "FEMALE");

    expect(derived.totalScore).toBeGreaterThan(49.9);
    expect(derived.levelFourCapApplies).toBe(false);
  });
});
