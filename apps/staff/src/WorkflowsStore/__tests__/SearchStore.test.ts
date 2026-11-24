// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2025 Recidiviz, Inc.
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

import { observable } from "mobx";

import { isDemoMode } from "~client-env-utils";

import { UserRecord, UserUpdateRecord } from "../../FirestoreStore";
import {
  mockLocations,
  mockOfficer,
  mockSupervisionOfficers,
  mockSupervisor,
} from "../__fixtures__";
import { SearchStore } from "../SearchStore";
import { staffNameComparator } from "../utils";
import { WorkflowsStore } from "../WorkflowsStore";

vi.mock("~client-env-utils", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~client-env-utils")>()),
  isDemoMode: vi.fn(),
}));

let searchStore: SearchStore;
let workflowsStore: any;

const officers = [
  // two officers supervised by mockSupervisor, one supervised by someone else, plus the mockSupervisor
  {
    staffExternalId: "XX_SUPERVISED_OFFICER2",
    stateCode: "US_XX",
    givenNames: "TestSupervisedOfficer2",
    surname: "AlphabeticallyFirst",
    supervisorExternalId: mockSupervisor.info.staffExternalId,
    pseudonymizedId: "p002",
    recordType: "supervisionStaff",
  },
  {
    staffExternalId: "XX_SUPERVISED_OFFICER1",
    stateCode: "US_XX",
    givenNames: "TestSupervisedOfficer1",
    surname: "AlphabeticallySecond",
    supervisorExternalId: "XX_SUPERVISOR_OTHER",
    supervisorExternalIds: [
      "XX_SUPERVISOR_OTHER",
      mockSupervisor.info.staffExternalId,
    ],
    pseudonymizedId: "p001",
    recordType: "supervisionStaff",
  },
  {
    staffExternalId: "XX_SUPERVISED_OFFICER3",
    stateCode: "US_XX",
    givenNames: "TestSupervisedOfficer3",
    surname: "SupervisedBySomeoneElse",
    supervisorExternalId: "XX_SUPERVISOR_OTHER",
    pseudonymizedId: "p003",
    recordType: "supervisionStaff",
  },
  {
    ...mockSupervisor.info,
  },
];

const supervisedStaff = officers.filter(
  (o) => o.supervisorExternalId === mockSupervisor.info.staffExternalId,
);

const mockUpdatedSelectedSearchIds = vi.fn();
const mockTrackCaseloadSearch = vi.fn();
const mockGetShouldMaskPII = vi.fn();

beforeEach(() => {
  workflowsStore = observable({
    user: {
      ...mockOfficer,
      updates: {},
    },
    rootStore: {
      currentTenantId: "US_ND",
      firestoreStore: {
        updateSelectedSearchIds: mockUpdatedSelectedSearchIds,
      },
      analyticsStore: {
        trackCaseloadSearch: mockTrackCaseloadSearch,
      },
      userStore: {
        getShouldMaskPII: mockGetShouldMaskPII,
      },
    },
    featureVariants: { workflowsSupervisorSearch: false },
    systemConfigFor: vi.fn(() => ({
      search: [{ searchType: "OFFICER", searchTitle: "officer" }],
    })),
    activeSystemConfig: {
      search: [{ searchType: "OFFICER", searchTitle: "officer" }],
    },
    activeSystem: "SUPERVISION",
    workflowsSupportedSystems: ["SUPERVISION"],
    availableOfficers: [...mockSupervisionOfficers].sort(staffNameComparator),
    availableLocations: mockLocations,
    staffSupervisedByCurrentUser: [],
  });
  searchStore = new SearchStore(workflowsStore as unknown as WorkflowsStore);
});

afterEach(() => {
  vi.resetAllMocks();
});

describe("isTypesenseHomepageEnabled", () => {
  test.each([
    [true, { typesenseHomepage: true, typesenseCaseloadSearch: true }],
    [false, { typesenseHomepage: true }],
    [false, { typesenseCaseloadSearch: true }],
    [false, {}],
  ])("is %s with %o", (expected, featureVariants) => {
    workflowsStore.featureVariants = featureVariants;

    expect(searchStore.isTypesenseHomepageEnabled).toBe(expected);
  });
});

// TODO(COS-136): remove with the demo-mode check in isTypesenseSearchEnabled.
describe("in demo mode", () => {
  beforeEach(() => {
    vi.mocked(isDemoMode).mockReturnValue(true);
    workflowsStore.featureVariants = {
      typesenseCaseloadSearch: true,
      typesenseHomepage: true,
    };
  });

  test("turns off Typesense search even with its feature variants", () => {
    expect(searchStore.isTypesenseSearchEnabled).toBe(false);
    expect(searchStore.isTypesenseHomepageEnabled).toBe(false);
    expect(searchStore.searchEngine).toBe("FIRESTORE");
  });
});

describe("with PII masked", () => {
  beforeEach(() => {
    workflowsStore.featureVariants = {
      typesenseCaseloadSearch: true,
      typesenseHomepage: true,
    };
  });

  test("turns off Typesense search even with its feature variants enabled", () => {
    mockGetShouldMaskPII.mockReturnValue(true);

    expect(searchStore.isTypesenseSearchEnabled).toBe(false);
    expect(searchStore.isTypesenseHomepageEnabled).toBe(false);
    expect(searchStore.searchEngine).toBe("FIRESTORE");
  });

  test("leaves Typesense search on when PII is not masked", () => {
    mockGetShouldMaskPII.mockReturnValue(false);

    expect(searchStore.isTypesenseSearchEnabled).toBe(true);
    expect(searchStore.isTypesenseHomepageEnabled).toBe(true);
    expect(searchStore.searchEngine).toBe("TYPESENSE");
  });
});

describe("searchEngine", () => {
  test.each([
    ["TYPESENSE", { typesenseCaseloadSearch: true }],
    ["FIRESTORE", {}],
  ])("is %s with %o", (expected, featureVariants) => {
    workflowsStore.featureVariants = featureVariants;

    expect(searchStore.searchEngine).toBe(expected);
  });
});

describe("workflowsSearchFieldTitle (phrase form)", () => {
  test("prepends the article 'a' for one constant-initial title", () => {
    workflowsStore.systemConfigFor = () => ({
      search: [{ searchType: "DISTRICT", searchTitle: "district" }],
    });
    expect(searchStore.workflowsSearchFieldTitle).toEqual("a district");
  });

  test("prepends the article 'an' for one vowel-initial title", () => {
    // Default mock has searchTitle: "officer" already; supported = SUPERVISION.
    expect(searchStore.workflowsSearchFieldTitle).toEqual("an officer");
  });

  test("joins two titles with 'or' (no oxford comma)", () => {
    workflowsStore.systemConfigFor = (system: string) =>
      system === "SUPERVISION"
        ? {
            search: [
              { searchType: "OFFICER", searchTitle: "officer" },
              { searchType: "DISTRICT", searchTitle: "district" },
            ],
          }
        : { search: [] };
    expect(searchStore.workflowsSearchFieldTitle).toEqual(
      "an officer or district",
    );
  });

  test("joins 3+ titles with commas and a final 'or' (oxford comma), deduped across systems", () => {
    workflowsStore.activeSystem = "ALL";
    workflowsStore.workflowsSupportedSystems = ["SUPERVISION", "INCARCERATION"];
    workflowsStore.systemConfigFor = (system: string) =>
      system === "SUPERVISION"
        ? {
            search: [
              { searchType: "OFFICER", searchTitle: "officer" },
              { searchType: "DISTRICT", searchTitle: "district" },
            ],
          }
        : {
            search: [
              // "officer" here should dedupe against SUPERVISION's "officer"
              { searchType: "INCARCERATION_OFFICER", searchTitle: "officer" },
              { searchType: "FACILITY", searchTitle: "facility" },
            ],
          };
    expect(searchStore.workflowsSearchFieldTitle).toEqual(
      "an officer, district, or facility",
    );
  });

  test("article is chosen from the first title, not the last", () => {
    workflowsStore.systemConfigFor = () => ({
      search: [
        // "district" (consonant) then "officer" (vowel) → article is "a"
        { searchType: "DISTRICT", searchTitle: "district" },
        { searchType: "OFFICER", searchTitle: "officer" },
      ],
    });
    expect(searchStore.workflowsSearchFieldTitle).toEqual(
      "a district or officer",
    );
  });

  test("returns empty string when the tenant has no supported systems", () => {
    workflowsStore.workflowsSupportedSystems = undefined;
    expect(searchStore.workflowsSearchFieldTitle).toEqual("");
  });
});

describe("availableSearchables", () => {
  test("for search by officer", async () => {
    const actual = searchStore.availableSearchables[0].searchables.map(
      (searchable) => {
        return {
          searchLabel: searchable.searchLabel,
          searchId: searchable.searchId,
        };
      },
    );

    expect(searchStore.availableSearchables).toBeArrayOfSize(1);
    expect(searchStore.availableSearchables[0].groupLabel).toBe("All Officers");
    expect(actual).toMatchInlineSnapshot(`
      [
        {
          "searchId": "XX_OFFICER2",
          "searchLabel": "TestOfficer AlphabeticallyFirst",
        },
        {
          "searchId": "XX_OFFICER1",
          "searchLabel": "TestOfficer AlphabeticallySecond",
        },
        {
          "searchId": "XX_OFFICER4",
          "searchLabel": "TestOfficer FouthSurname",
        },
        {
          "searchId": "XX_OFFICER3",
          "searchLabel": "TestOfficer ThirdSurname",
        },
      ]
    `);
  });

  test("for search by officer when user has staff they supervise", async () => {
    workflowsStore.featureVariants.workflowsSupervisorSearch = {};
    workflowsStore.hasSupervisedStaffAndRequiredFeatureVariant = true;

    workflowsStore.staffSupervisedByCurrentUser = officers.filter(
      (o) =>
        o.supervisorExternalId === mockSupervisor.info.staffExternalId ||
        (o.supervisorExternalIds &&
          o.supervisorExternalIds.includes(
            mockSupervisor.info.staffExternalId,
          )),
    );
    workflowsStore.availableOfficers = officers;

    expect(searchStore.availableSearchables).toBeArrayOfSize(2);
    expect(searchStore.availableSearchables[0].groupLabel).toBe("Your Team");
    expect(searchStore.availableSearchables[1].groupLabel).toBe("All Staff");

    const yourTeamSearchableIds =
      searchStore.availableSearchables[0].searchables.map(
        (officer) => officer.searchId,
      );
    const allStaffSearchableIds =
      searchStore.availableSearchables[1].searchables.map(
        (officer) => officer.searchId,
      );

    // alphabetically, Officer2 comes before Officer1
    expect(yourTeamSearchableIds).toEqual([
      "XX_SUPERVISED_OFFICER2",
      "XX_SUPERVISED_OFFICER1",
    ]);
    expect(allStaffSearchableIds).toEqual([
      "XX_SUPERVISED_OFFICER3",
      mockSupervisor.info.staffExternalId,
    ]);
  });

  test("for search by location", async () => {
    workflowsStore.activeSystemConfig = {
      search: [{ searchType: "FACILITY", searchTitle: "facility" }],
    };
    const actual = searchStore.availableSearchables[0].searchables.map(
      (searchable) => {
        return {
          searchLabel: searchable.searchLabel,
          searchId: searchable.searchId,
        };
      },
    );
    expect(actual).toMatchInlineSnapshot(`
      [
        {
          "searchId": "FAC1",
          "searchLabel": "Facility 1",
        },
        {
          "searchId": "FAC2",
          "searchLabel": "Facility 2",
        },
      ]
    `);
  });

  test("when there are more than one search types", async () => {
    workflowsStore.activeSystemConfig = {
      search: [
        { searchType: "DISTRICT", searchTitle: "district" },
        { searchType: "FACILITY", searchTitle: "facility" },
        { searchType: "OFFICER", searchTitle: "officer" },
      ],
    };
    // strip out actual data
    const actual = searchStore.availableSearchables.map((searchableGroup) => {
      return {
        groupLabel: searchableGroup.groupLabel,
        searchables: searchableGroup.searchables.map((searchable) => {
          const { searchLabel, searchId } = searchable;
          return { searchLabel, searchId };
        }),
      };
    });

    expect(actual).toMatchInlineSnapshot(`
      [
        {
          "groupLabel": "All Facilities",
          "searchables": [
            {
              "searchId": "FAC1",
              "searchLabel": "Facility 1",
            },
            {
              "searchId": "FAC2",
              "searchLabel": "Facility 2",
            },
          ],
        },
        {
          "groupLabel": "All Officers",
          "searchables": [
            {
              "searchId": "XX_OFFICER2",
              "searchLabel": "TestOfficer AlphabeticallyFirst",
            },
            {
              "searchId": "XX_OFFICER1",
              "searchLabel": "TestOfficer AlphabeticallySecond",
            },
            {
              "searchId": "XX_OFFICER4",
              "searchLabel": "TestOfficer FouthSurname",
            },
            {
              "searchId": "XX_OFFICER3",
              "searchLabel": "TestOfficer ThirdSurname",
            },
          ],
        },
      ]
    `);
  });
});

describe("selectedSearchables", () => {
  // Mirrors US_MI: INCARCERATION lists two search configs, so searchType
  // resolves to "ALL" and availableOfficers spans both the supervisionStaff
  // and incarcerationStaff subscriptions. Some MI staff have a record in
  // each, so the same staffExternalId arrives twice.
  function setUpStaffInBothCollections() {
    workflowsStore.activeSystemConfig = {
      search: [
        { searchType: "FACILITY", searchTitle: "facility" },
        { searchType: "INCARCERATION_OFFICER", searchTitle: "case manager" },
      ],
    };
    workflowsStore.availableOfficers = [
      {
        staffExternalId: "XX_DUAL_OFFICER",
        stateCode: "US_XX",
        givenNames: "Dual",
        surname: "Role",
        pseudonymizedId: "pDualSupervision",
        recordType: "supervisionStaff",
      },
      {
        staffExternalId: "XX_DUAL_OFFICER",
        stateCode: "US_XX",
        givenNames: "Dual",
        surname: "Role",
        pseudonymizedId: "pDualIncarceration",
        recordType: "incarcerationStaff",
      },
    ];
  }

  test("returns one searchable for staff with a record in both collections", () => {
    setUpStaffInBothCollections();
    workflowsStore.user.updates.selectedSearchIds = ["XX_DUAL_OFFICER"];

    // availableSearchables still holds both records...
    expect(
      searchStore.availableSearchables
        .flatMap((group) => group.searchables)
        .filter((s) => s.searchId === "XX_DUAL_OFFICER"),
    ).toBeArrayOfSize(2);

    // ...but the selection renders a single pill.
    expect(
      searchStore.selectedSearchables.map((s) => s.searchId),
    ).toStrictEqual(["XX_DUAL_OFFICER"]);
  });

  test("leaves distinct selections alone", () => {
    workflowsStore.user.updates.selectedSearchIds = [
      "XX_OFFICER1",
      "XX_OFFICER2",
    ];

    expect(
      searchStore.selectedSearchables.map((s) => s.searchId).sort(),
    ).toStrictEqual(["XX_OFFICER1", "XX_OFFICER2"]);
  });
});

describe("searchType", () => {
  test("searchType when there is a single search config", async () => {
    workflowsStore.activeSystemConfig = {
      search: [{ searchType: "FACILITY" }],
    };
    expect(searchStore.searchType).toEqual("FACILITY");
  });

  test("searchType when there is are multiple searchConfigs", async () => {
    workflowsStore.activeSystemConfig = {
      search: [
        {
          searchType: "OFFICER",
        },
        { searchType: "FACILITY" },
      ],
    };
    expect(searchStore.searchType).toEqual("ALL");
  });

  test("searchType when activeSystem is ALL", async () => {
    workflowsStore.activeSystemConfig = {
      search: [
        {
          searchType: "OFFICER",
        },
      ],
    };
    workflowsStore.activeSystem = "ALL";
    expect(searchStore.searchType).toEqual("ALL");
  });

  test("searchType when there is a searchTypeOverride", async () => {
    workflowsStore.activeSystemConfig = {
      search: [
        {
          searchType: "OFFICER",
        },
      ],
    };
    searchStore.searchTypeOverride = "FACILITY";
    expect(searchStore.searchType).toEqual("FACILITY");
  });
});

describe("selectedSearchIds", () => {
  describe("for non-supervisors", () => {
    test("defaults to stored value", async () => {
      const mockStoredOfficers = ["OFFICER1", "OFFICER3"];

      workflowsStore.user = {
        ...mockOfficer,
        updates: {
          ...(mockOfficer.updates as UserUpdateRecord),
          selectedSearchIds: mockStoredOfficers,
        },
      };

      expect(searchStore.selectedSearchIds).toEqual(mockStoredOfficers);
    });

    test("caseload syncs with stored value changes", async () => {
      const mockStoredOfficers = ["OFFICER1", "OFFICER3"];

      workflowsStore.user.updates = {
        stateCode: "US_ND",
        selectedSearchIds: mockStoredOfficers,
      };

      expect(searchStore.selectedSearchIds).toEqual(mockStoredOfficers);
    });

    test("ignores a selection saved under a different tenant", () => {
      // userUpdates is keyed by email alone, so switching tenants leaves the
      // previous tenant's ids in the record until the clearing write lands.
      workflowsStore.user.updates = {
        stateCode: "US_MO",
        selectedSearchIds: ["US_MO_OFFICER"],
      };

      expect(searchStore.selectedSearchIds).toEqual([]);
    });

    test("keeps a selection saved with no stateCode", () => {
      workflowsStore.user.updates = {
        selectedSearchIds: ["OFFICER1"],
      };

      expect(searchStore.selectedSearchIds).toEqual(["OFFICER1"]);
    });

    test("uses selectedSearchIdsForImpersonation for impersonated user", async () => {
      workflowsStore.user = {
        updates: {
          stateCode: mockOfficer.info.stateCode,
          selectedSearchIds: ["OTHER_OFFICER"],
        },
      };
      workflowsStore.rootStore.isImpersonating = true;
      searchStore.selectedSearchIdsForImpersonation = ["OFFICER2"];

      expect(searchStore.selectedSearchIds).toEqual(["OFFICER2"]);
    });
  });

  describe("for supervisors with no caseload", () => {
    beforeEach(async () => {
      workflowsStore.featureVariants = { workflowsSupervisorSearch: {} };
      workflowsStore.user = {
        ...mockSupervisor,
        info: { ...(mockSupervisor.info as UserRecord), hasCaseload: false },
      };
      workflowsStore.staffSupervisedByCurrentUser = supervisedStaff;
    });

    test("defaults to no selected search if user has no supervised staff", async () => {
      workflowsStore.staffSupervisedByCurrentUser = [];
      // no supervised people are populated
      expect(searchStore.selectedSearchIds).toEqual([]);
    });

    test("defaults to current user's supervised staff", async () => {
      workflowsStore.staffSupervisedByCurrentUser = supervisedStaff;
      expect(searchStore.selectedSearchIds).toEqual(
        supervisedStaff.map((s) => s.staffExternalId),
      );
    });

    test("defaults to selectedSearchIdsForSupervisorsWithStaff if present", async () => {
      const searchIds = ["ID1", "ID2"];
      searchStore.selectedSearchIdsForSupervisorsWithStaff = searchIds;
      expect(searchStore.selectedSearchIds).toEqual(searchIds);
    });
  });

  describe("for supervisors with a caseload", () => {
    beforeEach(async () => {
      workflowsStore.featureVariants = { workflowsSupervisorSearch: {} };
      workflowsStore.user = {
        ...mockSupervisor,
        info: { ...(mockSupervisor.info as UserRecord), hasCaseload: true },
      };
      workflowsStore.staffSupervisedByCurrentUser = supervisedStaff;
    });

    test("includes current user", async () => {
      expect(searchStore.selectedSearchIds).toEqual([
        mockSupervisor.info.staffExternalId,
        ...supervisedStaff.map((s) => s.staffExternalId),
      ]);
    });

    test("defaults to selectedSearchIdsForSupervisorsWithStaff if present", async () => {
      const searchIds = ["ID1", "ID2"];
      searchStore.selectedSearchIdsForSupervisorsWithStaff = searchIds;
      expect(searchStore.selectedSearchIds).toEqual(searchIds);
    });
  });

  describe("updateSelectedSearch", () => {
    beforeEach(async () => {
      workflowsStore.featureVariants = { workflowsSupervisorSearch: {} };
      workflowsStore.user = {
        ...mockSupervisor,
        info: { ...(mockSupervisor.info as UserRecord), hasCaseload: true },
      };
      workflowsStore.staffSupervisedByCurrentUser = supervisedStaff;
    });

    test("selectedSearchIds reflects updated list after user makes new search updates", async () => {
      // user selects themselves
      searchStore.updateSelectedSearch([searchStore.selectedSearchIds[0]]);

      expect(mockUpdatedSelectedSearchIds).toHaveBeenCalledWith([
        searchStore.selectedSearchIds[0],
      ]);
      expect(searchStore.selectedSearchIds).toEqual([
        searchStore.selectedSearchIds[0],
      ]);

      // user selects another officer
      searchStore.updateSelectedSearch([
        ...searchStore.selectedSearchIds,
        "ID2",
      ]);

      expect(mockUpdatedSelectedSearchIds).toHaveBeenCalledWith([
        searchStore.selectedSearchIds[0],
        "ID2",
      ]);
      expect(searchStore.selectedSearchIds).toEqual([
        searchStore.selectedSearchIds[0],
        "ID2",
      ]);
    });

    describe("facility-unit cap", () => {
      const facilityUnitLocations = [
        {
          locationId: "UNIT1",
          stateCode: "US_XX",
          idType: "facilityUnitId",
          name: "Unit 1",
          system: "INCARCERATION",
        },
        {
          locationId: "UNIT2",
          stateCode: "US_XX",
          idType: "facilityUnitId",
          name: "Unit 2",
          system: "INCARCERATION",
        },
        {
          locationId: "UNIT3",
          stateCode: "US_XX",
          idType: "facilityUnitId",
          name: "Unit 3",
          system: "INCARCERATION",
        },
      ];

      beforeEach(() => {
        workflowsStore.availableLocations = facilityUnitLocations;
      });

      test("keeps at most the INCARCERATION system's maxFacilityUnitSearchIds facility units, leaving non-facility-unit ids untouched", () => {
        workflowsStore.systemConfigFor = vi.fn((system: string) =>
          system === "INCARCERATION"
            ? { search: [], maxFacilityUnitSearchIds: 1 }
            : { search: [] },
        );

        searchStore.updateSelectedSearch(["UNIT1", "UNIT2", "OFFICER_ID"]);

        expect(mockUpdatedSelectedSearchIds).toHaveBeenCalledWith([
          "UNIT1",
          "OFFICER_ID",
        ]);
      });

      test("passes every id through unchanged when the system has no maxFacilityUnitSearchIds", () => {
        workflowsStore.systemConfigFor = vi.fn(() => ({ search: [] }));

        searchStore.updateSelectedSearch(["UNIT1", "UNIT2", "UNIT3"]);

        expect(mockUpdatedSelectedSearchIds).toHaveBeenCalledWith([
          "UNIT1",
          "UNIT2",
          "UNIT3",
        ]);
      });
    });
  });

  describe("switching tenants", () => {
    beforeEach(() => {
      workflowsStore.featureVariants = { workflowsSupervisorSearch: {} };
      workflowsStore.user = {
        ...mockSupervisor,
        info: { ...(mockSupervisor.info as UserRecord), hasCaseload: false },
      };
      workflowsStore.staffSupervisedByCurrentUser = supervisedStaff;
    });

    test("drops the previous tenant's ids even when officers load after the switch", () => {
      searchStore.updateSelectedSearch(["US_ID_OFFICER"]);
      expect(searchStore.selectedSearchIds).toEqual(["US_ID_OFFICER"]);

      // Officers are tenant-scoped, so on the way into a new tenant they are
      // briefly empty — which makes the user read as *not* a supervisor with
      // staff at the moment the tenant reaction runs.
      workflowsStore.staffSupervisedByCurrentUser = [];
      workflowsStore.rootStore.currentTenantId = "US_MO";

      // The new tenant's officers arrive, restoring supervisor status.
      workflowsStore.staffSupervisedByCurrentUser = supervisedStaff;

      expect(searchStore.selectedSearchIds).not.toContain("US_ID_OFFICER");
    });

    test("clears the local overrides even while the user record is momentarily absent", () => {
      searchStore.updateSelectedSearch(["US_ID_OFFICER"]);
      expect(searchStore.selectedSearchIdsForSupervisorsWithStaff).toEqual([
        "US_ID_OFFICER",
      ]);

      // updateSelectedSearch early-returns without a user, so the clear has to
      // happen outside it.
      workflowsStore.user = undefined;
      workflowsStore.rootStore.currentTenantId = "US_MO";

      expect(
        searchStore.selectedSearchIdsForSupervisorsWithStaff,
      ).toBeUndefined();
      expect(searchStore.selectedSearchIdsForImpersonation).toBeUndefined();
    });
  });
});

describe("default selected caseload", () => {
  describe("user data", () => {
    test("defaults to self when no selected search and the state is search-by-officer", async () => {
      workflowsStore.user = {
        ...mockOfficer,
        updates: {
          ...(mockOfficer.updates as UserUpdateRecord),
          selectedSearchIds: undefined,
        },
      };
      workflowsStore.systemConfigFor = vi.fn(() => ({
        search: [
          {
            searchType: "OFFICER",
            searchField: ["officerId"],
            searchTitle: "officer",
          },
        ],
      }));

      new SearchStore(workflowsStore as unknown as WorkflowsStore);
      expect(mockUpdatedSelectedSearchIds).toHaveBeenCalledWith([
        mockOfficer.info.staffExternalId,
      ]);
    });

    test("defaults to self when no selected search and the state is search-by-incarceration-officer", async () => {
      workflowsStore.user = {
        ...mockOfficer,
        updates: {
          ...(mockOfficer.updates as UserUpdateRecord),
          selectedSearchIds: undefined,
        },
      };
      workflowsStore.activeSystemConfig = {
        search: [
          {
            searchType: "INCARCERATION_OFFICER",
            searchField: ["officerId"],
            searchTitle: "officer",
          },
        ],
      };

      new SearchStore(workflowsStore as unknown as WorkflowsStore);
      expect(mockUpdatedSelectedSearchIds).toHaveBeenCalledWith([
        mockOfficer.info.staffExternalId,
      ]);
    });

    test("defaults to no selected search if the user has no saved search and the state is not search-by-officer", async () => {
      workflowsStore.activeSystemConfig = {
        search: [
          {
            searchType: "FACILITY",
            searchField: ["facilityId"],
            searchTitle: "facility",
          },
        ],
      };
      workflowsStore.user = {
        ...mockOfficer,
        updates: {
          ...(mockOfficer.updates as UserUpdateRecord),
          selectedSearchIds: undefined,
        },
      };
      vi.resetAllMocks();

      new SearchStore(workflowsStore as unknown as WorkflowsStore);
      expect(mockUpdatedSelectedSearchIds).not.toHaveBeenCalled();
    });

    test("defaults to stored value for states that are not search-by-officer", async () => {
      const mockStoredLocations = ["LOC1", "LOC3"];

      workflowsStore.activeSystemConfig = {
        search: [
          {
            searchType: "FACILITY",
            searchField: ["facilityId"],
            searchTitle: "facility",
          },
        ],
      };
      workflowsStore.user = {
        ...mockOfficer,
        updates: {
          ...(mockOfficer.updates as UserUpdateRecord),
          selectedSearchIds: mockStoredLocations,
        },
      };
      vi.resetAllMocks();

      const store = new SearchStore(
        workflowsStore as unknown as WorkflowsStore,
      );
      expect(store.selectedSearchIds).toEqual(mockStoredLocations);
      expect(mockUpdatedSelectedSearchIds).not.toHaveBeenCalled();
    });

    test("default caseload does not override empty stored value", async () => {
      workflowsStore.activeSystemConfig = {
        search: [
          {
            searchType: "INCARCERATION_OFFICER",
            searchField: ["officerId"],
            searchTitle: "officer",
          },
        ],
      };
      workflowsStore.user = {
        ...mockOfficer,
        updates: {
          ...(mockOfficer.updates as UserUpdateRecord),
          selectedSearchIds: [],
        },
      };
      vi.resetAllMocks();

      const store = new SearchStore(
        workflowsStore as unknown as WorkflowsStore,
      );
      expect(store.selectedSearchIds).toEqual([]);
      expect(mockUpdatedSelectedSearchIds).not.toHaveBeenCalled();
    });
  });
});

describe("trackCaseloadSearch - default caseload", () => {
  describe("for non-supervisors", () => {
    test("calls trackCaseloadSearch with isDefault", async () => {
      workflowsStore.activeSystemConfig = {
        search: [
          {
            searchType: "OFFICER",
            searchField: ["officerId"],
            searchTitle: "officer",
          },
        ],
      };
      workflowsStore.user = {
        ...mockOfficer,
        updates: {
          ...(mockOfficer.updates as UserUpdateRecord),
          selectedSearchIds: undefined,
        },
      };

      vi.resetAllMocks();
      workflowsStore.systemConfigFor = vi.fn(() => ({ search: [] }));
      new SearchStore(workflowsStore as unknown as WorkflowsStore);
      expect(mockTrackCaseloadSearch).toHaveBeenCalledWith({
        searchCount: 1,
        isDefault: true,
        searchType: "OFFICER",
        searchEngine: "FIRESTORE",
      });
    });

    test("calls trackCaseloadSearch with isDefault for INCARCERATION_OFFICER searchType", async () => {
      workflowsStore.activeSystemConfig = {
        search: [
          {
            searchType: "INCARCERATION_OFFICER",
            searchField: ["officerId"],
            searchTitle: "officer",
          },
        ],
      };
      workflowsStore.user = {
        ...mockOfficer,
        updates: {
          ...(mockOfficer.updates as UserUpdateRecord),
          selectedSearchIds: undefined,
        },
      };
      vi.resetAllMocks();
      workflowsStore.systemConfigFor = vi.fn(() => ({ search: [] }));
      new SearchStore(workflowsStore as unknown as WorkflowsStore);
      expect(mockTrackCaseloadSearch).toHaveBeenCalledWith({
        searchCount: 1,
        isDefault: true,
        searchType: "INCARCERATION_OFFICER",
        searchEngine: "FIRESTORE",
      });
    });
  });

  describe("for supervisors", () => {
    test("does not track default caseload search", async () => {
      workflowsStore.activeSystemConfig = {
        search: [
          {
            searchType: "OFFICER",
            searchField: ["officerId"],
            searchTitle: "officer",
          },
        ],
      };
      workflowsStore.user = {
        info: {
          ...mockOfficer,
          hasCaseload: false,
        },
        updates: {
          ...(mockOfficer.updates as UserUpdateRecord),
          selectedSearchIds: undefined,
        },
      };

      vi.resetAllMocks();
      new SearchStore(workflowsStore as unknown as WorkflowsStore);
      expect(mockTrackCaseloadSearch).not.toHaveBeenCalled();
    });
  });
});

describe("handleSearchPillClick", () => {
  const updateActiveSystemConfigMock = vi.fn();

  beforeEach(() => {
    workflowsStore.activeSystemConfig = {
      search: [{ searchType: "FACILITY" }],
    };
    workflowsStore.activeSystem = "ALL";
    workflowsStore.activePage = { page: "home" };
    workflowsStore.user = {
      ...mockOfficer,
      updates: {
        ...(mockOfficer.updates as UserUpdateRecord),
        selectedSearchIds: ["ID1"],
      },
    };
    workflowsStore.updateActiveSystem = updateActiveSystemConfigMock;
    searchStore.setSearchTypeOverride("FACILITY");
    vi.resetAllMocks();
    workflowsStore.systemConfigFor = vi.fn(() => ({ search: [] }));
  });

  test("when currently selected pill was clicked", () => {
    searchStore.handleSearchPillClick("FACILITY", "INCARCERATION", [
      "INCARCERATION",
    ]);
    expect(searchStore.searchTypeOverride).toBeUndefined();
    expect(mockUpdatedSelectedSearchIds).not.toHaveBeenCalled();
    // active system should remain "INCARCERATION" even if search type was de-selected
    expect(updateActiveSystemConfigMock).toHaveBeenCalledWith("INCARCERATION");
  });

  test("when currently selected pill was clicked and user can see multiple systems", () => {
    searchStore.handleSearchPillClick("FACILITY", "INCARCERATION", [
      "INCARCERATION",
      "SUPERVISION",
    ]);
    expect(updateActiveSystemConfigMock).toHaveBeenCalledWith("ALL");
  });

  test("when not-currently selected pill was clicked", () => {
    searchStore.handleSearchPillClick("OFFICER", "INCARCERATION", [
      "INCARCERATION",
    ]);
    expect(searchStore.searchTypeOverride).toEqual("OFFICER");
    expect(mockUpdatedSelectedSearchIds).toHaveBeenCalledWith([]);
  });

  test("when activeSystem is INCARCERATION", () => {
    workflowsStore.activeSystem = "INCARCERATION";
    searchStore.handleSearchPillClick("OFFICER", "INCARCERATION", [
      "INCARCERATION",
    ]);
    expect(updateActiveSystemConfigMock).toHaveBeenCalledWith("INCARCERATION");
  });
});

describe("all caseloads", () => {
  const mockUpdateSearchAllCaseloads = vi.fn();

  beforeEach(() => {
    // Enabling Typesense makes the opportunity search react to the selection;
    // with no opportunity types its plan is empty, so it never reaches the network.
    workflowsStore.opportunityTypes = [];
    workflowsStore.opportunityConfigurationStore = {
      opportunities: {},
      getOpportunityTypeFromUrl: (url: string) =>
        url === "earnedDischarge" ? "earnedDischarge" : undefined,
    };
    workflowsStore.activePage = { page: "home" };
    workflowsStore.activePageIsHomepage = true;
    workflowsStore.rootStore.firestoreStore.updateSearchAllCaseloads =
      mockUpdateSearchAllCaseloads;
    // Set before the feature variants so the Typesense selected-id cache
    // warm-up, which reacts only to id changes, stays off.
    workflowsStore.user.updates = {
      stateCode: "US_ND",
      selectedSearchIds: ["OFFICER1"],
      searchAllCaseloads: true,
    };
    workflowsStore.featureVariants = {
      workflowsSearchAllCaseloads: {},
      typesenseHomepage: {},
      typesenseCaseloadSearch: {},
    };
    // The constructor's default-caseload write is not under test here.
    mockUpdatedSelectedSearchIds.mockClear();
  });

  test("supersedes the stored ids on the homepage", () => {
    expect(searchStore.selectedSearch).toEqual({ kind: "all" });
    expect(searchStore.hasSelectedSearch).toBe(true);
  });

  test("supersedes the stored ids on an opportunity page", () => {
    workflowsStore.activePageIsHomepage = false;
    workflowsStore.activePage = { page: "earnedDischarge" };

    expect(searchStore.selectedSearch).toEqual({ kind: "all" });
  });

  test.each(["clients", "tasks"])(
    "falls back to the stored ids on the %s page",
    (page) => {
      workflowsStore.activePageIsHomepage = false;
      workflowsStore.activePage = { page };

      expect(searchStore.selectedSearch).toEqual({
        kind: "ids",
        ids: ["OFFICER1"],
      });
    },
  );

  test.each([
    [
      "the feature variant",
      { typesenseHomepage: {}, typesenseCaseloadSearch: {} },
    ],
    [
      "the Typesense homepage",
      { workflowsSearchAllCaseloads: {}, typesenseCaseloadSearch: {} },
    ],
  ])("is ignored without %s", (_label, featureVariants) => {
    workflowsStore.featureVariants = featureVariants;

    expect(searchStore.selectedSearch).toEqual({
      kind: "ids",
      ids: ["OFFICER1"],
    });
  });

  test("is ignored when saved under a different tenant", () => {
    workflowsStore.user.updates.stateCode = "US_MO";

    expect(searchStore.isSearchingAllCaseloads).toBe(false);
  });

  test("uses the local flag while impersonating", () => {
    workflowsStore.rootStore.isImpersonating = true;
    searchStore.searchAllCaseloadsForImpersonation = false;

    expect(searchStore.isSearchingAllCaseloads).toBe(false);
  });

  test("selectAllCaseloads persists the flag without touching the ids", () => {
    workflowsStore.user.updates.searchAllCaseloads = false;

    searchStore.selectAllCaseloads();

    expect(mockUpdateSearchAllCaseloads).toHaveBeenCalledWith();
    expect(mockUpdatedSelectedSearchIds).not.toHaveBeenCalled();
    expect(searchStore.searchAllCaseloadsForImpersonation).toBe(true);
  });

  test("updateSelectedSearch clears the local flag", () => {
    searchStore.searchAllCaseloadsForImpersonation = true;

    searchStore.updateSelectedSearch(["OFFICER2"]);

    expect(mockUpdatedSelectedSearchIds).toHaveBeenCalledWith(["OFFICER2"]);
    expect(searchStore.searchAllCaseloadsForImpersonation).toBe(false);
  });

  test.each([
    ["OFFICER", "Every Agent"],
    ["FACILITY_UNIT", "Every Unit"],
    ["CASELOAD", "Every COIII"],
    ["ALL", "Every Caseload"],
  ] as const)("labels the option for %s searches", (searchType, label) => {
    workflowsStore.activeSystemConfig = {
      search: [
        { searchType: "OFFICER", searchTitle: "agent" },
        { searchType: "FACILITY_UNIT", searchTitle: "unit" },
        {
          searchType: "CASELOAD",
          searchTitle: "COIII",
          searchTitleIgnoreCase: true,
        },
      ],
    };
    searchStore.setSearchTypeOverride(searchType);

    expect(searchStore.searchAllCaseloadsLabel).toBe(label);
  });
});
