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

import { afterEach, beforeEach, describe, expect, test } from "vitest";

import { deriveDomainRiskLevel } from "../assessmentTypeUtils";
import {
  buildStatic99RReportText,
  getAgeAtAssessmentPoint,
  getOrasUpdatedText,
  getScoreWithAgePoint,
  getStatic99RRisk,
  STATIC_99R_INTRO,
} from "../utils";

describe("getScoreWithAgePoint", () => {
  test("adds the age point when the domain includes it", () => {
    expect(getScoreWithAgePoint({ includesAgePoint: true }, 4, 1)).toBe(5);
    expect(getScoreWithAgePoint({ includesAgePoint: true }, 4, null)).toBe(4);
  });

  test("ignores the age point when the domain doesn't include it", () => {
    expect(getScoreWithAgePoint({}, 4, 1)).toBe(4);
  });

  test("returns null when there is no score", () => {
    expect(
      getScoreWithAgePoint({ includesAgePoint: true }, null, 1),
    ).toBeNull();
  });
});

describe("getAgeAtAssessmentPoint", () => {
  test("returns 1 for ages 18 through 23", () => {
    expect(getAgeAtAssessmentPoint(18)).toBe(1);
    expect(getAgeAtAssessmentPoint(23)).toBe(1);
  });

  test("returns 0 outside 18 through 23", () => {
    expect(getAgeAtAssessmentPoint(17)).toBe(0);
    expect(getAgeAtAssessmentPoint(24)).toBe(0);
  });

  test("returns null when the age is unknown", () => {
    expect(getAgeAtAssessmentPoint(null)).toBeNull();
  });
});

describe("deriveDomainRiskLevel", () => {
  // ORAS_CST Substance Use: moderate starts at 3, high starts at 5.
  // Regression case for MO-11748: 2/6 is 33.3%, which the old percentage-based
  // bucketing misclassified as MODERATE instead of LOW.
  const substanceUseCutoffs = { moderate: 3, high: 5 };

  test("returns LOW below the moderate threshold, even when percentage math would round up", () => {
    expect(deriveDomainRiskLevel(2, substanceUseCutoffs)).toBe("LOW");
  });

  test("returns MODERATE and HIGH at their respective thresholds", () => {
    expect(deriveDomainRiskLevel(3, substanceUseCutoffs)).toBe("MODERATE");
    expect(deriveDomainRiskLevel(4, substanceUseCutoffs)).toBe("MODERATE");
    expect(deriveDomainRiskLevel(5, substanceUseCutoffs)).toBe("HIGH");
  });

  test("has no upper bound on HIGH (e.g. ORAS_SRT's 7+)", () => {
    const criminalHistoryCutoffs = { moderate: 4, high: 7 };
    expect(deriveDomainRiskLevel(7, criminalHistoryCutoffs)).toBe("HIGH");
    expect(deriveDomainRiskLevel(100, criminalHistoryCutoffs)).toBe("HIGH");
  });

  test("treats a negative score as LOW rather than unclassified", () => {
    expect(deriveDomainRiskLevel(-1, substanceUseCutoffs)).toBe("LOW");
  });

  test("returns null for a null score", () => {
    expect(deriveDomainRiskLevel(null, substanceUseCutoffs)).toBeNull();
  });
});

describe("getStatic99RRisk", () => {
  test("returns Low for scores at or below 1", () => {
    const low = { level: "LOW", label: "Low" };
    expect(getStatic99RRisk(-3)).toEqual(low);
    expect(getStatic99RRisk(1)).toEqual(low);
  });

  test("returns Low-Moderate for scores between 2 and 3", () => {
    const lowModerate = { level: "MODERATE", label: "Low-Moderate" };
    expect(getStatic99RRisk(2)).toEqual(lowModerate);
    expect(getStatic99RRisk(3)).toEqual(lowModerate);
  });

  test("returns Moderate-High for scores between 4 and 5", () => {
    const moderateHigh = { level: "MODERATE", label: "Moderate-High" };
    expect(getStatic99RRisk(4)).toEqual(moderateHigh);
    expect(getStatic99RRisk(5)).toEqual(moderateHigh);
  });

  test("returns High for scores above 5", () => {
    const high = { level: "HIGH", label: "High" };
    expect(getStatic99RRisk(6)).toEqual(high);
    expect(getStatic99RRisk(12)).toEqual(high);
  });
});

describe("buildStatic99RReportText", () => {
  test("returns just the intro when there's no score", () => {
    expect(buildStatic99RReportText("John Doe", "MALE", null)).toBe(
      STATIC_99R_INTRO,
    );
  });

  test("includes the offender name, score, and risk category label", () => {
    const text = buildStatic99RReportText("John Doe", "MALE", 6);
    expect(text).toContain(STATIC_99R_INTRO);
    expect(text).toContain(
      "John Doe scored 6 on this risk assessment instrument.",
    );
    expect(text).toContain("places John Doe in the High risk category");
  });

  test("labels scores of 2 and 3 as Low-Moderate", () => {
    expect(buildStatic99RReportText("John Doe", "MALE", 2)).toContain(
      "places John Doe in the Low-Moderate risk category",
    );
  });

  test("uses the gendered adjective when gender is known", () => {
    expect(buildStatic99RReportText("Jane Doe", "FEMALE", 0)).toContain(
      "relative to other female sex offenders.",
    );
    expect(buildStatic99RReportText("John Doe", "MALE", 0)).toContain(
      "relative to other male sex offenders.",
    );
  });

  test('falls back to "adult" when gender is null or undefined', () => {
    expect(buildStatic99RReportText("J. Doe", null, 0)).toContain(
      "relative to other adult sex offenders.",
    );
    expect(buildStatic99RReportText("J. Doe", undefined, 0)).toContain(
      "relative to other adult sex offenders.",
    );
  });
});

describe("getOrasUpdatedText", () => {
  // Tests run in UTC by default, which hides the difference between UTC and
  // local formatting.
  let originalTZ: string | undefined;
  beforeEach(() => {
    originalTZ = process.env.TZ;
    process.env.TZ = "America/Chicago";
  });
  afterEach(() => {
    process.env.TZ = originalTZ;
  });

  test("shows an imported date-only value as the same calendar day", () => {
    expect(
      getOrasUpdatedText(new Date("2026-10-27T00:00:00.000Z"), false),
    ).toBe("Last Updated:  10/27/2026");
  });

  test("shows a manual entry in the user's local time", () => {
    // 8pm Central on 10/26 is already 10/27 in UTC.
    expect(getOrasUpdatedText(new Date("2026-10-27T01:00:00.000Z"), true)).toBe(
      "Data Manually Added: 10/26/2026",
    );
  });

  test("falls back to Unknown when there is no date", () => {
    expect(getOrasUpdatedText(null, false)).toBe("Last Updated:  Unknown");
  });
});
