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

import { DOCTreatmentHistory } from "../types";
import { getReportDOCTreatmentHistories } from "../utils";

const DUE_DATE = new Date("2026-06-01T00:00:00.000Z");
const LOCKED_AT = new Date("2026-05-01T00:00:00.000Z");

const createProgram = (
  id: string,
  overrides: Partial<DOCTreatmentHistory> = {},
): DOCTreatmentHistory => ({
  id,
  programCategory: "Education",
  programName: "GED Preparation Course",
  completedOn: new Date("2026-01-01T00:00:00.000Z"),
  createdAt: new Date("2026-02-01T00:00:00.000Z"),
  ...overrides,
});

const ids = (histories: DOCTreatmentHistory[]) => histories.map(({ id }) => id);

describe("getReportDOCTreatmentHistories", () => {
  test("should keep completed programs on or before the due date, most recent first", () => {
    const histories = [
      createProgram("older"),
      createProgram("on-due-date", { completedOn: DUE_DATE }),
      createProgram("after-due-date", {
        completedOn: new Date("2026-07-01T00:00:00.000Z"),
      }),
      createProgram("not-completed", { completedOn: null }),
    ];

    expect(
      ids(getReportDOCTreatmentHistories(histories, DUE_DATE, null)),
    ).toEqual(["on-due-date", "older"]);
  });

  test("should keep every completed program when there's no due date", () => {
    const histories = [
      createProgram("completed"),
      createProgram("not-completed", { completedOn: null }),
    ];

    expect(ids(getReportDOCTreatmentHistories(histories, null, null))).toEqual([
      "completed",
    ]);
  });

  test("should leave out programs imported after a report locked", () => {
    const histories = [
      createProgram("before-lock"),
      createProgram("at-lock", { createdAt: LOCKED_AT }),
      // Completed before the due date, but imported after the lock
      createProgram("after-lock", {
        createdAt: new Date("2026-05-02T00:00:00.000Z"),
      }),
    ];

    expect(
      ids(getReportDOCTreatmentHistories(histories, DUE_DATE, LOCKED_AT)),
    ).toEqual(["before-lock", "at-lock"]);
  });

  test("should keep programs imported after the lock once the report is unlocked", () => {
    const histories = [
      createProgram("after-lock", {
        createdAt: new Date("2026-05-02T00:00:00.000Z"),
      }),
    ];

    expect(
      ids(getReportDOCTreatmentHistories(histories, DUE_DATE, null)),
    ).toEqual(["after-lock"]);
  });
});
