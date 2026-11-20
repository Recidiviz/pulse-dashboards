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

import { usMiIntervalTitle } from "../intervalTitle";

describe("usMiIntervalTitle", () => {
  const dates = {
    zeroMonthsAgo: new Date(2026, 10, 19),
    sixMonthsAgo: new Date(2026, 4, 19),
    twelveMonthsAgo: new Date(2025, 10, 19),
    twentyFourMonthsAgo: new Date(2024, 10, 19),
    thirtySixMonthsAgo: new Date(2023, 10, 19),
  };
  const interval = (
    monthsAgo?: [0 | 6 | 12 | 24 | 36, 0 | 6 | 12 | 24 | 36],
  ) => ({
    title: "In past N months",
    multiplier: 1,
    bounds: 0,
    monthsAgo,
  });

  it("ends the most recent window the day before zeroMonthsAgo", () => {
    expect(usMiIntervalTitle(interval([0, 6]), dates)).toBe(
      "Between 0-6 months ago (May 19, 2026 - Nov 18, 2026)",
    );
  });

  it("ends a closed window the day before the newer window starts", () => {
    expect(usMiIntervalTitle(interval([6, 12]), dates)).toBe(
      "Between 6-12 months ago (Nov 19, 2025 - May 18, 2026)",
    );
  });

  it("falls back to the title without monthsAgo", () => {
    expect(usMiIntervalTitle(interval(), dates)).toBe("In past N months");
  });

  it("falls back to the title when the record lacks a date", () => {
    expect(
      usMiIntervalTitle(interval([12, 24]), {
        ...dates,
        twelveMonthsAgo: null,
      }),
    ).toBe("In past N months");
    expect(
      usMiIntervalTitle(interval([0, 6]), { ...dates, zeroMonthsAgo: null }),
    ).toBe("In past N months");
    expect(usMiIntervalTitle(interval([0, 6]), undefined)).toBe(
      "In past N months",
    );
  });
});
