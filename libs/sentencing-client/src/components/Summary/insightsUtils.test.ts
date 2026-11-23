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

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { SARInsight } from "../../api";
import { SARInsightFixture } from "../../api/offlineFixtures/InsightFixtures";
import {
  buildInsightsDataDateText,
  buildInsightsFootnoteText,
  getInsightDescriptionContext,
  hasTimeServedData,
} from "./insightsUtils";

const insight: NonNullable<SARInsight> = {
  ...SARInsightFixture,
  gender: "MALE",
  assessmentRiskLevel: "MODERATE",
  offense: "Robbery",
  avgPctServed: 47.4,
  timeServedNumRecords: 240,
};

describe("buildInsightsDataDateText", () => {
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

  it("shows the date the insight's data was taken", () => {
    expect(
      buildInsightsDataDateText(new Date("2026-10-13T15:00:00.000Z")),
    ).toBe("Insights reflect data from 10/13/2026");
  });

  it("shows the viewer's local date when it's already the next day in UTC", () => {
    // 9pm on 11/17 in Chicago.
    expect(
      buildInsightsDataDateText(new Date("2026-11-18T03:00:00.000Z")),
    ).toBe("Insights reflect data from 11/17/2026");
  });

  it.each([null, undefined])(
    "returns undefined when dataAsOf is %s",
    (dataAsOf) => {
      expect(buildInsightsDataDateText(dataAsOf)).toBeUndefined();
    },
  );
});

describe("buildInsightsFootnoteText", () => {
  it("lists the score range for each ORAS tool, without a record count", () => {
    expect(buildInsightsFootnoteText("MALE", "LOW")).toBe(
      "*These rates are based on records of men with low risk scores (0-14 for the ORAS-CST, 0-14 for the ORAS-SRT, 0-8 for the ORAS-PIT, or 0-9 for the ORAS-RT)",
    );
    expect(buildInsightsFootnoteText("MALE", "HIGH")).toBe(
      "*These rates are based on records of men with high risk scores (24+ for the ORAS-CST, 21+ for the ORAS-SRT, 17+ for the ORAS-PIT, or 16+ for the ORAS-RT)",
    );
  });

  it("includes the record count when one is passed", () => {
    expect(buildInsightsFootnoteText("MALE", "LOW", 1234)).toBe(
      "*These rates are based on 1,234 records of men with low risk scores (0-14 for the ORAS-CST, 0-14 for the ORAS-SRT, 0-8 for the ORAS-PIT, or 0-9 for the ORAS-RT)",
    );
  });

  it("leaves out the score range when there's no risk level", () => {
    expect(buildInsightsFootnoteText("FEMALE", null)).toBe(
      "*These rates are based on records of women",
    );
  });
});

describe("hasTimeServedData", () => {
  it("is true when there's an average and at least one time-served record", () => {
    expect(hasTimeServedData(insight)).toBe(true);
  });

  it.each([
    ["no average", { avgPctServed: null }],
    ["no record count", { timeServedNumRecords: null }],
    ["zero records", { timeServedNumRecords: 0 }],
  ])("is false with %s", (_, overrides) => {
    expect(hasTimeServedData({ ...insight, ...overrides })).toBe(false);
  });

  it.each([null, undefined])("is false when the insight is %s", (value) => {
    expect(hasTimeServedData(value)).toBe(false);
  });
});

describe("getInsightDescriptionContext", () => {
  const fallback = {
    gender: "FEMALE" as const,
    riskLevel: "HIGH" as const,
    offense: "Burglary",
  };

  it("uses the insight when there is one", () => {
    expect(getInsightDescriptionContext(insight, fallback)).toEqual({
      gender: "MALE",
      riskLevel: "MODERATE",
      offense: "Robbery",
    });
  });

  it("uses the fallback when there's no insight", () => {
    expect(getInsightDescriptionContext(null, fallback)).toEqual(fallback);
  });

  it("uses a null risk level when the fallback has none", () => {
    expect(
      getInsightDescriptionContext(undefined, {
        ...fallback,
        riskLevel: undefined,
      }),
    ).toEqual({ ...fallback, riskLevel: null });
  });

  it.each([
    ["gender", { gender: null }],
    ["offense", { offense: null }],
  ])("returns null when the fallback has no %s", (_, overrides) => {
    expect(
      getInsightDescriptionContext(null, { ...fallback, ...overrides }),
    ).toBeNull();
  });
});
