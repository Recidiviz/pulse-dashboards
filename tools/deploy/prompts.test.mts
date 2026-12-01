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

import { describe, expect, it } from "vitest";

import { validateExclusiveGroups } from "./prompts.mts";
import {
  oppsBackend,
  oppsBackendMigrateAfter,
  oppsFrontend,
} from "./services/opportunities.mts";

describe("validateExclusiveGroups", () => {
  it("allows one service from a group alongside ungrouped services", () => {
    expect(
      validateExclusiveGroups([
        oppsBackend, // exclusiveGroup: "opps-backend"
        oppsFrontend,
      ]),
    ).toBe(true);
  });

  it("allows the migrate-after backend on its own", () => {
    expect(
      validateExclusiveGroups([
        oppsBackendMigrateAfter, // exclusiveGroup: "opps-backend"
        oppsFrontend,
      ]),
    ).toBe(true);
  });

  it("allows an empty selection", () => {
    expect(validateExclusiveGroups([])).toBe(true);
  });

  it("names both services when alternatives from the same group are selected", () => {
    expect(
      validateExclusiveGroups([
        oppsBackend, // exclusiveGroup: "opps-backend"
        oppsFrontend,
        oppsBackendMigrateAfter, // exclusiveGroup: "opps-backend"
      ]),
    ).toBe(
      "Select only one of: Opportunities Backend Services, Opportunities Backend Services (migrate after deploy)",
    );
  });

  it("ignores services without a group", () => {
    expect(
      validateExclusiveGroups([
        { displayName: "First" },
        { displayName: "Second" },
      ]),
    ).toBe(true);
  });
});
