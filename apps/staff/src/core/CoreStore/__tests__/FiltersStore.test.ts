// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2024 Recidiviz, Inc.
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

import {
  defaultPopulationFilterValues,
  IdPopulationFilterOptions,
  NyPopulationFilterOptions,
} from "~shared-pathways";

import MetricsStore from "../../../core/CoreStore/MetricsStore";
import { RootStore } from "../../../RootStore";
import TenantStore from "../../../RootStore/TenantStore";
import UserStore from "../../../RootStore/UserStore";
import CoreStore from "..";

let coreStore: CoreStore;

vi.mock("../../../RootStore/UserStore");
vi.mock("../../../RootStore/TenantStore");
vi.mock("../../../core/CoreStore/MetricsStore");

beforeEach(() => {
  vi.mocked(UserStore).mockImplementation(function () {
    return {
      user: {},
    };
  });
  vi.mocked(TenantStore).mockImplementation(function () {
    return {
      currentTenantId: "US_ID",
    };
  });
  vi.mocked(MetricsStore).mockImplementation(function () {
    return {
      current: {
        filters: {
          enabledFilters: [],
        },
        hydrationState: {
          status: "hydrated",
        },
        dynamicFilterOptions: {},
      },
    };
  });
});

describe("FiltersStore", () => {
  beforeEach(() => {
    coreStore = new CoreStore(new RootStore());
  });

  describe("default filter values", () => {
    it("are set correctly by default", () => {
      expect(coreStore.filtersStore.filters).toEqual(
        defaultPopulationFilterValues,
      );
    });
  });

  describe("setFilters", () => {
    it("updates the filter values", () => {
      const expected = {
        ...defaultPopulationFilterValues,
        sex: ["FEMALE"],
      };
      coreStore.filtersStore.setFilters({ sex: ["FEMALE"] });
      expect(coreStore.filtersStore.filters).toEqual(expected);
    });

    it("defaults to ALL if the filter value is not loaded yet", () => {
      const expected = {
        ...defaultPopulationFilterValues,
        facility: ["ALL"],
      };
      coreStore.filtersStore.setFilters({ facility: undefined });
      expect(coreStore.filtersStore.filters).toEqual(expected);
    });

    it("keeps an empty selection, which is not the same as no value yet", () => {
      const expected = {
        ...defaultPopulationFilterValues,
        facility: [],
      };
      // The reader cleared every option. That matches nothing, so it must not
      // be turned back into ALL, which would show everything instead.
      coreStore.filtersStore.setFilters({ facility: [] });
      expect(coreStore.filtersStore.filters).toEqual(expected);
    });
  });

  describe("timePeriodLabel", () => {
    it("returns the time period label", () => {
      coreStore.filtersStore.setFilters({ timePeriod: ["3"] });
      expect(coreStore.filtersStore.timePeriodLabel).toEqual("3 months");
    });
  });

  describe("monthRange", () => {
    it("returns the month range", () => {
      coreStore.filtersStore.setFilters({ timePeriod: ["60"] });
      expect(coreStore.filtersStore.monthRange).toEqual(60);
    });
  });

  describe("filtersDescription", () => {
    it("returns the correct description when admissionReason is enabled", () => {
      coreStore.metricsStore.current.filters.enabledFilters = [
        "timePeriod",
        "sex",
        "admissionReason",
      ];
      coreStore.filtersStore.setFilters({
        timePeriod: ["6"],
        admissionReason: ["NEW_ADMISSION"],
      });
      expect(coreStore.filtersStore.filtersDescription).toEqual(
        "Time Period: 6 months;\nSex: All;\nAdmission Reason: New court commitment\n",
      );
    });

    it("returns the correct description when supervisionType is enabled", () => {
      coreStore.metricsStore.current.filters.enabledFilters = [
        "timePeriod",
        "sex",
        "supervisionType",
      ];
      coreStore.filtersStore.setFilters({
        timePeriod: ["12"],
        supervisionType: ["PAROLE"],
      });
      expect(coreStore.filtersStore.filtersDescription).toEqual(
        "Time Period: 1 year;\nSex: All;\nSupervision Type: Parole/Dual\n",
      );
    });

    it("returns the correct description when more multiple options of one filter are selected", () => {
      coreStore.metricsStore.current.filters.enabledFilters = [
        "timePeriod",
        "sex",
        "facility",
      ];
      coreStore.filtersStore.setFilters({
        timePeriod: ["12"],
        facility: ["CAPP", "ISCC"],
      });

      expect(coreStore.filtersStore.filtersDescription).toEqual(
        "Time Period: 1 year;\nSex: All;\nFacility: CAPP, ISCC\n",
      );
    });
  });

  describe("dynamicFilterOptions with useDynamicOptions config set to true", () => {
    it("sets filterOptions with the dynamicFilterOptions from the current metric", () => {
      vi.mocked(TenantStore).mockImplementation(function () {
        return {
          currentTenantId: "US_NY",
        };
      });
      coreStore = new CoreStore(new RootStore());
      coreStore.metricsStore.current.dynamicFilterOptions["facility"] = [
        { label: "Option 1", value: "OPTION_1" },
        { label: "Option 2", value: "OPTION_2" },
      ];
      const expected = NyPopulationFilterOptions;
      expected.facility.options = [
        { label: "All", value: "ALL" },
        ...coreStore.metricsStore.current.dynamicFilterOptions["facility"],
      ];
      expect(coreStore.filtersStore.filterOptions).toEqual(expected);
    });
  });

  describe("enabledFilters", () => {
    it("does not include dateInPopulation for US_NY prison metrics in the staff app", () => {
      vi.mocked(TenantStore).mockImplementation(function () {
        return {
          currentTenantId: "US_NY",
        };
      });
      coreStore = new CoreStore(new RootStore());

      const nyEnabledFilters = coreStore.filtersStore.enabledFilters;
      const prisonMetricKeys = [
        "prisonFacilityPopulation",
        "prisonPopulationByAgeGroup",
        "prisonPopulationByGender",
        "prisonPopulationBySex",
        "prisonPopulationByRace",
        "prisonPopulationByEthnicity",
        "prisonPopulationBySentenceLengthMin",
        "prisonPopulationBySentenceLengthMax",
        "prisonPopulationByChargeCountyCode",
        "prisonPopulationByOffenseType",
        "prisonPopulationByChargeDescription",
        "prisonPopulationByAdmissionReason",
        "prisonPopulationByReligion",
        "prisonPopulationByMaritalStatus",
        "prisonPopulationByTimeAtFacility",
      ] as const;

      prisonMetricKeys.forEach((metricKey) => {
        expect(nyEnabledFilters[metricKey].enabledFilters).not.toContain(
          "dateInPopulation",
        );
      });
    });
  });

  describe("dynamicFilterOptions with useDynamicOptions config set to false", () => {
    it("uses the default filterOptions from the current metric", () => {
      // ID does not have any dynamic filter options enabled
      vi.mocked(TenantStore).mockImplementation(function () {
        return {
          currentTenantId: "US_ID",
        };
      });
      coreStore = new CoreStore(new RootStore());
      coreStore.metricsStore.current.dynamicFilterOptions["facility"] = [
        { label: "Option 1", value: "OPTION_1" },
        { label: "Option 2", value: "OPTION_2" },
      ];
      expect(coreStore.filtersStore.filterOptions).toEqual(
        IdPopulationFilterOptions,
      );
    });
  });
});
