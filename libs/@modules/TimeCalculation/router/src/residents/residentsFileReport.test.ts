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

import { z } from "zod";

import { residentsFileReport } from "./residentsFileReport";

// All residents here are synthetic.
const testResidentSchema = z.object({
  pseudonymizedId: z.string(),
  name: z.string(),
  status: z.enum(["CALCULATED", "CALCULATION_ERROR"]),
});

function report(file: unknown) {
  return residentsFileReport(
    typeof file === "string" ? file : JSON.stringify(file),
    testResidentSchema,
    (r) => r.status,
  );
}

describe("residentsFileReport", () => {
  it("counts the residents in a valid file by group", () => {
    expect(
      report({
        lastSyncedDate: "2026-11-29",
        residents: [
          { pseudonymizedId: "p-1", name: "Ada Okafor", status: "CALCULATED" },
          {
            pseudonymizedId: "p-2",
            name: "Ben Alvarez",
            status: "CALCULATION_ERROR",
          },
          { pseudonymizedId: "p-3", name: "Cora Lee", status: "CALCULATED" },
        ],
      }),
    ).toEqual({
      isValid: true,
      lines: [
        "Valid: 3 resident(s), last synced 2026-11-29",
        "  CALCULATED: 2",
        "  CALCULATION_ERROR: 1",
      ],
    });
  });

  it("names failing paths without their values", () => {
    const { isValid, lines } = report({
      lastSyncedDate: "2026-11-29",
      residents: [
        { pseudonymizedId: "p-1", name: "Ada Okafor", status: "CALCULATED" },
        { pseudonymizedId: "p-2", name: 12345, status: "SOMETHING_ELSE" },
      ],
    });

    expect(isValid).toBe(false);
    expect(lines).toEqual([
      "residents.1.name: expected string",
      "residents.1.status: expected one of CALCULATED, CALCULATION_ERROR",
      "2 problem(s) in 1 of 2 resident(s)",
    ]);
    expect(lines.join("\n")).not.toMatch(/12345|SOMETHING_ELSE/);
  });

  it("names a bad sync date", () => {
    expect(report({ lastSyncedDate: "11/29/2026", residents: [] })).toEqual({
      isValid: false,
      lines: [
        "lastSyncedDate: invalid_string",
        "1 problem(s) in 0 of 0 resident(s)",
      ],
    });
  });

  it("names residents that repeat a pseudonymized ID", () => {
    const resident = {
      pseudonymizedId: "p-1",
      name: "Ada Okafor",
      status: "CALCULATED",
    };
    expect(
      report({ lastSyncedDate: "2026-11-29", residents: [resident, resident] }),
    ).toEqual({
      isValid: false,
      lines: ["residents.1.pseudonymizedId: repeats residents.0"],
    });
  });

  it("rejects text that isn't JSON without quoting it", () => {
    expect(report('{"residents": [Ada')).toEqual({
      isValid: false,
      lines: ["The file is not valid JSON"],
    });
  });

  it("reports a file that is only null", () => {
    expect(report("null")).toEqual({
      isValid: false,
      lines: ["(file): expected object", "1 problem(s) in 0 of 0 resident(s)"],
    });
  });
});
