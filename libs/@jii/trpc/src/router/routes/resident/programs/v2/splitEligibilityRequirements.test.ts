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

import { splitEligibilityRequirements } from "./splitEligibilityRequirements";

describe("splitEligibilityRequirements", () => {
  test.each([undefined, ""])("is empty for %j", (value) => {
    expect(splitEligibilityRequirements(value)).toEqual([]);
  });

  test("splits on semicolons and trims each item", () => {
    expect(
      splitEligibilityRequirements("Must be 18;  Must have a sentence "),
    ).toEqual(["Must be 18", "Must have a sentence"]);
  });

  test("drops empty items, e.g. from a trailing semicolon", () => {
    expect(
      splitEligibilityRequirements("Must be 18; ; Must have a sentence;"),
    ).toEqual(["Must be 18", "Must have a sentence"]);
  });

  test("capitalizes the first letter of each item", () => {
    expect(
      splitEligibilityRequirements("must be 18; must have a sentence"),
    ).toEqual(["Must be 18", "Must have a sentence"]);
  });
});
