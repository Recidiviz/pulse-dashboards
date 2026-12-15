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

import { UsNycHomePresenter } from "./UsNycHomePresenter";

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
    legalStatus: "Pre-sentence",
    preSentenceDockets: [],
    programsAttended: [],
    programsAttendedLastUpdatedDate: undefined,
    sentencedDate: null,
    projectedDischargeDate: null,
    ...overrides,
  };
}

const docket: UsNycResidentJiiData["preSentenceDockets"][number] = {
  docketNumber: "CR-000101-26NY",
  nextCourtDate: new Date(2026, 11, 1),
  nextCourtTime: null,
  nextCourtLocation: null,
  nextCourtBorough: null,
};

describe("UsNycHomePresenter", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 10, 23, 12));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("shouldShowNoDatesBanner", () => {
    it("is true with no dockets and no sentence dates", () => {
      const presenter = new UsNycHomePresenter(true, false, makeData());
      expect(presenter.shouldShowNoDatesBanner).toBe(true);
    });

    it("is false with a docket", () => {
      const presenter = new UsNycHomePresenter(
        true,
        false,
        makeData({ preSentenceDockets: [docket] }),
      );
      expect(presenter.shouldShowNoDatesBanner).toBe(false);
    });

    it("is false with a docket that has no court date", () => {
      const presenter = new UsNycHomePresenter(
        true,
        false,
        makeData({
          preSentenceDockets: [{ ...docket, nextCourtDate: null }],
        }),
      );
      expect(presenter.shouldShowNoDatesBanner).toBe(false);
    });

    it("is false with a docket whose court date has passed", () => {
      const presenter = new UsNycHomePresenter(
        true,
        false,
        makeData({
          preSentenceDockets: [
            { ...docket, nextCourtDate: new Date(2026, 10, 1) },
          ],
        }),
      );
      expect(presenter.shouldShowNoDatesBanner).toBe(false);
    });

    it("is false with only a sentenced date", () => {
      const presenter = new UsNycHomePresenter(
        true,
        false,
        makeData({ sentencedDate: new Date(2026, 0, 15) }),
      );
      expect(presenter.shouldShowNoDatesBanner).toBe(false);
    });

    it("is false with only a projected discharge date", () => {
      const presenter = new UsNycHomePresenter(
        true,
        false,
        makeData({ projectedDischargeDate: new Date(2027, 5, 1) }),
      );
      expect(presenter.shouldShowNoDatesBanner).toBe(false);
    });
  });
});
