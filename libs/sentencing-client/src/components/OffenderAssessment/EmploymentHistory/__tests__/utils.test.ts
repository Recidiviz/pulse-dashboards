// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2025 Recidiviz, Inc.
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

import type { EmploymentHistory } from "../constants";
import { visibleEmploymentHistories } from "../utils";

const job = (
  employerName: string,
  startDate: string | null,
  importedFromDOC: boolean,
) =>
  ({
    employerName,
    startDate: startDate ? new Date(startDate) : null,
    importedFromDOC,
  }) as EmploymentHistory;

const histories = [
  job("Diner", "2021-03-01", false),
  job("Warehouse", "2024-06-01", true),
  job("No start date", null, false),
  job("Hardware Store", "2023-01-15", false),
];

describe("visibleEmploymentHistories", () => {
  it("lists jobs most recent first, with jobs that have no start date last", () => {
    expect(
      visibleEmploymentHistories(histories, true).map((h) => h.employerName),
    ).toEqual(["Warehouse", "Hardware Store", "Diner", "No start date"]);
  });

  it("leaves out jobs imported from DOC when showImported is off", () => {
    expect(
      visibleEmploymentHistories(histories, false).map((h) => h.employerName),
    ).toEqual(["Hardware Store", "Diner", "No start date"]);
  });

  it("doesn't reorder the list it's given", () => {
    visibleEmploymentHistories(histories, true);
    expect(histories[0].employerName).toBe("Diner");
  });
});
