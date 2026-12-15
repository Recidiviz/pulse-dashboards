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

import type { UsNycResidentJiiData } from "~@jii/schemas";
import { createI18nInstance, type UsNycTFunction } from "~@jii/translation";

import { ProgramAttendanceCardPresenter } from "./ProgramAttendanceCardPresenter";

type ProgramAttended = UsNycResidentJiiData["programsAttended"][number];

function makeData(
  programsAttended: Array<ProgramAttended>,
): UsNycResidentJiiData {
  return {
    stateCode: "US_NYC",
    lastUpdatedDate: undefined,
    housingFacility: null,
    commissaryBalance: null,
    emergencyContactFullName: null,
    emergencyContactAddress: null,
    legalStatus: "Sentenced",
    preSentenceDockets: [],
    programsAttended,
    programsAttendedLastUpdatedDate: undefined,
    sentencedDate: null,
    projectedDischargeDate: null,
  };
}

function program(
  programServiceType: string,
  dateAttended: Date,
): ProgramAttended {
  return {
    programServiceType,
    programModule: null,
    dateAttended,
  };
}

describe("ProgramAttendanceCardPresenter", () => {
  let t: UsNycTFunction;

  beforeEach(async () => {
    const i18n = createI18nInstance([]);
    await i18n.reloadResources(["en"], ["US_NYC", "common"]);
    t = i18n.getFixedT("en", "US_NYC") as unknown as UsNycTFunction;
  });

  function makePresenter(programsAttended: Array<ProgramAttended>) {
    return new ProgramAttendanceCardPresenter(makeData(programsAttended), t);
  }

  describe("totalProgramsAttendedCount", () => {
    it("is 0 when there are no programs", () => {
      expect(makePresenter([]).totalProgramsAttendedCount).toBe(0);
    });

    it("counts each distinct service type once", () => {
      const presenter = makePresenter([
        program("Vocational", new Date(2025, 2, 15)),
        program("Vocational", new Date(2025, 3, 2)),
        program("Educational", new Date(2025, 4, 20)),
      ]);

      expect(presenter.totalProgramsAttendedCount).toBe(2);
    });
  });

  describe("totalSessionsAttendedCount", () => {
    it("is 0 when there are no programs", () => {
      expect(makePresenter([]).totalSessionsAttendedCount).toBe(0);
    });

    it("counts every session, including repeats of a service type", () => {
      const presenter = makePresenter([
        program("Vocational", new Date(2025, 2, 15)),
        program("Vocational", new Date(2025, 3, 2)),
        program("Educational", new Date(2025, 4, 20)),
      ]);

      expect(presenter.totalSessionsAttendedCount).toBe(3);
    });
  });

  describe("earliestProgramAttendedDate", () => {
    it("shows the earliest date as month and year, regardless of order", () => {
      const earliestDate = new Date(2025, 2, 15);
      const presenter = makePresenter([
        program("Vocational", new Date(2025, 5, 10)),
        program("Educational", new Date(2025, 2, 15)),
        program("Vocational", new Date(2025, 8, 1)),
      ]);

      expect(presenter.earliestProgramAttendedDate).toEqual(earliestDate);
    });

    it("falls back to default date when there are no programs", () => {
      const defaultEarliestDate = new Date("2024-02-01T01:00:00-05:00");
      expect(makePresenter([]).earliestProgramAttendedDate).toEqual(
        defaultEarliestDate,
      );
    });
  });
});
