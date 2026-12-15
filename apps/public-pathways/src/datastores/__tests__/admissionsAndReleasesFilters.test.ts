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

import { when } from "mobx";

import { isHydrated } from "~hydration-utils";
import {
  FILTER_TYPES,
  PATHWAYS_PAGES,
  PATHWAYS_SECTIONS,
} from "~shared-pathways";

import { callPublicPathwaysApi } from "../../api/metricsClient";
import { disabledFiltersForEventType, EVENT_TYPES } from "../eventTypes";
import FiltersStore from "../FiltersStore";
import MetricsStore from "../MetricsStore";
import type { RootStore } from "../RootStore";

vi.mock("../../api/metricsClient", () => ({
  callPublicPathwaysApi: vi.fn(),
  fetchPublicPathwaysFile: vi.fn(),
}));

/**
 * The metadata as the export writes it: keyed by the export's own column
 * names, with each value a JSON string inside a JSON string.
 */
const API_METADATA = {
  lastUpdated: "2026-09-30",
  dynamicFilterOptions: JSON.stringify({
    custody_type_id_name_map: JSON.stringify([
      { value: "incarcerated_individual", label: "Incarcerated Individual" },
      { value: "incarcerated_parolee", label: "Incarcerated Parolee" },
    ]),
    calendar_year_id_name_map: JSON.stringify([
      { value: "2024", label: "2024" },
      { value: "2025", label: "2025" },
    ]),
    calendar_month_id_name_map: JSON.stringify([
      { value: "1", label: "January" },
      { value: "2", label: "February" },
      { value: "10", label: "October" },
    ]),
    movement_date_id_name_map: JSON.stringify([
      { value: "2024-02-17", label: "February 17, 2024" },
      { value: "2024-11-03", label: "November 3, 2024" },
      { value: "2025-04-09", label: "April 9, 2025" },
      { value: "2025-08-21", label: "August 21, 2025" },
    ]),
    release_to_community_supervision_indicator_id_name_map: JSON.stringify([
      {
        value: "released_to_community_supervision",
        label: "Released to Community Supervision",
      },
    ]),
    movement_type_id_name_map: JSON.stringify([
      { value: "court_commitment", label: "Court Commitment" },
      { value: "conditional_release", label: "Conditional Release" },
    ]),
  }),
};

const BY_DIMENSION_ROWS = [
  {
    eventType: "admission",
    custodyStatus: "incarcerated_individual",
    count: 3,
  },
  { eventType: "release", custodyStatus: "incarcerated_parolee", count: 1 },
];

const MONTHLY_ROWS = [
  { movementDate: "2024-01-01", eventType: "admission", count: 5 },
  { movementDate: "2024-01-01", eventType: "release", count: 7 },
  { movementDate: "2024-03-01", eventType: "release", count: 2 },
];

const requestedParams = () =>
  vi
    .mocked(callPublicPathwaysApi)
    .mock.calls.map(
      ([endpoint]) => new URLSearchParams(endpoint.split("?")[1]),
    );

const mockRootStore = {
  currentTenantId: "US_NY",
  page: PATHWAYS_PAGES.admissionsAndReleases,
  section: PATHWAYS_SECTIONS["countByCustodyStatus"],
  userStore: { getTokenSilently: vi.fn().mockResolvedValue("test-token") },
} as unknown as RootStore;
mockRootStore.filtersStore = new FiltersStore({ rootStore: mockRootStore });

/**
 * These cover the whole path from the API's metadata to the options a reader
 * sees. A metadata key the metric cannot map is skipped in silence, so a key
 * name that drifts yields an empty filter panel with no error anywhere.
 */
describe("Admissions & Releases filters", () => {
  let metricsStore: MetricsStore;

  beforeEach(() => {
    // restoreMocks wipes the implementation before every test, so set it here.
    vi.mocked(callPublicPathwaysApi).mockImplementation(async (endpoint) => ({
      data: endpoint.includes("/AdmissionsAndReleasesOverTime?")
        ? MONTHLY_ROWS
        : BY_DIMENSION_ROWS,
      metadata: API_METADATA,
    }));
    mockRootStore.filtersStore.resetFilters();
    metricsStore = new MetricsStore({ rootStore: mockRootStore });
    mockRootStore.metricsStore = metricsStore;
  });

  it("turns the export's metadata keys into options keyed by filter type", async () => {
    const metric = metricsStore.current;
    metric.hydrate();
    await when(() => isHydrated(metric));

    expect(Object.keys(metric.dynamicFilterOptions).sort()).toEqual(
      [
        FILTER_TYPES.CALENDAR_YEAR,
        FILTER_TYPES.CALENDAR_MONTH,
        FILTER_TYPES.COMMUNITY_SUPERVISION,
        FILTER_TYPES.CUSTODY_STATUS,
      ].sort(),
    );
  });

  it("labels admission and release types from the export's movement type map", async () => {
    const metric = metricsStore.admissionsByType;
    metric.hydrate();
    await when(() => isHydrated(metric));

    const labels = {
      court_commitment: "Court Commitment",
      conditional_release: "Conditional Release",
    };
    expect(metric.dimensionValueLabels).toEqual({
      admissionType: labels,
      releaseType: labels,
    });
  });

  describe("the as-of label on the snapshot charts", () => {
    it("shows the months the data covers when every year is selected", async () => {
      const metric = metricsStore.admissionsByType;
      metric.hydrate();
      await when(() => isHydrated(metric));

      expect(metric.latestUpdateLabel).toBe("Feb 2024 - Aug 2025");
    });

    it("narrows to the months inside the selected years", async () => {
      mockRootStore.filtersStore.setFilters({
        [FILTER_TYPES.CALENDAR_YEAR]: ["2025"],
      });
      const metric = metricsStore.admissionsByType;
      metric.hydrate();
      await when(() => isHydrated(metric));

      expect(metric.latestUpdateLabel).toBe("Apr 2025 - Aug 2025");
    });

    it("narrows to the selected months", async () => {
      mockRootStore.filtersStore.setFilters({
        [FILTER_TYPES.CALENDAR_MONTH]: ["2", "11"],
      });
      const metric = metricsStore.admissionsByType;
      metric.hydrate();
      await when(() => isHydrated(metric));

      expect(metric.latestUpdateLabel).toBe("Feb 2024 - Nov 2024");
    });

    it("shows nothing before the metadata arrives", () => {
      expect(metricsStore.admissionsByType.latestUpdateLabel).toBe("");
    });

    it("joins the title to the months with 'for', not 'as of'", () => {
      expect(metricsStore.admissionsByType.latestUpdatePreposition).toBe("for");
    });
  });

  it("offers the reader every custody status the charts draw, plus All", async () => {
    // filtersStore reads metricsStore.current, and each named getter mints a
    // fresh metric, so hydrate the instance the store itself exposes.
    const metric = metricsStore.current;
    metric.hydrate();
    await when(() => isHydrated(metric));

    const options =
      mockRootStore.filtersStore.filterOptions[FILTER_TYPES.CUSTODY_STATUS]
        .options;

    expect(options.map((o) => o.value)).toEqual([
      "ALL",
      "incarcerated_individual",
      "incarcerated_parolee",
    ]);
    expect(options.map((o) => o.label)).toEqual([
      "All",
      "Incarcerated Individual",
      "Incarcerated Parolee",
    ]);
  });

  it("offers the same filters on every chart, as the design lays out", () => {
    Object.values(metricsStore.map).forEach((metric) => {
      expect([...metric.filters.enabledFilters].sort()).toEqual(
        [
          FILTER_TYPES.CUSTODY_STATUS,
          FILTER_TYPES.CALENDAR_YEAR,
          FILTER_TYPES.CALENDAR_MONTH,
          FILTER_TYPES.ADMISSION_TYPE,
          FILTER_TYPES.RELEASE_TYPE,
          FILTER_TYPES.COMMUNITY_SUPERVISION,
        ].sort(),
      );
    });
  });

  it("puts the month filter directly after the year filter", () => {
    Object.values(metricsStore.map).forEach(({ filters }) => {
      const yearIndex = filters.enabledFilters.indexOf(
        FILTER_TYPES.CALENDAR_YEAR,
      );
      expect(filters.enabledFilters[yearIndex + 1]).toBe(
        FILTER_TYPES.CALENDAR_MONTH,
      );
    });
  });

  it("lets the reader check several months, labeled by name", async () => {
    const metric = metricsStore.current;
    metric.hydrate();
    await when(() => isHydrated(metric));

    const monthFilter =
      mockRootStore.filtersStore.filterOptions[FILTER_TYPES.CALENDAR_MONTH];

    expect(monthFilter.isSingleSelect).toBeFalsy();
    expect(monthFilter.options).toEqual([
      { value: "ALL", label: "All" },
      { value: "1", label: "January" },
      { value: "2", label: "February" },
      { value: "10", label: "October" },
    ]);
  });

  it("lets the reader check several years at once", async () => {
    const metric = metricsStore.current;
    metric.hydrate();
    await when(() => isHydrated(metric));

    const yearFilter =
      mockRootStore.filtersStore.filterOptions[FILTER_TYPES.CALENDAR_YEAR];

    expect(yearFilter.isSingleSelect).toBeFalsy();
    expect(yearFilter.options.map((o) => o.value)).toEqual([
      "ALL",
      "2024",
      "2025",
    ]);
  });

  it.each([
    "admissionsAndReleasesOverTime",
    "admissionsAndReleasesByCustodyStatus",
    "admissionsByType",
    "releasesByType",
    "releasesByCommunitySupervision",
  ] as const)("sends every checked year on the %s chart", (metricId) => {
    mockRootStore.filtersStore.setFilters({
      [FILTER_TYPES.CALENDAR_YEAR]: ["2024", "2025"],
    });

    const params = metricsStore[metricId].getQueryParams();

    expect(params.getAll("filters[calendar_year]")).toEqual(["2024", "2025"]);
  });

  it.each([
    "admissionsAndReleasesOverTime",
    "admissionsAndReleasesByCustodyStatus",
    "admissionsByType",
    "releasesByType",
    "releasesByCommunitySupervision",
  ] as const)("sends every checked month on the %s chart", (metricId) => {
    mockRootStore.filtersStore.setFilters({
      [FILTER_TYPES.CALENDAR_MONTH]: ["1", "10"],
    });

    const params = metricsStore[metricId].getQueryParams();

    expect(params.getAll("filters[calendar_month]")).toEqual(["1", "10"]);
  });

  it("sends no month filter while All months are checked", () => {
    const params = metricsStore.admissionsByType.getQueryParams();

    expect(params.has("filters[calendar_month]")).toBe(false);
  });

  it("disables the breakdowns the event type leaves nothing to filter", () => {
    expect(disabledFiltersForEventType(EVENT_TYPES.ALL)).toEqual({});

    expect(disabledFiltersForEventType(EVENT_TYPES.ADMISSIONS)).toEqual({
      [FILTER_TYPES.RELEASE_TYPE]: "Releases only",
      [FILTER_TYPES.COMMUNITY_SUPERVISION]: "Releases only",
    });

    expect(disabledFiltersForEventType(EVENT_TYPES.RELEASES)).toEqual({
      [FILTER_TYPES.ADMISSION_TYPE]: "Admissions only",
    });
  });

  it("asks for monthly rows and draws both event counts on each month", async () => {
    const metric = metricsStore.admissionsAndReleasesOverTime;
    metric.hydrate();
    await when(() => isHydrated(metric));

    expect(requestedParams()[0].get("group")).toBe("movement_date_event_type");
    expect(metric.dataSeries).toEqual([
      { year: 2024, month: 1, admissionsCount: 5, releasesCount: 7 },
      { year: 2024, month: 2, admissionsCount: 0, releasesCount: 0 },
      { year: 2024, month: 3, admissionsCount: 0, releasesCount: 2 },
    ]);
  });

  it("draws no zero for a month the reader left unchecked", async () => {
    mockRootStore.filtersStore.setFilters({
      [FILTER_TYPES.CALENDAR_MONTH]: ["1", "3"],
    });
    const metric = metricsStore.admissionsAndReleasesOverTime;
    metric.hydrate();
    await when(() => isHydrated(metric));

    expect(metric.dataSeries).toEqual([
      { year: 2024, month: 1, admissionsCount: 5, releasesCount: 7 },
      { year: 2024, month: 3, admissionsCount: 0, releasesCount: 2 },
    ]);
  });

  describe("clearing every option of a filter", () => {
    it("returns no records rather than every record", async () => {
      const metric = metricsStore.current;
      metric.hydrate();
      await when(() => isHydrated(metric));
      expect(metric.records?.length).toBeGreaterThan(0);

      mockRootStore.filtersStore.setFilters({
        [FILTER_TYPES.CUSTODY_STATUS]: [],
      });
      await when(() => isHydrated(metric));

      expect(metric.records).toEqual([]);
    });

    it("does not ask the backend for data that cannot match", () => {
      const metric = metricsStore.current;

      expect(metric.hasEmptyFilterSelection).toBe(false);

      mockRootStore.filtersStore.setFilters({
        [FILTER_TYPES.CUSTODY_STATUS]: [],
      });

      expect(metric.hasEmptyFilterSelection).toBe(true);
    });

    it("does not ask the backend when every year is cleared", () => {
      // A year narrows admissions and releases alike, so nothing can match.
      mockRootStore.filtersStore.setFilters({
        [FILTER_TYPES.CALENDAR_YEAR]: [],
      });

      expect(metricsStore.current.hasEmptyFilterSelection).toBe(true);
    });

    it("does not ask the backend when every month is cleared", () => {
      mockRootStore.filtersStore.setFilters({
        [FILTER_TYPES.CALENDAR_MONTH]: [],
      });

      expect(metricsStore.current.hasEmptyFilterSelection).toBe(true);
    });

    it("still asks the backend when every admission type is cleared", async () => {
      // Admission type narrows admissions only, so the releases still match.
      const metric = metricsStore.current;

      mockRootStore.filtersStore.setFilters({
        [FILTER_TYPES.ADMISSION_TYPE]: [],
      });
      metric.hydrate();
      await when(() => isHydrated(metric));

      expect(metric.hasEmptyFilterSelection).toBe(false);
      expect(metric.records?.length).toBeGreaterThan(0);
      // A query string cannot carry an empty list, so it sends one empty value.
      expect(
        requestedParams().at(-1)?.getAll("filters[admission_type]"),
      ).toEqual([""]);
    });

    it("sends no value for an event-specific filter that still has options picked", () => {
      const params = metricsStore.current.getQueryParams();

      expect(params.has("filters[admission_type]")).toBe(false);
    });
  });

  describe("a chart's filter on its own dimension", () => {
    it.each([
      [
        "releasesByType",
        FILTER_TYPES.RELEASE_TYPE,
        "release_type",
        "incarcerated_individual|parole",
      ],
      [
        "admissionsByType",
        FILTER_TYPES.ADMISSION_TYPE,
        "admission_type",
        "incarcerated_parolee|other",
      ],
      [
        "admissionsAndReleasesByCustodyStatus",
        FILTER_TYPES.CUSTODY_STATUS,
        "custody_status",
        "incarcerated_parolee",
      ],
      [
        "releasesByCommunitySupervision",
        FILTER_TYPES.COMMUNITY_SUPERVISION,
        "community_supervision",
        "released_to_community_supervision",
      ],
    ] as const)(
      "is left to the backend on the %s chart",
      (metricId, filterType, queryKey, value) => {
        mockRootStore.filtersStore.setFilters({ [filterType]: [value] });

        const params = metricsStore[metricId].getQueryParams();

        expect(params.getAll(`filters[${queryKey}]`)).toEqual([value]);
      },
    );

    it("is still dropped on a Population Under Custody chart", () => {
      // The shared SnapshotMetric is unchanged: a PUC chart filters its own
      // bars, so its request leaves that filter out.
      mockRootStore.filtersStore.setFilters({ [FILTER_TYPES.RACE]: ["WHITE"] });

      const params = metricsStore.prisonPopulationByRace.getQueryParams();

      expect(params.has("filters[race]")).toBe(false);
    });
  });

  describe("zero-fill and compound filter values", () => {
    // Zero-fill matches a filter's option values against the plain value on a
    // record. A compound value names a custody status too, so it can never
    // match — the chart would fill with zeroes and render as "no data".
    it("turns zero-fill off exactly where the filter values are compound", () => {
      expect(metricsStore.admissionsByType.accessorIsNotFilterType).toBe(true);
      expect(metricsStore.releasesByType.accessorIsNotFilterType).toBe(true);
    });

    it("keeps zero-fill on where a filter's values match the records", () => {
      expect(
        metricsStore.admissionsAndReleasesByCustodyStatus
          .accessorIsNotFilterType,
      ).toBe(false);
      expect(
        metricsStore.releasesByCommunitySupervision.accessorIsNotFilterType,
      ).toBe(false);
    });
  });
});
