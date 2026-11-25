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

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import {
  paroleFacilitiesFixtureByState,
  paroleResidentsFixtureByState,
} from "~datatypes";

import * as StoreProvider from "../../../../components/StoreProvider";
import useIsMobile from "../../../../hooks/useIsMobile";
import { ParoleOfflineAPIClient } from "../../../../ParoleStore/api/ParoleOfflineAPIClient";
import { ParoleStore } from "../../../../ParoleStore/ParoleStore";
import { RootStore } from "../../../../RootStore";
import { ParoleResidentsView } from "../ParoleResidentsView";

vi.mock("../../../../components/StoreProvider");
vi.mock("../../../../hooks/useIsMobile");

let paroleStore: ParoleStore;

beforeEach(() => {
  // See ParoleDocketView.test.tsx: tested against the offline client's fixtures.
  vi.stubEnv("VITE_IS_OFFLINE", "true");
  vi.mocked(useIsMobile).mockReturnValue({ isMobile: false, isTablet: false });
  // A full RootStore, since the DOC ID cell (PersonId) reads the tenant and
  // analytics stores.
  const rootStore = new RootStore();
  rootStore.tenantStore.currentTenantId = "US_CO";
  paroleStore = rootStore.paroleStore;
  vi.mocked(StoreProvider.useRootStore).mockReturnValue(rootStore);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function renderView() {
  render(
    <MemoryRouter>
      <ParoleResidentsView />
    </MemoryRouter>,
  );
}

describe("ParoleResidentsView", () => {
  it("shows no residents and fetches none until a facility is selected", async () => {
    const residentsSpy = vi.spyOn(
      ParoleOfflineAPIClient.prototype,
      "residentsInFacilities",
    );

    renderView();

    expect(await screen.findByText("All Residents")).toBeInTheDocument();
    expect(
      screen.getByText("Search for facilities above to view their residents."),
    ).toBeInTheDocument();
    expect(screen.queryAllByRole("link")).toEqual([]);
    expect(residentsSpy).not.toHaveBeenCalled();
  });

  it("links each resident of the selected facilities to their case profile", async () => {
    const [facility] = paroleFacilitiesFixtureByState.US_CO;
    paroleStore.setSelectedFacilityIds([facility.facilityId]);

    renderView();

    const links = await screen.findAllByRole("link");
    expect(links.length).toBeGreaterThan(0);
    links.forEach((link) => {
      expect(link.getAttribute("href")).toMatch(/^\/parole\/case\/.+$/);
    });
  });

  it("shows each resident's DOC ID with the same DOC- prefix as the docket", async () => {
    const [facility] = paroleFacilitiesFixtureByState.US_CO;
    paroleStore.setSelectedFacilityIds([facility.facilityId]);

    renderView();

    const docIds = await screen.findAllByText(/^DOC-/);
    expect(docIds.length).toBeGreaterThan(0);
  });

  describe("All facilities", () => {
    const residents = paroleResidentsFixtureByState.US_CO;

    async function openFacilityMenu() {
      await userEvent.click(
        await screen.findByRole("combobox", {
          name: "Search for one or more facilities",
        }),
      );
    }

    async function chooseOption(label: string) {
      await openFacilityMenu();
      await userEvent.click(await screen.findByRole("option", { name: label }));
    }

    function residentNamesInTableOrder() {
      return screen
        .getAllByRole("row")
        .slice(1)
        .map((row) => within(row).getAllByRole("cell")[0].textContent);
    }

    it("is the first option in the facility picker", async () => {
      renderView();

      await openFacilityMenu();

      expect((await screen.findAllByRole("option"))[0]).toHaveTextContent(
        "All facilities",
      );
    });

    it("is not offered when the tenant has no facilities", async () => {
      vi.spyOn(
        ParoleOfflineAPIClient.prototype,
        "facilities",
      ).mockResolvedValue([]);
      renderView();

      await openFacilityMenu();

      expect(await screen.findByText("No options")).toBeInTheDocument();
      expect(
        screen.queryByRole("option", { name: "All facilities" }),
      ).not.toBeInTheDocument();
    });

    it("lists the residents of every facility, sorted by name", async () => {
      renderView();

      await chooseOption("All facilities");

      expect(
        await screen.findByText(
          `Showing ${residents.length} of ${residents.length} residents`,
        ),
      ).toBeInTheDocument();
      paroleFacilitiesFixtureByState.US_CO.forEach((facility) => {
        expect(screen.getAllByText(facility.name).length).toBeGreaterThan(0);
      });
      const names = residentNamesInTableOrder();
      expect(names).toEqual(
        residents
          .map((r) => r.individualName)
          // Compares like the table's "text" sorting: lowercased, by code unit.
          .sort((a, b) => {
            const [lowerA, lowerB] = [a.toLowerCase(), b.toLowerCase()];
            if (lowerA === lowerB) return 0;
            return lowerA < lowerB ? -1 : 1;
          }),
      );
    });

    it("is replaced by a facility picked after it", async () => {
      const [facility] = paroleFacilitiesFixtureByState.US_CO;
      const facilityResidents = residents.filter(
        (r) => r.facilityId === facility.facilityId,
      );
      renderView();
      await chooseOption("All facilities");
      await screen.findByText(/^Showing/);

      await chooseOption(facility.name);

      expect(
        await screen.findByText(
          `Showing ${facilityResidents.length} of ${facilityResidents.length} residents`,
        ),
      ).toBeInTheDocument();
      expect(screen.queryByText("All facilities")).not.toBeInTheDocument();
      // One for the picker's chip, one per row's Facility cell.
      expect(screen.getAllByText(facility.name)).toHaveLength(
        facilityResidents.length + 1,
      );
    });

    it("is removed by Clear all", async () => {
      renderView();
      await chooseOption("All facilities");
      await screen.findByText(/^Showing/);

      await userEvent.click(screen.getByText("Clear all"));

      expect(
        await screen.findByText(
          "Search for facilities above to view their residents.",
        ),
      ).toBeInTheDocument();
      expect(screen.queryByText("All facilities")).not.toBeInTheDocument();
    });
  });
});
