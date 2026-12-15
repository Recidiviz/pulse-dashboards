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

import { hasSentenceInfoDates } from "./SentenceInfoPresenter";

function makeData(
  overrides: Partial<UsNycResidentJiiData> = {},
): UsNycResidentJiiData {
  return {
    stateCode: "US_NYC",
    lastUpdatedDate: undefined,
    housingFacility: null,
    commissaryBalance: null,
    emergencyContactFullName: null,
    emergencyContactAddress: null,
    legalStatus: null,
    preSentenceDockets: [],
    programsAttended: [],
    programsAttendedLastUpdatedDate: undefined,
    sentencedDate: null,
    projectedDischargeDate: null,
    ...overrides,
  };
}

describe("hasSentenceInfoDates", () => {
  it("is false with neither date", () => {
    expect(hasSentenceInfoDates(makeData())).toBe(false);
  });

  it("is true with only a sentenced date", () => {
    expect(
      hasSentenceInfoDates(makeData({ sentencedDate: new Date(2026, 0, 15) })),
    ).toBe(true);
  });

  it("is true with only a projected discharge date", () => {
    expect(
      hasSentenceInfoDates(
        makeData({ projectedDischargeDate: new Date(2027, 5, 1) }),
      ),
    ).toBe(true);
  });
});
