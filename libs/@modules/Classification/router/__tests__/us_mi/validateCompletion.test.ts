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

import { TRPCError } from "@trpc/server";

import { getStateConfig } from "../../src/states";
import { usMiClassificationConfig } from "../../src/us_mi/config";
import { validateCompletion } from "../../src/validateCompletion";
import { usMiCompletion, usMiFormData } from "../setup/fixtures";

const NOW = new Date("2026-11-09T12:00:00Z");

function messageOf(run: () => unknown): string {
  try {
    run();
  } catch (e) {
    if (e instanceof TRPCError && e.code === "BAD_REQUEST") return e.message;
    throw e;
  }
  throw new Error("Expected BAD_REQUEST");
}

describe("validateCompletion", () => {
  it("returns the validated formData", () => {
    expect(
      validateCompletion(usMiClassificationConfig, usMiCompletion(), NOW),
    ).toEqual({
      classificationType: "ANNUAL",
      formData: usMiFormData,
    });
  });

  it.each([
    ["usMiInitialClassificationReview2026Policy", "INITIAL"],
    ["usMiAnnualClassificationReview2026Policy", "ANNUAL"],
    ["usMiCustodyLevelDowngrade2026Policy", "CUSTODY_LEVEL_DOWNGRADE"],
    [
      "usMiSpecialCustodyLevelUpgrade2026Policy",
      "SPECIAL_CUSTODY_LEVEL_UPGRADE",
    ],
  ])("sets the type of a %s form to %s", (opportunityType, type) => {
    expect(
      validateCompletion(
        usMiClassificationConfig,
        usMiCompletion({ opportunityType }),
        NOW,
      ),
    ).toMatchObject({ classificationType: type });
  });

  it.each([
    [
      "an opportunity type from another state",
      { opportunityType: "usTnAnnualReclassification2026Policy" },
      "Unsupported opportunity type",
    ],
    [
      "an opportunity type that is an object key",
      { opportunityType: "constructor" },
      "Unsupported opportunity type",
    ],
    [
      "a level the state doesn't have",
      { actualLevel: "Level III" },
      "Unsupported level",
    ],
    [
      "a score above the state's cap",
      { totalScore: 60.5 },
      "Total score is out of range",
    ],
    [
      "an assessment date after today in UTC",
      { assessmentDate: new Date("2026-11-10T00:00:00Z") },
      "Assessment date is in the future",
    ],
    [
      "an assessment date that isn't UTC midnight",
      { assessmentDate: new Date("2026-10-30T04:00:00Z") },
      "Assessment date must be a calendar date",
    ],
    [
      "an assessment date a millisecond past UTC midnight",
      { assessmentDate: new Date("2026-10-30T00:00:00.001Z") },
      "Assessment date must be a calendar date",
    ],
    [
      "an unknown form schema version",
      { formSchemaVersion: "US_MI_2026_V0" },
      "Unsupported form schema version",
    ],
    [
      "formData with an unknown field",
      { formData: { ...usMiFormData, extra: "not allowed" } },
      "Form data does not match its schema",
    ],
    [
      "formData without a true security level",
      { formData: { ...usMiFormData, trueSecurityLevel: undefined } },
      "Form data does not match its schema",
    ],
    [
      "formData with a level the state doesn't have",
      { formData: { ...usMiFormData, actualPlacementLevel: "Level III" } },
      "Form data does not match its schema",
    ],
    [
      "formData with a NUL character",
      {
        formData: {
          ...usMiFormData,
          summary: [{ label: "Purpose", value: "Annual\u0000review" }],
        },
      },
      "Form data does not match its schema",
    ],
    [
      "a Michigan form with no total score",
      { totalScore: undefined },
      "Total score is required",
    ],
    [
      "an actual level that isn't the form's actual placement level",
      { actualLevel: "Level IV" },
      "Actual level does not match the form's actual placement level",
    ],
  ])("rejects %s", (_label, overrides, message) => {
    expect(
      messageOf(() =>
        validateCompletion(
          usMiClassificationConfig,
          usMiCompletion(overrides),
          NOW,
        ),
      ),
    ).toBe(message);
  });
});

describe("validateCompletion scores", () => {
  it("accepts a negative total score", () => {
    expect(() =>
      validateCompletion(
        usMiClassificationConfig,
        usMiCompletion({ totalScore: -5.3 }),
        NOW,
      ),
    ).not.toThrow();
  });

  it("accepts a question and section worth more than 100 points", () => {
    const formData = {
      ...usMiFormData,
      questions: [
        {
          id: "s3q7",
          section: "Institutional adjustment",
          prompt: "Assaultive misconducts",
          answer: "5 x 24.1",
          points: 120.5,
        },
      ],
      sectionScores: [{ section: "Institutional adjustment", points: 120.5 }],
    };

    expect(
      validateCompletion(
        usMiClassificationConfig,
        usMiCompletion({ formData }),
        NOW,
      ).formData,
    ).toEqual(formData);
  });
});

describe("validateCompletion assessment date", () => {
  it("accepts today's UTC date", () => {
    expect(() =>
      validateCompletion(
        usMiClassificationConfig,
        usMiCompletion({ assessmentDate: new Date("2026-11-09T00:00:00Z") }),
        NOW,
      ),
    ).not.toThrow();
  });

  // 10:30pm on November 9 in Michigan is already November 10 in UTC.
  it("accepts a Michigan user's local date late in the evening", () => {
    expect(() =>
      validateCompletion(
        usMiClassificationConfig,
        usMiCompletion({ assessmentDate: new Date(Date.UTC(2026, 10, 9)) }),
        new Date("2026-11-10T03:30:00Z"),
      ),
    ).not.toThrow();
  });
});

describe("getStateConfig", () => {
  it("returns Michigan's config", () => {
    expect(getStateConfig("US_MI")).toBe(usMiClassificationConfig);
  });

  it.each(["US_TN", "US_DEMO", "constructor", "__proto__"])(
    "returns undefined for %s",
    (stateCode) => {
      expect(getStateConfig(stateCode)).toBeUndefined();
    },
  );
});
