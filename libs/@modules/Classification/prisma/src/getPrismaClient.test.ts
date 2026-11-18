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

import { PrismaClient } from "./client/client";
import { getPrismaClient } from "./getPrismaClient";

vi.mock("./client/client", () => ({ PrismaClient: vi.fn() }));

describe("getPrismaClient", () => {
  it("throws, naming the variable, when the state's variable is unset", () => {
    vi.stubEnv("CLASSIFICATION__US_MI_DATABASE_URL", "");
    vi.stubEnv("DATABASE_URL", "postgresql://localhost:5432/shared");

    expect(() => getPrismaClient("US_MI")).toThrow(
      new Error("CLASSIFICATION__US_MI_DATABASE_URL is not set"),
    );
  });

  it("never falls back to another state's variable", () => {
    vi.stubEnv(
      "CLASSIFICATION__US_MI_DATABASE_URL",
      "postgresql://localhost:5432/classification",
    );

    expect(() => getPrismaClient("US_TN")).toThrow(
      new Error("CLASSIFICATION__US_TN_DATABASE_URL is not set"),
    );
  });

  it("returns one client per state, reused on every call", () => {
    vi.stubEnv(
      "CLASSIFICATION__US_MI_DATABASE_URL",
      "postgresql://localhost:5432/classification",
    );

    const first = getPrismaClient("US_MI");

    expect(getPrismaClient("US_MI")).toBe(first);
    expect(PrismaClient).toHaveBeenCalledTimes(1);
  });
});
