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
  describeDateDifference,
  formatDays,
  formatListDate,
  formatOrDash,
  formatShortMonthDate,
  formatTerm,
} from "./formatting";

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

describe("describeDateDifference", () => {
  it.each([
    ["2042-11-30", "2042-09-10", "81 days earlier than current law", true],
    ["2028-01-15", "2028-01-16", "1 day later than current law", false],
    ["2027-07-02", "2032-09-30", "1,917 days later than current law", false],
  ])("from %s to %s is %s", (currentLaw, sb413, text, isEarlier) => {
    expect(describeDateDifference(currentLaw, sb413)).toEqual({
      text,
      isEarlier,
    });
  });

  it("describes no difference when the dates match", () => {
    expect(describeDateDifference("2030-09-11", "2030-09-11")).toBeNull();
  });
});

describe("formatDays", () => {
  it.each([
    [0, "0 days"],
    [1, "1 day"],
    [75, "75 days"],
    [1230, "1,230 days"],
  ])("prints %d as %s", (days, expected) => {
    expect(formatDays(days)).toBe(expected);
  });
});

describe("formatTerm", () => {
  it.each([
    [{ years: 1, months: 6, days: 0 }, "1 yr 6 mo"],
    [{ years: 10, months: 0, days: 0 }, "10 yrs"],
    [{ years: 0, months: 0, days: 45 }, "45 days"],
    [{ years: 0, months: 0, days: 0 }, "0 days"],
  ])("prints %j as %s", (term, expected) => {
    expect(formatTerm(term, "OTHER")).toBe(expected);
  });

  const emptyTerm = { years: 0, months: 0, days: 0 };

  it.each([
    ["LIFE", "Life"],
    ["LWO", "Life/No Parole"],
    ["DEATH", "Death"],
    ["OTHER", "0 days"],
    [null, "0 days"],
  ] as const)("prints a %s sentence's empty term as %s", (type, expected) => {
    expect(formatTerm(emptyTerm, type)).toBe(expected);
  });

  it("prints a LIFE sentence's min term as the term", () => {
    expect(formatTerm({ years: 10, months: 0, days: 0 }, "LIFE")).toBe(
      "10 yrs",
    );
  });
});

describe("formatOrDash", () => {
  it.each([
    ["C-24-386641-1", "C-24-386641-1"],
    [null, "—"],
  ])("prints %j as %s", (value, expected) => {
    expect(formatOrDash(value)).toBe(expected);
  });
});
