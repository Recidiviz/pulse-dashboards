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

import { buildInsightsDataDateText } from "./insightsUtils";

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
