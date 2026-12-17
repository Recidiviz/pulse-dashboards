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

import { ProgramAttendanceListPresenter } from "./ProgramAttendanceListPresenter";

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

function makePresenter(programsAttended: Array<ProgramAttended>) {
  return new ProgramAttendanceListPresenter(makeData(programsAttended));
}

describe("ProgramAttendanceListPresenter", () => {
  describe("programsAttendedByServiceType", () => {
    it("is empty when there are no programs", () => {
      expect(makePresenter([]).programsAttendedByServiceType).toEqual([]);
    });

    it("groups sessions by service type with a count and latest date", () => {
      const presenter = makePresenter([
        program("Vocational", new Date(2025, 2, 15)),
        program("Vocational", new Date(2025, 5, 1)),
        program("Vocational", new Date(2025, 3, 2)),
        program("Educational", new Date(2025, 1, 20)),
      ]);

      expect(presenter.programsAttendedByServiceType).toEqual([
        {
          programServiceType: "Vocational",
          totalSessionsAttendedCount: 3,
          latestProgramAttendedDate: new Date(2025, 5, 1),
        },
        {
          programServiceType: "Educational",
          totalSessionsAttendedCount: 1,
          latestProgramAttendedDate: new Date(2025, 1, 20),
        },
      ]);
    });

    it("orders programs by latest date, most recent first", () => {
      const presenter = makePresenter([
        program("Vocational", new Date(2025, 2, 15)),
        program("Educational", new Date(2025, 8, 1)),
        program("Therapeutic", new Date(2025, 5, 10)),
      ]);

      expect(
        presenter.programsAttendedByServiceType.map(
          (p) => p.programServiceType,
        ),
      ).toEqual(["Educational", "Therapeutic", "Vocational"]);
    });

    it("keeps data order for programs with the same latest date", () => {
      const presenter = makePresenter([
        program("Vocational", new Date(2025, 2, 15)),
        program("Educational", new Date(2025, 2, 15)),
      ]);

      expect(
        presenter.programsAttendedByServiceType.map(
          (p) => p.programServiceType,
        ),
      ).toEqual(["Vocational", "Educational"]);
    });
  });
});
