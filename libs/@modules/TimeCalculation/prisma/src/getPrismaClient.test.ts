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
    vi.stubEnv("TIME_CALCULATION__US_AZ_DATABASE_URL", "");
    vi.stubEnv("DATABASE_URL", "postgresql://localhost:5432/shared");

    expect(() => getPrismaClient("US_AZ")).toThrow(
      "TIME_CALCULATION__US_AZ_DATABASE_URL is not set",
    );
  });

  it("throws for a state without a database without printing any URL", () => {
    vi.stubEnv(
      "TIME_CALCULATION__US_AZ_DATABASE_URL",
      "postgresql://localhost:5432/time-calculation",
    );
    vi.stubEnv("DATABASE_URL", "postgresql://localhost:5432/shared");

    expect(() => getPrismaClient("US_XX")).toThrow(
      new Error("TIME_CALCULATION__US_XX_DATABASE_URL is not set"),
    );
  });

  it("returns one client per state, reused on every call", () => {
    vi.stubEnv(
      "TIME_CALCULATION__US_AZ_DATABASE_URL",
      "postgresql://localhost:5432/time-calculation",
    );

    const first = getPrismaClient("US_AZ");

    expect(getPrismaClient("US_AZ")).toBe(first);
    expect(PrismaClient).toHaveBeenCalledTimes(1);
  });
});
