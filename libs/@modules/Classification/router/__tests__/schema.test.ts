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

import { completeInput } from "../src/schema";
import { usMiCompletion } from "./setup/fixtures";

describe("completeInput", () => {
  it("accepts a negative total score", () => {
    expect(
      completeInput.safeParse(usMiCompletion({ totalScore: -5.3 })).success,
    ).toBeTrue();
  });

  it.each([
    ["an infinite total score", { totalScore: Infinity }],
    ["a NUL in the person's id", { personExternalId: "9000\u000001" }],
    ["a NUL in a level", { actualLevel: "Level II\u0000" }],
    ["a NUL in the opportunity type", { opportunityType: "\u0000" }],
    ["a NUL in the form schema version", { formSchemaVersion: "V1\u0000" }],
  ])("rejects %s", (_label, overrides) => {
    expect(
      completeInput.safeParse(usMiCompletion(overrides)).success,
    ).toBeFalse();
  });
});
