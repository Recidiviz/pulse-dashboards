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

import { formatListDate, formatShortMonthDate } from "./formatting";

describe("formatShortMonthDate", () => {
  it("writes the month's short name without a leading zero on the day", () => {
    expect(formatShortMonthDate("2030-09-01")).toBe("Sep 1, 2030");
  });
});

describe("formatListDate", () => {
  const noDate = { date: null, isNotApplicable: false };

  it("prints a date when there is one", () => {
    expect(
      formatListDate(
        { date: "2029-07-16", isNotApplicable: false },
        "CALCULATED",
      ),
    ).toBe("Jul 16, 2029");
  });

  it("says a date a LIFE sentence rules out is not applicable", () => {
    expect(
      formatListDate({ date: null, isNotApplicable: true }, "CALCULATED"),
    ).toBe("Not applicable");
  });

  it("says a safekeeper's dates are not applicable", () => {
    expect(formatListDate(noDate, "NOT_APPLICABLE")).toBe("Not applicable");
  });

  it("says a resident with no sentences recorded yet isn't calculated", () => {
    expect(formatListDate(noDate, "NOT_YET_CALCULATED")).toBe(
      "Not yet calculated",
    );
  });

  it.each(["CALCULATED", "CALCULATION_ERROR"] as const)(
    "shows a dash for a %s resident without the date",
    (status) => {
      expect(formatListDate(noDate, status)).toBe("—");
    },
  );
});
