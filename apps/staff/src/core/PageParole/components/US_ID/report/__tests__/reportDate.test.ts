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

import { formatReportDate, parseReportDate, toReportDate } from "../reportDate";

describe("report dates", () => {
  // new Date("2025-02-18") reads as UTC midnight, the evening of February 17
  // in US time zones, so run these where that mistake would show.
  const originalTimeZone = process.env["TZ"];
  beforeAll(() => {
    process.env["TZ"] = "America/Los_Angeles";
  });
  afterAll(() => {
    process.env["TZ"] = originalTimeZone;
  });

  it("formats a date as MM/DD/YYYY", () => {
    expect(formatReportDate("2025-02-18")).toBe("02/18/2025");
  });

  it("parses a date at local midnight", () => {
    const date = parseReportDate("2015-12-31");

    expect([
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      date.getHours(),
    ]).toEqual([2015, 11, 31, 0]);
  });

  it("returns the day a date falls on", () => {
    expect(toReportDate(new Date(2025, 1, 18, 23, 59))).toBe("2025-02-18");
  });

  it("returns the same date after a round trip", () => {
    expect(toReportDate(parseReportDate("2026-01-05"))).toBe("2026-01-05");
  });
});
