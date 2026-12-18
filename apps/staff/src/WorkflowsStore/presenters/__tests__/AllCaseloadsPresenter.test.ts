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

import { RootStore } from "../../../RootStore";
import { AllCaseloadsPresenter } from "../AllCaseloadsPresenter";

function makePresenter({
  activeFeatureVariants = {},
  activeSystem = "SUPERVISION",
  activeSystemSearch = [{ searchType: "staff", searchTitleIgnoreCase: true }],
  assignedToCopy,
  caseloadPersons = [],
  clientsResidentsShowListView,
  currentTenantId = "US_CA",
  displayIdCopy = "DOC ID",
  isTypesenseSearchEnabled = false,
  labels = {
    incarcerationStaffTitle: "Case Manager",
    supervisionEndDateCopy: "End",
    releaseDateCopy: "Release Date",
  },
}: {
  activeFeatureVariants?: Record<string, unknown>;
  activeSystem?: string;
  activeSystemSearch?: {
    searchType: string;
    searchTitleIgnoreCase?: boolean;
  }[];
  assignedToCopy?: string;
  caseloadPersons?: unknown[];
  clientsResidentsShowListView?: boolean;
  currentTenantId?: string;
  displayIdCopy?: string;
  isTypesenseSearchEnabled?: boolean;
  labels?: {
    incarcerationStaffTitle: string;
    supervisionEndDateCopy: string;
    releaseDateCopy: string;
  };
} = {}) {
  const updateClientsResidentsViewPreference = vi.fn();
  const getDisplayIdCopy = vi.fn(() => displayIdCopy);
  const userUpdatesData =
    clientsResidentsShowListView === undefined
      ? {}
      : { clientsResidentsShowListView };

  const rootStore = {
    currentTenantId,
    firestoreStore: { updateClientsResidentsViewPreference },
    tenantStore: {
      currentTenantConfig: { assignedToCopy },
      getDisplayIdCopy,
      labels,
    },
    userStore: { activeFeatureVariants },
    workflowsStore: {
      activeSystem,
      activeSystemConfig: { search: activeSystemSearch },
      justiceInvolvedPersonTitle:
        activeSystem === "SUPERVISION" ? "client" : "resident",
      searchStore: {
        caseloadPersons,
        isTypesenseSearchEnabled,
        searchType: "staff",
        workflowsSearchFieldTitle: "staff",
      },
      userUpdatesSubscription: { data: userUpdatesData },
    },
  } as unknown as RootStore;

  return {
    presenter: new AllCaseloadsPresenter(rootStore),
    getDisplayIdCopy,
    updateClientsResidentsViewPreference,
  };
}

describe("AllCaseloadsPresenter", () => {
  it("defaults Clients and Residents to list view", () => {
    const { presenter } = makePresenter();

    expect(presenter.showListView).toBeTrue();
  });

  it("uses the shared Clients and Residents view preference", () => {
    const { presenter } = makePresenter({
      clientsResidentsShowListView: false,
    });

    expect(presenter.showListView).toBeFalse();
  });

  it("uses the shared view preference if user updates hydrate after presenter creation", () => {
    const { presenter } = makePresenter();

    expect(presenter.showListView).toBeTrue();

    (
      presenter as unknown as {
        rootStore: RootStore;
      }
    ).rootStore.workflowsStore.userUpdatesSubscription = {
      data: { clientsResidentsShowListView: false },
    } as RootStore["workflowsStore"]["userUpdatesSubscription"];

    expect(presenter.showListView).toBeFalse();
  });

  it("updates the shared Clients and Residents view preference", () => {
    const { presenter, updateClientsResidentsViewPreference } = makePresenter();

    presenter.showListView = false;

    expect(updateClientsResidentsViewPreference).toHaveBeenCalledWith(false);
  });

  it("hides the Clients and Residents table toggle when the feature variant is inactive", () => {
    const { presenter } = makePresenter({
      clientsResidentsShowListView: false,
    });

    expect(presenter.showTableViewToggle).toBeFalse();
    expect(presenter.showClientsResidentsTable).toBeFalse();
  });

  it("shows the Clients and Residents table when the feature variant and table preference are active", () => {
    const { presenter } = makePresenter({
      activeFeatureVariants: { clientsResidentsTableViewToggle: {} },
      clientsResidentsShowListView: false,
    });

    expect(presenter.showTableViewToggle).toBeTrue();
    expect(presenter.showClientsResidentsTable).toBeTrue();
    expect(presenter.showClassificationTable).toBeFalse();
  });

  it("keeps the TN pilot table separate from the Clients and Residents toggle", () => {
    const { presenter } = makePresenter({
      activeFeatureVariants: {
        clientsResidentsTableViewToggle: {},
        usTn2026ClassificationPolicyPilot: {},
      },
      activeSystem: "INCARCERATION",
      clientsResidentsShowListView: false,
      currentTenantId: "US_TN",
    });

    expect(presenter.showClassificationTable).toBeTrue();
    expect(presenter.showTableViewToggle).toBeFalse();
    expect(presenter.showClientsResidentsTable).toBeFalse();
  });

  it("formats the hydrated header with the caseload count", () => {
    const { presenter } = makePresenter({
      caseloadPersons: [{}, {}, {}],
    });

    expect(presenter.hydratedHeaderText).toEqual("All Clients (3)");
  });

  it("drops 'All' from the header when the typesense search FV is on", () => {
    const { presenter } = makePresenter({
      caseloadPersons: [{}, {}, {}],
      isTypesenseSearchEnabled: true,
    });

    expect(presenter.initialHeaderText).toEqual("Clients");
  });

  it("invites a caseload search on the Clients page when the FV is on", () => {
    const { presenter } = makePresenter({
      activeSystem: "SUPERVISION",
      isTypesenseSearchEnabled: true,
    });

    expect(presenter.initialCallToActionText).toEqual(
      "Search for someone's caseload to see the people on it.",
    );
  });

  it("invites a facility search on the Residents page when the FV is on", () => {
    const { presenter } = makePresenter({
      activeSystem: "INCARCERATION",
      isTypesenseSearchEnabled: true,
    });

    expect(presenter.initialHeaderText).toEqual("Residents");
    expect(presenter.initialCallToActionText).toEqual(
      "Search a facility to see the people in it.",
    );
  });

  it("invites a caseload or facility search on the Residents page when caseloads are searchable", () => {
    const { presenter } = makePresenter({
      activeSystem: "INCARCERATION",
      activeSystemSearch: [
        { searchType: "FACILITY" },
        { searchType: "INCARCERATION_OFFICER" },
      ],
      isTypesenseSearchEnabled: true,
    });

    expect(presenter.initialCallToActionText).toEqual(
      "Search for someone's caseload or a facility to see the people on it.",
    );
  });

  it("exposes the hydrated caseload people", () => {
    const caseloadPersons = [{}, {}, {}];
    const { presenter } = makePresenter({ caseloadPersons });

    expect(presenter.people).toBe(caseloadPersons);
  });

  it("derives the date and level headers for supervision", () => {
    const { presenter } = makePresenter({ activeSystem: "SUPERVISION" });

    expect(presenter.dateHeader).toEqual("Supervision End Date");
    expect(presenter.levelHeader).toEqual("Supervision Level");
  });

  it("derives the date and level headers for incarceration", () => {
    const { presenter } = makePresenter({ activeSystem: "INCARCERATION" });

    expect(presenter.dateHeader).toEqual("Release Date");
    expect(presenter.levelHeader).toEqual("Custody Level");
  });

  it("derives the display ID header from the tenant config", () => {
    const { presenter, getDisplayIdCopy } = makePresenter({
      activeSystem: "INCARCERATION",
      displayIdCopy: "Resident ID",
    });

    expect(presenter.displayIdHeader).toEqual("Resident ID");
    expect(getDisplayIdCopy).toHaveBeenCalledWith("INCARCERATION");
  });

  it("defaults the assigned to header", () => {
    const { presenter } = makePresenter();

    expect(presenter.assignedToHeader).toEqual("Assigned To");
  });

  it("uses the tenant's assigned to copy for the header", () => {
    const { presenter } = makePresenter({
      assignedToCopy: "Supervising Officer",
    });

    expect(presenter.assignedToHeader).toEqual("Supervising Officer");
  });

  it("derives the assigned staff title for supervision", () => {
    const { presenter } = makePresenter({ activeSystem: "SUPERVISION" });

    expect(presenter.assignedStaffTitle).toEqual("supervisor");
  });

  it("derives the assigned staff title for incarceration", () => {
    const { presenter } = makePresenter({
      activeSystem: "INCARCERATION",
      labels: {
        incarcerationStaffTitle: "Case Manager",
        releaseDateCopy: "Release Date",
        supervisionEndDateCopy: "End",
      },
    });

    expect(presenter.assignedStaffTitle).toEqual("case manager");
  });

  it("enables the supervision type column only for supervision", () => {
    const { presenter: supervisionPresenter } = makePresenter({
      activeSystem: "SUPERVISION",
    });
    const { presenter: incarcerationPresenter } = makePresenter({
      activeSystem: "INCARCERATION",
    });

    expect(
      supervisionPresenter.enabledColumnIds["CLIENT_SUPERVISION_TYPE"],
    ).toBeTrue();
    expect(
      incarcerationPresenter.enabledColumnIds["CLIENT_SUPERVISION_TYPE"],
    ).toBeFalse();
    expect(supervisionPresenter.enabledColumnIds).toMatchObject({
      PERSON_NAME: true,
      PERSON_DISPLAY_ID: true,
      RELEASE_DATE: true,
      ASSIGNED_STAFF_NAME: true,
      LEVEL: true,
    });
  });

  it("enables MI residents column for MI residents", () => {
    const { presenter: usMiPresenter } = makePresenter({
      activeSystem: "INCARCERATION",
      currentTenantId: "US_MI",
    });
    const { presenter: usCaPresenter } = makePresenter({
      activeSystem: "INCARCERATION",
      currentTenantId: "US_CA",
    });

    expect(usMiPresenter.enabledColumnIds["US_MI_RESIDENT_LOCK"]).toBeTrue();
    expect(
      usMiPresenter.enabledColumnIds["US_MI_RESIDENT_SEG_TYPE"],
    ).toBeTrue();
    expect(
      usCaPresenter.enabledColumnIds["US_MI_RESIDENT_SEG_TYPE"],
    ).toBeFalse();
    expect(
      usCaPresenter.enabledColumnIds["US_MI_RESIDENT_SEG_TYPE"],
    ).toBeFalse();
  });
});
