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

import { makeAutoObservable } from "mobx";

import type { UsNycResidentJiiData } from "~@jii/schemas";

function maxDate(a: Date, b: Date): Date {
  if (!a) return b;
  if (!b) return a;
  return a < b ? b : a;
}

type ProgramAttendanceSummary = {
  totalSessionsAttendedCount: number;
  latestProgramAttendedDate: Date;
};

export class ProgramAttendanceListPresenter {
  constructor(private readonly stateSpecificData: UsNycResidentJiiData) {
    makeAutoObservable(this, undefined, { autoBind: true });
  }

  get programsAttendedByServiceType(): Array<
    { programServiceType: string } & ProgramAttendanceSummary
  > {
    const programsAttendedByServiceType = new Map<
      string,
      ProgramAttendanceSummary
    >();

    for (const programAttended of this.stateSpecificData.programsAttended) {
      const existingProgramAttended = programsAttendedByServiceType.get(
        programAttended.programServiceType,
      );
      if (existingProgramAttended) {
        existingProgramAttended.totalSessionsAttendedCount += 1;
        existingProgramAttended.latestProgramAttendedDate = maxDate(
          existingProgramAttended.latestProgramAttendedDate,
          programAttended.dateAttended,
        );
      } else {
        programsAttendedByServiceType.set(programAttended.programServiceType, {
          totalSessionsAttendedCount: 1,
          latestProgramAttendedDate: programAttended.dateAttended,
        });
      }
    }
    return Array.from(
      programsAttendedByServiceType,
      ([programServiceType, summary]) => ({ programServiceType, ...summary }),
    ).sort((a, b) => {
      const aDate = a.latestProgramAttendedDate;
      const bDate = b.latestProgramAttendedDate;
      return bDate.getTime() - aDate.getTime();
    });
  }

  get countProgramsAttended(): number {
    return this.programsAttendedByServiceType.length;
  }
}
