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

import { parseISO } from "date-fns";

import type { UsNycResidentJiiData } from "~@jii/schemas";
import { createI18nInstance, type UsNycTFunction } from "~@jii/translation";

import { ScheduledCourtDatesPresenter } from "./ScheduledCourtDatesPresenter";

type Docket = UsNycResidentJiiData["preSentenceDockets"][number];

function makeData(dockets: Array<Docket>): UsNycResidentJiiData {
  return {
    stateCode: "US_NYC",
    lastUpdatedDate: undefined,
    housingFacility: null,
    commissaryBalance: null,
    emergencyContactFullName: null,
    emergencyContactAddress: null,
    legalStatus: "Pre-sentence",
    preSentenceDockets: dockets,
    programsAttended: [],
    programsAttendedLastUpdatedDate: undefined,
    sentencedDate: null,
    projectedDischargeDate: null,
  };
}

describe("ScheduledCourtDatesPresenter", () => {
  let t: UsNycTFunction;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 10, 23, 12));
    const i18n = createI18nInstance([]);
    await i18n.reloadResources(["en"], ["US_NYC", "common"]);
    t = i18n.getFixedT("en", "US_NYC") as unknown as UsNycTFunction;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("past court dates", () => {
    function docket(docketNumber: string, nextCourtDate: Date | null): Docket {
      return {
        docketNumber,
        nextCourtDate,
        nextCourtTime: null,
        nextCourtLocation: null,
        nextCourtBorough: null,
      };
    }

    let presenter: ScheduledCourtDatesPresenter;

    beforeEach(() => {
      presenter = new ScheduledCourtDatesPresenter(
        makeData([
          {
            ...docket("CR-000201-26NY", new Date(2026, 10, 22)),
            nextCourtTime: "9:00 AM",
            nextCourtBorough: "K",
          },
          docket("CR-000202-26NY", new Date(2026, 10, 23)),
        ]),
        t,
      );
    });

    function dateFor(id: string) {
      return presenter.scheduledCourtDatesData.dates.find((d) => d.id === id);
    }

    it("shows a past date as waiting for an update", () => {
      expect(dateFor("CR-000201-26NY")).toEqual({
        id: "CR-000201-26NY",
        date: undefined,
      });
      expect(presenter.dateIdOverride[0]).toEqual({
        id: "CR-000201-26NY",
        label: "Scheduled court date for docket: CR-000201-26NY",
        description:
          "Your next court date has not been updated yet for this docket. If you had a virtual court hearing recently, this information may take several days to update. Please check again later.",
      });
      expect(presenter.hasDockets).toBe(true);
    });

    it("shows a court date of today as usual", () => {
      expect(dateFor("CR-000202-26NY")).toEqual({
        id: "CR-000202-26NY",
        date: new Date(2026, 10, 23),
      });
      expect(presenter.dateIdOverride[1].description).not.toBe(
        presenter.dateIdOverride[0].description,
      );
    });
  });

  describe("card order", () => {
    function docket(docketNumber: string, nextCourtDate: Date | null): Docket {
      return {
        docketNumber,
        nextCourtDate,
        nextCourtTime: null,
        nextCourtLocation: null,
        nextCourtBorough: null,
      };
    }

    it("puts the earliest upcoming date first and past or missing dates last", () => {
      const presenter = new ScheduledCourtDatesPresenter(
        makeData([
          docket("CR-000301-26NY", new Date(2026, 10, 20)),
          docket("CR-000302-26NY", new Date(2026, 11, 15)),
          docket("CR-000303-26NY", null),
          docket("CR-000304-26NY", new Date(2026, 11, 1)),
        ]),
        t,
      );

      expect(presenter.scheduledCourtDatesData.dates).toEqual([
        { id: "CR-000304-26NY", date: new Date(2026, 11, 1) },
        { id: "CR-000302-26NY", date: new Date(2026, 11, 15) },
        { id: "CR-000301-26NY", date: undefined },
        { id: "CR-000303-26NY", date: undefined },
      ]);
    });
  });

  describe("court dates more than 180 days away", () => {
    function docket(docketNumber: string, nextCourtDate: Date | null): Docket {
      return {
        docketNumber,
        nextCourtDate,
        nextCourtTime: null,
        nextCourtLocation: null,
        nextCourtBorough: null,
      };
    }

    // Today is Nov 23, 2026, so 180 days away is May 22, 2027.
    let presenter: ScheduledCourtDatesPresenter;

    beforeEach(() => {
      presenter = new ScheduledCourtDatesPresenter(
        makeData([
          docket("CR-000401-26NY", new Date(2027, 4, 23)),
          docket("CR-000402-26NY", new Date(2027, 4, 22)),
          docket("CR-000403-26NY", null),
          docket("CR-000404-26NY", new Date(2026, 11, 1)),
        ]),
        t,
      );
    });

    it("shows a date 181 days away as waiting for an update", () => {
      expect(presenter.dateIdOverride[0]).toEqual({
        id: "CR-000401-26NY",
        label: "Scheduled court date for docket: CR-000401-26NY",
        description:
          "Your next court date has not been updated yet for this docket. If you had a virtual court hearing recently, this information may take several days to update. Please check again later.",
      });
    });

    it("shows a date exactly 180 days away as usual", () => {
      expect(presenter.dateIdOverride[1]).toEqual({
        id: "CR-000402-26NY",
        label: "Scheduled court date for docket: CR-000402-26NY",
        description: undefined,
      });
    });

    it("puts a date more than 180 days away last, with the missing dates", () => {
      expect(presenter.scheduledCourtDatesData.dates).toEqual([
        { id: "CR-000404-26NY", date: new Date(2026, 11, 1) },
        { id: "CR-000402-26NY", date: new Date(2027, 4, 22) },
        { id: "CR-000401-26NY", date: undefined },
        { id: "CR-000403-26NY", date: undefined },
      ]);
    });
  });

  describe("dockets without a docket number", () => {
    let presenter: ScheduledCourtDatesPresenter;

    beforeEach(() => {
      presenter = new ScheduledCourtDatesPresenter(
        makeData([
          {
            docketNumber: null,
            nextCourtDate: new Date(2026, 11, 1),
            nextCourtTime: "9:00 AM",
            nextCourtLocation: "SNC2",
            nextCourtBorough: null,
          },
          {
            docketNumber: "CR-000102-26NY",
            nextCourtDate: new Date(2026, 11, 8),
            nextCourtTime: "3:00 PM",
            nextCourtLocation: null,
            nextCourtBorough: null,
          },
          {
            docketNumber: null,
            nextCourtDate: new Date(2026, 11, 15),
            nextCourtTime: null,
            nextCourtLocation: null,
            nextCourtBorough: "K",
          },
        ]),
        t,
      );
    });

    it("gets a distinct id for each docket", () => {
      const dataIds = presenter.scheduledCourtDatesData.dates.map((d) => d.id);
      const labelIds = presenter.dateIdOverride.map((l) => l.id);

      expect(dataIds).toEqual([
        "unknown-docket-0",
        "CR-000102-26NY",
        "unknown-docket-2",
      ]);
      expect(labelIds).toEqual(dataIds);
    });

    it("labels each docket with its own number or the unknown copy", () => {
      expect(presenter.dateIdOverride).toEqual([
        {
          id: "unknown-docket-0",
          label: "Scheduled court date for docket: Unknown Docket Number",
          description:
            "9:00 AM at Manhattan Supreme Court - Female Area, 100 Centre St, New York, NY 10013.",
        },
        {
          id: "CR-000102-26NY",
          label: "Scheduled court date for docket: CR-000102-26NY",
          description: undefined,
        },
        {
          id: "unknown-docket-2",
          label: "Scheduled court date for docket: Unknown Docket Number",
          description: "In Brooklyn.",
        },
      ]);
    });
  });

  describe("court times", () => {
    function describeDocket(
      nextCourtDate: Date,
      nextCourtTime: Docket["nextCourtTime"],
      location: Docket["nextCourtLocation"],
    ) {
      const presenter = new ScheduledCourtDatesPresenter(
        makeData([
          {
            docketNumber: "CR-000103-26NY",
            nextCourtDate,
            nextCourtTime,
            nextCourtLocation: location,
            nextCourtBorough: "K",
          },
        ]),
        t,
      );
      return presenter.dateIdOverride[0].description;
    }

    it("shows the exported time", () => {
      expect(describeDocket(parseISO("2026-12-01"), "9:00 AM", "SKA3")).toBe(
        "9:00 AM at Brooklyn Supreme Court - Adams / 3rd Floor, in Brooklyn.",
      );
    });

    it("leaves out a null time", () => {
      expect(
        describeDocket(parseISO("2026-12-01T00:00:00"), null, "SKA3"),
      ).toBe("At Brooklyn Supreme Court - Adams / 3rd Floor, in Brooklyn.");
    });

    it("includes the address of a court that has one", () => {
      expect(describeDocket(parseISO("2026-12-01"), "9:00 AM", "CKS1")).toBe(
        "9:00 AM at Brooklyn Criminal Court - Arraignment 1, 120 Schermerhorn St, Brooklyn, NY 11201, in Brooklyn.",
      );
    });

    it("includes the address without a time", () => {
      expect(describeDocket(parseISO("2026-12-01"), null, "CKS1")).toBe(
        "At Brooklyn Criminal Court - Arraignment 1, 120 Schermerhorn St, Brooklyn, NY 11201, in Brooklyn.",
      );
    });

    it("shows only the borough with a time when there is no location", () => {
      expect(
        describeDocket(parseISO("2026-12-01T13:00:00"), "1:00 PM", null),
      ).toBe("1:00 PM in Brooklyn.");
    });
  });
});
