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
import type { UsNycTFunction } from "~@jii/translation";

export class ProgramAttendanceCardPresenter {
  constructor(
    private readonly stateSpecificData: UsNycResidentJiiData,
    private readonly t: UsNycTFunction,
  ) {
    makeAutoObservable(this, undefined, { autoBind: true });
  }

  get totalProgramsAttendedCount(): number {
    const distinctProgramServiceTypes = new Set(
      this.stateSpecificData.programsAttended.map((p) => p.programServiceType),
    );
    return distinctProgramServiceTypes.size;
  }

  get totalSessionsAttendedCount(): number {
    return this.stateSpecificData.programsAttended.length;
  }

  get earliestProgramAttendedDate(): Date {
    const datesAttended = this.stateSpecificData.programsAttended.map(
      (p) => p.dateAttended,
    );

    if (datesAttended.length === 0)
      return new Date("2024-02-01T01:00:00-05:00");

    const earliestDateAttended = datesAttended.reduce((earliest, date) =>
      date < earliest ? date : earliest,
    );

    return earliestDateAttended;
  }

  get earliestProgramAttendedString(): string {
    return this.t(($) => $.programAttendanceCard.programsAttendedDescription, {
      firstProgramAttendedDate: this.earliestProgramAttendedDate,
      formatParams: {
        firstProgramAttendedDate: { year: "numeric", month: "long" },
      },
    });
  }
}
