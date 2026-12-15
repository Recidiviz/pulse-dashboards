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

import { runInAction, when } from "mobx";

import { isHydrated } from "~hydration-utils";
import { FILTER_TYPES } from "~shared-pathways";

import { callMetricsApi } from "../../../api/metrics/metricsClient";
import RootStore from "../../../RootStore";
import TenantStore from "../../../RootStore/TenantStore";
import UserStore from "../../../RootStore/UserStore";
import CoreStore from "../../CoreStore";
import SupervisionPopulationSnapshotMetric from "../SupervisionPopulationSnapshotMetric";
import { formatDateString } from "../utils";
import { createSupervisionPopulationSnapshot } from "../utils";

vi.mock("../../../RootStore");
vi.mock("../../../api/metrics/metricsClient");

const mockTenantId = "US_TN";
const mockRootStore = {
  userStore: {} as UserStore,
  tenantStore: { currentTenantId: mockTenantId } as TenantStore,
};
const mockCoreStore: CoreStore = new CoreStore(mockRootStore);

describe("SupervisionPopulationSnapshotMetric", () => {
  let metric: SupervisionPopulationSnapshotMetric;

  beforeEach(async () => {
    // The automocked RootStore leaves its getTokenSilently getter returning undefined
    Object.defineProperty(RootStore, "getTokenSilently", {
      configurable: true,
      value: vi.fn().mockResolvedValue("auth token"),
    });
    vi.mocked(callMetricsApi).mockResolvedValue({
      supervision_to_prison_population_snapshot_by_dimension: [
        // ALL row 6 months
        {
          sex: "ALL",
          age_group: "ALL",
          district: "ALL",
          event_count: "45",
          last_updated: "2021-10-27",
          most_severe_violation: "ALL",
          number_of_violations: "ALL",
          supervision_type: "ALL",
          length_of_stay: "ALL",
          time_period: "months_0_6",
        },
        // ALL row 12 months
        {
          sex: "ALL",
          age_group: "ALL",
          district: "ALL",
          event_count: "20",
          last_updated: "2021-10-27",
          most_severe_violation: "ALL",
          number_of_violations: "ALL",
          supervision_type: "ALL",
          length_of_stay: "ALL",
          time_period: "months_7_12",
        },
        // Row with missing dimension value which will default to Unknown
        {
          sex: undefined,
          district: "ALL",
          event_count: "1",
          last_updated: "2021-10-27",
          time_period: "months_0_6",
        },
        {
          sex: "ALL",
          district: "DISTRICT 10",
          event_count: "15",
          last_updated: "2021-10-27",
          time_period: "months_0_6",
        },
        {
          sex: "ALL",
          district: "DISTRICT 81",
          person_count: "10",
          last_updated: "2021-10-27",
          time_period: "months_0_6",
        },
        {
          sex: "FEMALE",
          district: "DISTRICT 10",
          person_count: "5",
          last_updated: "2021-10-27",
          time_period: "months_0_6",
        },
      ],
    });

    metric = new SupervisionPopulationSnapshotMetric({
      id: "supervisionToPrisonPopulationByDistrict",
      tenantId: mockTenantId,
      sourceFilename: "supervision_to_prison_population_snapshot_by_dimension",
      rootStore: mockCoreStore,
      accessor: "district",
      dataTransformer: createSupervisionPopulationSnapshot,
      filters: {
        enabledFilters: [
          FILTER_TYPES.TIME_PERIOD,
          FILTER_TYPES.SEX,
          FILTER_TYPES.DISTRICT,
        ],
      },
      hasTimePeriodDimension: true,
    });

    metric.hydrate();

    await when(() => isHydrated(metric));
  });

  it("fetches metrics when initialized", () => {
    expect(callMetricsApi).toHaveBeenCalledWith(
      `${mockTenantId.toLowerCase()}/pathways/supervision_to_prison_population_snapshot_by_dimension`,
      RootStore.getTokenSilently,
    );
  });

  it("sets hydration state", () => {
    expect(metric.hydrationState.status).toBe("hydrated");
  });

  it("has a transformed records property", () => {
    expect(metric.records).toEqual([
      {
        sex: "ALL",
        ageGroup: "ALL",
        district: "ALL",
        count: 45,
        lastUpdated: formatDateString("2021-10-27"),
        mostSevereViolation: "ALL",
        numberOfViolations: "ALL",
        supervisionType: "ALL",
        lengthOfStay: "ALL",
        officerName: "ALL",
        race: "ALL",
        supervisionLevel: "ALL",
        timePeriod: "6",
      },
      {
        sex: "ALL",
        ageGroup: "ALL",
        district: "ALL",
        count: 20,
        lastUpdated: formatDateString("2021-10-27"),
        mostSevereViolation: "ALL",
        numberOfViolations: "ALL",
        supervisionType: "ALL",
        lengthOfStay: "ALL",
        officerName: "ALL",
        race: "ALL",
        supervisionLevel: "ALL",
        timePeriod: "12",
      },
      {
        sex: "Unknown",
        ageGroup: "ALL",
        district: "ALL",
        count: 1,
        lastUpdated: formatDateString("2021-10-27"),
        mostSevereViolation: "ALL",
        numberOfViolations: "ALL",
        supervisionType: "ALL",
        lengthOfStay: "ALL",
        officerName: "ALL",
        race: "ALL",
        supervisionLevel: "ALL",
        timePeriod: "6",
      },
      {
        sex: "ALL",
        ageGroup: "ALL",
        district: "DISTRICT 10",
        count: 15,
        lastUpdated: formatDateString("2021-10-27"),
        mostSevereViolation: "ALL",
        numberOfViolations: "ALL",
        supervisionType: "ALL",
        lengthOfStay: "ALL",
        officerName: "ALL",
        race: "ALL",
        supervisionLevel: "ALL",
        timePeriod: "6",
      },
      {
        sex: "ALL",
        ageGroup: "ALL",
        district: "DISTRICT 81",
        count: 10,
        lastUpdated: formatDateString("2021-10-27"),
        mostSevereViolation: "ALL",
        numberOfViolations: "ALL",
        supervisionType: "ALL",
        lengthOfStay: "ALL",
        officerName: "ALL",
        race: "ALL",
        supervisionLevel: "ALL",
        timePeriod: "6",
      },
      {
        sex: "FEMALE",
        ageGroup: "ALL",
        district: "DISTRICT 10",
        count: 5,
        lastUpdated: formatDateString("2021-10-27"),
        mostSevereViolation: "ALL",
        numberOfViolations: "ALL",
        supervisionType: "ALL",
        lengthOfStay: "ALL",
        officerName: "ALL",
        race: "ALL",
        supervisionLevel: "ALL",
        timePeriod: "6",
      },
    ]);
  });

  describe("totalCount", () => {
    beforeEach(async () => {
      metric = new SupervisionPopulationSnapshotMetric({
        id: "supervisionToPrisonPopulationByDistrict",
        tenantId: mockTenantId,
        sourceFilename:
          "supervision_to_prison_population_snapshot_by_dimension",
        rootStore: mockCoreStore,
        accessor: "district",
        dataTransformer: createSupervisionPopulationSnapshot,
        filters: {
          enabledFilters: [
            FILTER_TYPES.TIME_PERIOD,
            FILTER_TYPES.SEX,
            FILTER_TYPES.DISTRICT,
          ],
        },
        hasTimePeriodDimension: true,
      });
      metric.hydrate();

      await when(() => isHydrated(metric));
    });

    it("returns the count from the ALL row", () => {
      expect(metric.totalCount).toBe(45);
    });

    it("returns the sum from both ALL rows when time period is 12", () => {
      runInAction(() => {
        if (metric.rootStore) {
          metric.rootStore.filtersStore.setFilters({
            timePeriod: ["12"],
          });
        }
      });

      expect(metric.totalCount).toBe(65);
    });
  });

  describe("dataSeries", () => {
    beforeEach(async () => {
      mockCoreStore.filtersStore.setFilters({
        timePeriod: ["6"],
      });
      metric = new SupervisionPopulationSnapshotMetric({
        id: "supervisionToPrisonPopulationByDistrict",
        tenantId: mockTenantId,
        sourceFilename:
          "supervision_to_prison_population_snapshot_by_dimension",
        rootStore: mockCoreStore,
        accessor: "district",
        dataTransformer: createSupervisionPopulationSnapshot,
        filters: {
          enabledFilters: [
            FILTER_TYPES.TIME_PERIOD,
            FILTER_TYPES.SEX,
            FILTER_TYPES.DISTRICT,
          ],
        },
        hasTimePeriodDimension: true,
      });
      metric.hydrate();

      await when(() => isHydrated(metric));
    });

    it("filters by default values", () => {
      // totalCount (denominator of populationProportion) is 45
      expect(metric.dataSeries).toEqual([
        {
          sex: "ALL",
          ageGroup: "ALL",
          district: "DISTRICT 10",
          count: 15,
          lastUpdated: formatDateString("2021-10-27"),
          mostSevereViolation: "ALL",
          numberOfViolations: "ALL",
          supervisionType: "ALL",
          lengthOfStay: "ALL",
          officerName: "ALL",
          populationProportion: "33",
          race: "ALL",
          supervisionLevel: "ALL",
          timePeriod: "6",
        },
        {
          sex: "ALL",
          ageGroup: "ALL",
          district: "DISTRICT 81",
          count: 10,
          lastUpdated: formatDateString("2021-10-27"),
          mostSevereViolation: "ALL",
          numberOfViolations: "ALL",
          supervisionType: "ALL",
          lengthOfStay: "ALL",
          officerName: "ALL",
          populationProportion: "22",
          race: "ALL",
          supervisionLevel: "ALL",
          timePeriod: "6",
        },
      ]);
    });

    it("does not filter by timePeriod if hasTimePeriodDimension is false", () => {
      metric.hasTimePeriodDimension = false;

      // totalCount (denominator of populationProportion) is 90
      expect(metric.dataSeries).toEqual([
        {
          sex: "ALL",
          ageGroup: "ALL",
          district: "DISTRICT 10",
          count: 15,
          lastUpdated: formatDateString("2021-10-27"),
          mostSevereViolation: "ALL",
          numberOfViolations: "ALL",
          supervisionType: "ALL",
          lengthOfStay: "ALL",
          officerName: "ALL",
          populationProportion: "23",
          race: "ALL",
          supervisionLevel: "ALL",
          timePeriod: "6",
        },
        {
          sex: "ALL",
          ageGroup: "ALL",
          district: "DISTRICT 81",
          count: 10,
          lastUpdated: formatDateString("2021-10-27"),
          mostSevereViolation: "ALL",
          numberOfViolations: "ALL",
          supervisionType: "ALL",
          lengthOfStay: "ALL",
          officerName: "ALL",
          populationProportion: "15",
          race: "ALL",
          supervisionLevel: "ALL",
          timePeriod: "6",
        },
      ]);
    });

    it("has the correct downloadableData", () => {
      const expected = {
        chartDatasets: [
          {
            data: [
              {
                Count: 15,
              },
              {
                Count: 10,
              },
            ],
            label: "",
          },
        ],
        chartId: "Admissions from supervision by district",
        chartLabels: ["District 10", "District 81"],
        dataExportLabel: "District",
      };
      expect(metric.downloadableData).toEqual(expected);
    });

    it("updates when the filters change", () => {
      runInAction(() => {
        if (metric.rootStore) {
          metric.rootStore.filtersStore.setFilters({
            sex: ["FEMALE"],
            district: ["DISTRICT 10"],
            timePeriod: ["12"],
          });
        }

        // totalCount (denominator of populationProportion) is 65
        expect(metric.dataSeries).toEqual([
          {
            ageGroup: "ALL",
            sex: "FEMALE",
            district: "DISTRICT 10",
            count: 5,
            lastUpdated: formatDateString("2021-10-27"),
            mostSevereViolation: "ALL",
            numberOfViolations: "ALL",
            supervisionType: "ALL",
            lengthOfStay: "ALL",
            officerName: "ALL",
            populationProportion: "8",
            race: "ALL",
            supervisionLevel: "ALL",
            timePeriod: "6",
          },
        ]);
      });
    });
  });
});
