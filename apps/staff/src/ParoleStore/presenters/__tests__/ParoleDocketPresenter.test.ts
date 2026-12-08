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

import { addDays, startOfToday } from "date-fns";

import { ParoleBoardReportsForResident, ParoleHearing } from "~datatypes";

import { RootStore } from "../../../RootStore";
import UserStore from "../../../RootStore/UserStore";
import { formatDateToISO } from "../../../utils";
import { ParoleOfflineAPIClient } from "../../api/ParoleOfflineAPIClient";
import { ParoleStore } from "../../ParoleStore";
import { ParoleDocketPresenter } from "../ParoleDocketPresenter";

// Dated relative to today so they sit inside US_CO's docket window -- these
// exercise search and filter behavior, not the window (which has its own
// tests below).
const daysOut = (days: number) =>
  formatDateToISO(addDays(startOfToday(), days));

const TEST_HEARINGS: Array<ParoleHearing> = [
  {
    pseudonymizedId: "1",
    displayId: "91",
    individualName: "Anderson, Michael",
    hearingDate: daysOut(1),
    hearingType: "Parole Grant Hearing",
    facility: "Facility A",
  },
  {
    pseudonymizedId: "2",
    displayId: "92",
    individualName: "Brooks, Sarah",
    hearingDate: daysOut(2),
    hearingType: "Revocation Hearing",
    facility: "Facility B",
  },
  {
    pseudonymizedId: "3",
    displayId: "93",
    individualName: "Chen, David",
    hearingDate: daysOut(3),
    hearingType: "Parole Grant Hearing",
    facility: "Facility B",
  },
];

beforeEach(() => {
  // This presenter is tested against ParoleOfflineAPIClient's fixture data
  // regardless of which tenants ParoleAPIClient supports for real data --
  // force offline mode directly so that holds as SUPPORTED_TENANT_IDS grows
  // (see ParoleAPIClient.ts).
  vi.stubEnv("VITE_IS_OFFLINE", "true");
});

describe("ParoleDocketPresenter", () => {
  let paroleStore: ParoleStore;
  let presenter: ParoleDocketPresenter;

  beforeEach(() => {
    const rootStore = new RootStore();
    // hearings() is mocked in every test below except "hydrate", which hits
    // the real US_CO fixture, so a real Parole-enabled tenant is required.
    rootStore.tenantStore.currentTenantId = "US_CO";
    paroleStore = new ParoleStore(rootStore);
    presenter = new ParoleDocketPresenter(paroleStore);
  });

  test("hydrate", async () => {
    expect(presenter.hydrationState).toEqual({ status: "needs hydration" });

    const hydrationPromise = presenter.hydrate();
    expect(presenter.hydrationState).toEqual({ status: "loading" });

    await hydrationPromise;

    expect(presenter.hydrationState).toEqual({ status: "hydrated" });
  });

  test("hydration error", async () => {
    const err = new Error("fake error");
    vi.spyOn(ParoleOfflineAPIClient.prototype, "hearings").mockImplementation(
      () => {
        throw err;
      },
    );

    await presenter.hydrate();

    expect(presenter.hydrationState).toEqual({ status: "failed", error: err });
  });

  describe("after hydration", () => {
    beforeEach(async () => {
      vi.spyOn(ParoleOfflineAPIClient.prototype, "hearings").mockResolvedValue(
        TEST_HEARINGS,
      );
      await presenter.hydrate();
    });

    it("exposes every hearing when no filters are selected", () => {
      expect(presenter.filteredHearings).toEqual(TEST_HEARINGS);
      expect(presenter.totalHearingsCount).toBe(3);
    });

    it("builds filter options from the unique facility/hearing type values", () => {
      expect(presenter.filterStore.filterConfig.filters).toEqual([
        {
          title: "Facility",
          type: "parole",
          field: "facility",
          options: [{ value: "Facility A" }, { value: "Facility B" }],
        },
        {
          title: "Hearing Type",
          type: "parole",
          field: "hearingType",
          options: [
            { value: "Parole Grant Hearing" },
            { value: "Revocation Hearing" },
          ],
        },
      ]);
    });

    it("filters hearings by a single selected field", () => {
      presenter.filterStore.setFilter("facility", { value: "Facility B" });

      expect(presenter.filteredHearings).toEqual([
        TEST_HEARINGS[1],
        TEST_HEARINGS[2],
      ]);
      // The total is unaffected by the active filter selection.
      expect(presenter.totalHearingsCount).toBe(3);
    });

    it("filters hearings by multiple selected fields, ANDed together", () => {
      presenter.filterStore.setFilter("facility", { value: "Facility B" });
      presenter.filterStore.setFilter("hearingType", {
        value: "Revocation Hearing",
      });

      expect(presenter.filteredHearings).toEqual([TEST_HEARINGS[1]]);
    });

    it("counts hearings matching a given option, ignoring the current filter selection", () => {
      presenter.filterStore.setFilter("facility", { value: "Facility A" });

      expect(
        presenter.numItems("parole", "facility", { value: "Facility B" }),
      ).toBe(2);
    });

    it("returns 0 from numItems for any filter type other than parole", () => {
      expect(
        presenter.numItems("person", "facility", { value: "Facility B" }),
      ).toBe(0);
    });

    it("filters hearings by search query matching name or DOC ID, case-insensitively", () => {
      presenter.setSearchQuery("brooks");
      expect(presenter.filteredHearings).toEqual([TEST_HEARINGS[1]]);

      presenter.setSearchQuery("2");
      expect(presenter.filteredHearings).toEqual([TEST_HEARINGS[1]]);
    });

    it("combines search query with selected filters, ANDed together", () => {
      presenter.setSearchQuery("chen");
      presenter.filterStore.setFilter("facility", { value: "Facility A" });

      expect(presenter.filteredHearings).toEqual([]);
    });
  });
});

describe("ParoleDocketPresenter docket display config", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exposes docketSubheading and docketSearchEnabled from the tenant's paroleConfig", () => {
    const rootStore = new RootStore();
    rootStore.tenantStore.currentTenantId = "US_CO";
    const presenter = new ParoleDocketPresenter(new ParoleStore(rootStore));

    expect(presenter.docketSubheading).toBe("Two Week Outlook");
    expect(presenter.docketSearchEnabled).toBe(true);
    expect(presenter.docketIdLabel).toBe("DOC ID");
  });

  it("hides the subheading for a tenant that doesn't configure one", () => {
    const rootStore = new RootStore();
    rootStore.tenantStore.currentTenantId = "US_ID";
    const presenter = new ParoleDocketPresenter(new ParoleStore(rootStore));

    expect(presenter.docketSubheading).toBeUndefined();
    expect(presenter.docketSearchEnabled).toBe(true);
    expect(presenter.docketIdLabel).toBe("IDOC ID");
  });

  it("labels the id 'DOC ID' when the docket has no DOC ID column", () => {
    // US_ID heads its column "IDOC ID", so "DOC ID" here can only be the
    // fallback.
    const rootStore = new RootStore();
    rootStore.tenantStore.currentTenantId = "US_ID";
    const { config } = new ParoleStore(rootStore);
    // makeAutoObservable locks the getter on each instance, so the stub goes
    // on the prototype before the store under test is built.
    vi.spyOn(ParoleStore.prototype, "config", "get").mockReturnValue({
      ...config,
      docketConfig: {
        ...config.docketConfig,
        columns: config.docketConfig.columns.filter(
          (column) => column.format !== "docId",
        ),
      },
    });
    const presenter = new ParoleDocketPresenter(new ParoleStore(rootStore));

    expect(presenter.docketIdLabel).toBe("DOC ID");
  });
});

describe("ParoleDocketPresenter docket window", () => {
  async function hydratedPresenterFor(
    tenantId: "US_CO" | "US_ID",
    hearings: Array<ParoleHearing>,
  ) {
    const rootStore = new RootStore();
    rootStore.tenantStore.currentTenantId = tenantId;
    const presenter = new ParoleDocketPresenter(new ParoleStore(rootStore));
    vi.spyOn(ParoleOfflineAPIClient.prototype, "hearings").mockResolvedValue(
      hearings,
    );
    await presenter.hydrate();
    return presenter;
  }

  function hearingOn(pseudonymizedId: string, days: number): ParoleHearing {
    return {
      pseudonymizedId,
      // These tests only exercise date-window filtering; displayId's value
      // is never asserted on, so it's a fixed placeholder rather than
      // derived from pseudonymizedId.
      displayId: "unused-display-id",
      individualName: `Resident ${pseudonymizedId}`,
      hearingDate: daysOut(days),
      hearingType: "Parole Grant Hearing",
      facility: "Facility A",
    };
  }

  // US_CO looks 14 days ahead, US_ID 120 -- see each tenant's paroleConfig.
  it.each([
    ["US_CO", 14],
    ["US_ID", 120],
  ] as const)(
    "keeps a %s hearing on the last day of the window and drops the day after",
    async (tenantId, windowDaysAfter) => {
      const presenter = await hydratedPresenterFor(tenantId, [
        hearingOn("in", windowDaysAfter),
        hearingOn("out", windowDaysAfter + 1),
      ]);

      expect(presenter.filteredHearings.map((h) => h.pseudonymizedId)).toEqual([
        "in",
      ]);
    },
  );

  // US_ID starts its window today; US_CO looks back 31 -- a full month, since its
  // scheduled hearing dates are truncated to the 1st of the month (see
  // us_co/parole_board_client_profile.py), so a hearing set for "this month"
  // must stay on the docket through the month's last day.
  it.each([
    ["US_CO", 31],
    ["US_ID", 0],
  ] as const)(
    "keeps a %s hearing on the first day of its look-back and drops the day before",
    async (tenantId, windowDaysBefore) => {
      const presenter = await hydratedPresenterFor(tenantId, [
        hearingOn("in", -windowDaysBefore),
        hearingOn("out", -(windowDaysBefore + 1)),
      ]);

      expect(presenter.filteredHearings.map((h) => h.pseudonymizedId)).toEqual([
        "in",
      ]);
    },
  );

  it("counts and filter options describe the windowed set, not the whole one", async () => {
    const presenter = await hydratedPresenterFor("US_CO", [
      hearingOn("in", 3),
      { ...hearingOn("out", 40), facility: "Facility Z" },
    ]);

    expect(presenter.totalHearingsCount).toBe(1);
    expect(
      presenter.numItems("parole", "facility", { value: "Facility Z" }),
    ).toBe(0);
    expect(presenter.filterStore.filterConfig.filters).toEqual([
      {
        title: "Facility",
        type: "parole",
        field: "facility",
        options: [{ value: "Facility A" }],
      },
      {
        title: "Hearing Type",
        type: "parole",
        field: "hearingType",
        options: [{ value: "Parole Grant Hearing" }],
      },
    ]);
  });
});

describe("ParoleDocketPresenter PHI report statuses", () => {
  const PUBLISHED_HEARING_DATE = daysOut(2);

  const ID_HEARINGS: Array<ParoleHearing> = [
    {
      pseudonymizedId: "1",
      recordId: "us_id_91",
      displayId: "91",
      individualName: "Doe, John",
      hearingDate: daysOut(1),
      hearingType: "Regular Hearing",
      facility: "Facility A",
    },
    {
      pseudonymizedId: "2",
      recordId: "us_id_92",
      displayId: "92",
      individualName: "Doe, Jane",
      hearingDate: PUBLISHED_HEARING_DATE,
      hearingType: "Regular Hearing",
      facility: "Facility A",
    },
    {
      pseudonymizedId: "3",
      recordId: "us_id_93",
      displayId: "93",
      individualName: "Roe, Richard",
      hearingDate: daysOut(3),
      hearingType: "Regular Hearing",
      facility: "Facility B",
    },
    {
      pseudonymizedId: "4",
      recordId: "us_id_94",
      displayId: "94",
      individualName: "Roe, Jane",
      hearingDate: daysOut(4),
      hearingType: "Regular Hearing",
      facility: "Facility B",
    },
  ];

  // us_id_91 has a report in progress, us_id_92 one published for the docket
  // hearing, us_id_93 one published for an earlier hearing, and us_id_94 no
  // parent document.
  const REPORTS = new Map<string, ParoleBoardReportsForResident>([
    [
      "us_id_91",
      {
        stateCode: "US_ID",
        activeReportId: "report91",
        latestReport: {
          reportId: "report91",
          status: "IN_PROGRESS",
          hearingDate: daysOut(1),
        },
      },
    ],
    [
      "us_id_92",
      {
        stateCode: "US_ID",
        activeReportId: null,
        latestReport: {
          reportId: "report92",
          status: "SUBMITTED",
          hearingDate: PUBLISHED_HEARING_DATE,
        },
      },
    ],
    [
      "us_id_93",
      {
        stateCode: "US_ID",
        activeReportId: null,
        latestReport: {
          reportId: "report93",
          status: "SUBMITTED",
          hearingDate: "2026-01-05",
        },
      },
    ],
  ]);

  /**
   * Builds a US_ID docket presenter over ID_HEARINGS and REPORTS, for a user
   * who is a PHI with usIdParoleBoardReports on unless told otherwise.
   */
  function buildPresenter({ variantOn = true, isPhi = true } = {}) {
    // MobX makes a UserStore's getters non-configurable, so these stub the
    // prototype before the store is built.
    vi.spyOn(
      UserStore.prototype,
      "activeFeatureVariants",
      "get",
    ).mockReturnValue(variantOn ? { usIdParoleBoardReports: {} } : {});
    vi.spyOn(
      UserStore.prototype,
      "canEditParoleBoardReports",
      "get",
    ).mockReturnValue(isPhi);
    const rootStore = new RootStore();
    rootStore.tenantStore.currentTenantId = "US_ID";
    const reportsSpy = vi
      .spyOn(rootStore.firestoreStore, "getParoleBoardReportsForResidents")
      .mockResolvedValue(REPORTS);
    vi.spyOn(ParoleOfflineAPIClient.prototype, "hearings").mockResolvedValue(
      ID_HEARINGS,
    );
    const presenter = new ParoleDocketPresenter(new ParoleStore(rootStore));
    return { presenter, reportsSpy };
  }

  const statusesByName = (presenter: ParoleDocketPresenter) =>
    Object.fromEntries(
      presenter.filteredHearings.map((row) => [
        row.individualName,
        row.reportStatus,
      ]),
    );

  test("reads the docket residents' parent documents and gives each row its status", async () => {
    const { presenter, reportsSpy } = buildPresenter();

    await presenter.hydrate();

    expect(reportsSpy).toHaveBeenCalledWith([
      "us_id_91",
      "us_id_92",
      "us_id_93",
      "us_id_94",
    ]);
    expect(statusesByName(presenter)).toEqual({
      "Doe, John": "IN_PROGRESS",
      "Doe, Jane": "PUBLISHED",
      "Roe, Richard": "NOT_STARTED",
      "Roe, Jane": "NOT_STARTED",
    });
    expect(presenter.docketColumns.map((column) => column.header)).toContain(
      "Status",
    );
  });

  test("offers a Status filter listing every status, and filters rows by it", async () => {
    const { presenter } = buildPresenter();
    await presenter.hydrate();

    expect(presenter.filterStore.filterConfig.filters?.at(-1)).toEqual({
      title: "Status",
      type: "parole",
      field: "reportStatus",
      options: [
        { value: "NOT_STARTED", label: "Not Yet Started" },
        { value: "IN_PROGRESS", label: "In Progress" },
        { value: "PUBLISHED", label: "Published" },
      ],
    });
    expect(
      presenter.numItems("parole", "reportStatus", { value: "NOT_STARTED" }),
    ).toBe(2);

    presenter.filterStore.setFilter("reportStatus", { value: "NOT_STARTED" });

    expect(presenter.filteredHearings.map((row) => row.individualName)).toEqual(
      ["Roe, Richard", "Roe, Jane"],
    );
  });

  test("reads statuses again on each visit, so a report published since shows as Published", async () => {
    const { presenter, reportsSpy } = buildPresenter();
    await presenter.hydrate();
    const paroleStore = (presenter as unknown as { paroleStore: ParoleStore })
      .paroleStore;

    reportsSpy.mockResolvedValue(
      new Map([
        [
          "us_id_91",
          {
            stateCode: "US_ID",
            activeReportId: null,
            latestReport: {
              reportId: "report91",
              status: "SUBMITTED",
              hearingDate: daysOut(1),
            },
          },
        ],
      ]),
    );
    const nextVisit = new ParoleDocketPresenter(paroleStore);
    await nextVisit.hydrate();

    expect(reportsSpy).toHaveBeenCalledTimes(2);
    expect(statusesByName(nextVisit)["Doe, John"]).toBe("PUBLISHED");
  });

  test("fails to hydrate when the statuses fail to load", async () => {
    const { presenter, reportsSpy } = buildPresenter();
    const error = new Error("permission-denied");
    reportsSpy.mockRejectedValue(error);

    await presenter.hydrate();

    expect(presenter.hydrationState).toEqual({ status: "failed", error });
  });

  test.each([
    ["the variant is off", { variantOn: false }],
    ["the user isn't a PHI", { isPhi: false }],
  ])(
    "leaves out the Status column and filter, and reads no reports, when %s",
    async (_, options) => {
      const { presenter, reportsSpy } = buildPresenter(options);

      await presenter.hydrate();

      expect(reportsSpy).not.toHaveBeenCalled();
      expect(
        presenter.docketColumns.map((column) => column.header),
      ).not.toContain("Status");
      expect(
        presenter.filterStore.filterConfig.filters?.map(
          (filter) => filter.title,
        ),
      ).toEqual(["Facility", "Hearing Type"]);
      expect(presenter.filteredHearings).toEqual(ID_HEARINGS);
    },
  );
});
