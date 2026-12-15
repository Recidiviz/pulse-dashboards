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

import { PersonalInfoPresenter } from "./PersonalInfoPresenter";

function makeData(
  commissaryBalance: UsNycResidentJiiData["commissaryBalance"],
): UsNycResidentJiiData {
  return {
    stateCode: "US_NYC",
    lastUpdatedDate: undefined,
    housingFacility: null,
    commissaryBalance,
    emergencyContactFullName: null,
    emergencyContactAddress: null,
    legalStatus: "Pre-sentence",
    preSentenceDockets: [],
    programsAttended: [],
    programsAttendedLastUpdatedDate: undefined,
    sentencedDate: null,
    projectedDischargeDate: null,
  };
}

describe("PersonalInfoPresenter", () => {
  let t: UsNycTFunction;

  beforeEach(async () => {
    const i18n = createI18nInstance([]);
    await i18n.reloadResources(["en"], ["US_NYC", "common"]);
    t = i18n.getFixedT("en", "US_NYC") as unknown as UsNycTFunction;
  });

  function makePresenter(
    commissaryBalance: UsNycResidentJiiData["commissaryBalance"],
  ) {
    return new PersonalInfoPresenter(makeData(commissaryBalance), t, {
      hidden: false,
      setHidden: vi.fn(),
    });
  }

  describe("commissaryBalance", () => {
    it("shows the missing copy when the balance is null", () => {
      expect(makePresenter(null).commissaryBalance).toBe(
        "No Commissary Balance Available",
      );
    });

    it("formats a zero balance as currency rather than treating it as missing", () => {
      expect(makePresenter(0).commissaryBalance).toBe("$0.00");
    });

    it("formats a positive balance as currency", () => {
      expect(makePresenter(12.5).commissaryBalance).toBe("$12.50");
    });

    it("passes the balance through to the commissary field", () => {
      const field = makePresenter(0).fields.find(
        (f) => f.id === "commissaryBalance",
      );
      expect(field?.value).toBe("$0.00");
    });
  });
});
