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

import { daysBetween, formatFullName, formatIsoDate } from "./formatting";

describe("formatFullName", () => {
  it("prints given names before the surname", () => {
    expect(
      formatFullName({ givenNames: "Janice Marie", surname: "Smith" }),
    ).toBe("Janice Marie Smith");
  });
});

describe("formatIsoDate", () => {
  it("prints a date as MM/DD/YYYY and a missing one as a dash", () => {
    expect(formatIsoDate("2029-07-16")).toBe("07/16/2029");
    expect(formatIsoDate(null)).toBe("—");
  });

  it("prints an undefined date as a dash instead of throwing", () => {
    expect(formatIsoDate(undefined)).toBe("—");
  });
});

describe("daysBetween", () => {
  it("counts whole days, negative when the second date is earlier", () => {
    expect(daysBetween("2029-07-16", "2029-08-01")).toBe(16);
    expect(daysBetween("2029-08-01", "2029-07-16")).toBe(-16);
  });

  it("counts across a daylight saving change without losing a day", () => {
    expect(daysBetween("2029-03-10", "2029-03-12")).toBe(2);
  });
});
