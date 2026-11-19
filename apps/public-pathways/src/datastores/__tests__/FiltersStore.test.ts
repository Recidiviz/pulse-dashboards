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

import {
  defaultPopulationFilterValues,
  NyPopulationFilterOptions,
  PATHWAYS_SECTIONS,
} from "~shared-pathways";

import MetricsStore from "../MetricsStore";
import { RootStore } from "../RootStore";
import UserStore from "../UserStore";

vi.mock("../UserStore");
vi.mock("../MetricsStore");

let rootStore: RootStore;

beforeEach(() => {
  // @ts-expect-error — partial mock
  vi.mocked(UserStore).mockImplementation(() => ({
    getTokenSilently: vi.fn(),
  }));
  vi.mocked(MetricsStore).mockImplementation(() => ({
    // @ts-expect-error — partial mock of current metric
    current: {
      filters: {
        enabledFilters: [],
      },
      hydrationState: {
        status: "hydrated",
      },
      dynamicFilterOptions: {},
    } as Record<string, unknown>,
  }));

  rootStore = new RootStore();
});

describe("FiltersStore", () => {
  describe("default filter values", () => {
    it("are set correctly by default", () => {
      expect(rootStore.filtersStore.filters).toEqual(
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
      rootStore.filtersStore.setFilters({ sex: ["FEMALE"] });
      expect(rootStore.filtersStore.filters).toEqual(expected);
    });

    it("defaults to ALL if the filter value is not loaded yet", () => {
      const expected = {
        ...defaultPopulationFilterValues,
        facility: ["ALL"],
      };
      rootStore.filtersStore.setFilters({ facility: undefined });
      expect(rootStore.filtersStore.filters).toEqual(expected);
    });

    it("keeps an empty selection, which is not the same as no value yet", () => {
      const expected = {
        ...defaultPopulationFilterValues,
        facility: [],
      };
      // The reader cleared every option. That matches nothing, so it must not
      // be turned back into ALL, which would show everything instead.
      rootStore.filtersStore.setFilters({ facility: [] });
      expect(rootStore.filtersStore.filters).toEqual(expected);
    });
  });

  describe("timePeriodLabel", () => {
    it("returns the time period label", () => {
      rootStore.filtersStore.setFilters({ timePeriod: ["3"] });
      expect(rootStore.filtersStore.timePeriodLabel).toEqual("3 months");
    });
  });

  describe("monthRange", () => {
    it("returns the month range", () => {
      rootStore.filtersStore.setFilters({ timePeriod: ["60"] });
      expect(rootStore.filtersStore.monthRange).toEqual(60);
    });
  });

  describe("filtersDescription", () => {
    it("returns the correct description when admissionReason is enabled", () => {
      rootStore.metricsStore.current.filters.enabledFilters = [
        "timePeriod",
        "sex",
        "admissionReason",
      ];
      rootStore.filtersStore.setFilters({
        timePeriod: ["6"],
        admissionReason: ["NEW_ADMISSION"],
      });
      expect(rootStore.filtersStore.filtersDescription).toEqual(
        "Time Period: 6 months;\nSex: All;\nAdmission Type: New court commitment\n",
      );
    });

    it("returns the correct description when supervisionType is enabled", () => {
      rootStore.metricsStore.current.filters.enabledFilters = [
        "timePeriod",
        "sex",
        "supervisionType",
      ];
      rootStore.filtersStore.setFilters({
        timePeriod: ["12"],
        supervisionType: ["PAROLE"],
      });
      expect(rootStore.filtersStore.filtersDescription).toEqual(
        "Time Period: 1 year;\nSex: All;\nSupervision Type: Parole/Dual\n",
      );
    });

    it("returns the correct description when multiple options of one filter are selected", () => {
      rootStore.metricsStore.current.filters.enabledFilters = [
        "timePeriod",
        "sex",
        "ageGroup",
      ];
      rootStore.filtersStore.setFilters({
        timePeriod: ["12"],
        ageGroup: ["25-29", "30-34"],
      });

      expect(rootStore.filtersStore.filtersDescription).toEqual(
        "Time Period: 1 year;\nSex: All;\nAge: 25-29, 30-34\n",
      );
    });

    it("includes 'Data last updated on' for over-time metrics", () => {
      Object.assign(rootStore.metricsStore.current, {
        filters: { enabledFilters: ["timePeriod", "sex"] },
        isOverTime: true,
        lastUpdated: new Date(2026, 2, 16),
      });

      expect(rootStore.filtersStore.filtersDescription).toEqual(
        "Time Period: 6 months;\nSex: All;\nData last updated on: 03-16-2026\n",
      );
    });

    it("omits 'Data last updated on' when the chart shows an upload date label", () => {
      Object.assign(rootStore.metricsStore.current, {
        filters: { enabledFilters: ["timePeriod", "sex"] },
        isOverTime: true,
        lastUpdated: new Date(2026, 2, 16),
        uploadDateLabel: "Data last updated Mar 16, 2026",
      });

      expect(rootStore.filtersStore.filtersDescription).toEqual(
        "Time Period: 6 months;\nSex: All\n",
      );
    });

    it("does not include 'Data last updated on' for non-over-time metrics", () => {
      Object.assign(rootStore.metricsStore.current, {
        filters: { enabledFilters: ["timePeriod", "sex"] },
        lastUpdated: new Date(2026, 2, 16),
      });

      expect(rootStore.filtersStore.filtersDescription).toEqual(
        "Time Period: 6 months;\nSex: All\n",
      );
    });

    it("does not include 'Data last updated on' when lastUpdated is undefined", () => {
      Object.assign(rootStore.metricsStore.current, {
        filters: { enabledFilters: ["timePeriod", "sex"] },
        isOverTime: true,
      });

      expect(rootStore.filtersStore.filtersDescription).toEqual(
        "Time Period: 6 months;\nSex: All\n",
      );
    });

    describe("admission and release type filters", () => {
      const OTHER_OF_INDIVIDUALS = {
        label: "Other",
        value: "Incarcerated Individual|Other",
        group: "Incarcerated Individuals",
      };
      const OTHER_OF_PAROLEES = {
        label: "Other",
        value: "Incarcerated Parolee|Other",
        group: "Incarcerated Parolees",
      };
      const COURT_COMMITMENT = {
        label: "Court commitment",
        value: "Incarcerated Individual|Court commitment",
        group: "Incarcerated Individuals",
      };

      beforeEach(() => {
        Object.assign(rootStore.metricsStore.current, {
          filters: { enabledFilters: ["admissionType", "releaseType"] },
          dynamicFilterOptions: {
            admissionType: [
              COURT_COMMITMENT,
              OTHER_OF_INDIVIDUALS,
              OTHER_OF_PAROLEES,
            ],
          },
        });
      });

      it("names the group of selected options that share a label", () => {
        rootStore.filtersStore.setFilters({
          admissionType: [OTHER_OF_INDIVIDUALS.value, OTHER_OF_PAROLEES.value],
        });

        expect(rootStore.filtersStore.filtersDescription).toEqual(
          "Latest Admission Type: Other (Incarcerated Individuals), Other (Incarcerated Parolees);\nLatest Release Type: All\n",
        );
      });

      it("lists only the selected options of one custody status for that status's card", () => {
        rootStore.filtersStore.setFilters({
          admissionType: [OTHER_OF_INDIVIDUALS.value, OTHER_OF_PAROLEES.value],
        });

        expect(
          rootStore.filtersStore.getFiltersDescriptionForCompoundValuePart(
            "Incarcerated Individual",
          ),
        ).toEqual("Latest Admission Type: Other;\nLatest Release Type: All\n");
        expect(
          rootStore.filtersStore.getFiltersDescriptionForCompoundValuePart(
            "Incarcerated Parolee",
          ),
        ).toEqual("Latest Admission Type: Other;\nLatest Release Type: All\n");
      });

      it("reads None when no selected option belongs to the card's custody status", () => {
        rootStore.filtersStore.setFilters({
          admissionType: [OTHER_OF_PAROLEES.value],
        });

        expect(
          rootStore.filtersStore.getFiltersDescriptionForCompoundValuePart(
            "Incarcerated Individual",
          ),
        ).toEqual("Latest Admission Type: None;\nLatest Release Type: All\n");
      });

      it("leaves a label bare when no other selected option shares it", () => {
        rootStore.filtersStore.setFilters({
          admissionType: [COURT_COMMITMENT.value, OTHER_OF_PAROLEES.value],
        });

        expect(rootStore.filtersStore.filtersDescription).toEqual(
          "Latest Admission Type: Court commitment, Other;\nLatest Release Type: All\n",
        );
      });

      it("leaves out the admission type filter while releases are in view", () => {
        rootStore.setEventType("RELEASES");

        expect(rootStore.filtersStore.filtersDescription).toEqual(
          "Latest Release Type: All\n",
        );
      });

      it("leaves out the release type filter while admissions are in view", () => {
        rootStore.setEventType("ADMISSIONS");

        expect(rootStore.filtersStore.filtersDescription).toEqual(
          "Latest Admission Type: All\n",
        );
      });

      it("leaves out the admission type filter on a releases-only section, even in the combined view", () => {
        rootStore.setSection(PATHWAYS_SECTIONS["countByReleaseType"]);

        expect(rootStore.eventType).toEqual("ALL");
        expect(rootStore.filtersStore.filtersDescription).toEqual(
          "Latest Release Type: All\n",
        );
      });

      it("leaves out the release type filter on an admissions-only section, even in the combined view", () => {
        rootStore.setSection(PATHWAYS_SECTIONS["countByAdmissionType"]);

        expect(rootStore.eventType).toEqual("ALL");
        expect(rootStore.filtersStore.filtersDescription).toEqual(
          "Latest Admission Type: All\n",
        );
      });

      it("lists both filters on a section that counts both event types in the combined view", () => {
        rootStore.setSection(PATHWAYS_SECTIONS["countByCustodyStatus"]);

        expect(rootStore.filtersStore.filtersDescription).toEqual(
          "Latest Admission Type: All;\nLatest Release Type: All\n",
        );
      });
    });

    it("excludes dateInPopulation from the description", () => {
      rootStore.metricsStore.current.filters.enabledFilters = [
        "timePeriod",
        "sex",
        "dateInPopulation",
      ];
      rootStore.filtersStore.setFilters({
        dateInPopulation: ["2026-03-16"],
      });

      expect(rootStore.filtersStore.filtersDescription).toEqual(
        "Time Period: 6 months;\nSex: All\n",
      );
    });
  });

  describe("dynamicFilterOptions with useDynamicOptions config set to true", () => {
    it("sets filterOptions with the dynamicFilterOptions from the current metric", () => {
      rootStore.metricsStore.current.dynamicFilterOptions["facility"] = [
        { label: "Option 1", value: "OPTION_1" },
        { label: "Option 2", value: "OPTION_2" },
      ];
      const expected = { ...NyPopulationFilterOptions };
      expected.facility = {
        ...expected.facility,
        options: [
          { label: "All", value: "ALL" },
          ...rootStore.metricsStore.current.dynamicFilterOptions["facility"],
        ],
      };
      expect(rootStore.filtersStore.filterOptions).toEqual(expected);
    });
  });

  describe("pathwaysTenantId", () => {
    it("returns the tenant id from the root store", () => {
      expect(rootStore.filtersStore.pathwaysTenantId).toEqual("US_NY");
    });
  });

  describe("enabledFilters", () => {
    it("includes dateInPopulation for US_NY prison metrics in public pathways", () => {
      const nyEnabledFilters = rootStore.filtersStore.enabledFilters;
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
      ] as const;

      prisonMetricKeys.forEach((metricKey) => {
        expect(nyEnabledFilters[metricKey].enabledFilters).toContain(
          "dateInPopulation",
        );
      });
    });
  });
});
