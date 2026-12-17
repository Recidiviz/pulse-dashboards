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

import { describe, expect, test } from "vitest";

import { computeMissingMs } from "~@meetings/tasks/llm/evaluators/recording-gaps";

const START = new Date("2026-09-01T15:00:00Z");
const after = (ms: number) => new Date(START.getTime() + ms);

describe("computeMissingMs", () => {
  test("returns the wall-clock span minus the audio length", () => {
    expect(computeMissingMs(START, after(100000), 70000)).toBe(30000);
  });

  test("returns null when there is no end time", () => {
    expect(computeMissingMs(START, null, 70000)).toBeNull();
  });

  test("returns null when the end time was filled in from the audio length", () => {
    expect(computeMissingMs(START, after(70000), 70000)).toBeNull();
  });

  test("returns null when the audio is longer than the span", () => {
    expect(computeMissingMs(START, after(60000), 70000)).toBeNull();
  });

  test("returns null when the audio length is unknown", () => {
    expect(computeMissingMs(START, after(100000), null)).toBeNull();
  });
});
