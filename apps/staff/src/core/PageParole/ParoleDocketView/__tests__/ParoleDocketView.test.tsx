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
import { MemoryRouter } from "react-router-dom";

import { paroleHearingsFixtureByState } from "~datatypes";

import * as StoreProvider from "../../../../components/StoreProvider";
import useIsMobile from "../../../../hooks/useIsMobile";
import { ParoleStore } from "../../../../ParoleStore/ParoleStore";
import { ParoleDocketPresenter } from "../../../../ParoleStore/presenters/ParoleDocketPresenter";
import { RootStore } from "../../../../RootStore";
import { formatDateToISO } from "../../../../utils";
import { ParoleDocketView } from "../ParoleDocketView";

vi.mock("../../../../components/StoreProvider");
vi.mock("../../../../hooks/useIsMobile");

const useRootStoreMock = vi.mocked(StoreProvider.useRootStore);

function mockCurrentTenant(tenantId: "US_CO" | "US_ID") {
  const rootStore = new RootStore();
  rootStore.tenantStore.currentTenantId = tenantId;
  useRootStoreMock.mockReturnValue({
    paroleStore: new ParoleStore(rootStore),
  } as never);
}

beforeEach(() => {
  // This view is tested against ParoleOfflineAPIClient's fixture data, and
  // the tenants it mocks below are real-data tenants now. Force offline mode
  // so ParoleStore keeps handing out the fixture client (see
  // ParoleAPIClient.ts).
  vi.stubEnv("VITE_IS_OFFLINE", "true");
  vi.mocked(useIsMobile).mockReturnValue({ isMobile: false, isTablet: false });
  mockCurrentTenant("US_CO");
});

describe("ParoleDocketView row links", () => {
  it("links each row to that individual's case profile by DOC ID", async () => {
    render(
      <MemoryRouter>
        <ParoleDocketView />
      </MemoryRouter>,
    );

    const links = await screen.findAllByRole("link");
    expect(links.length).toBeGreaterThan(0);
    links.forEach((link) => {
      expect(link.getAttribute("href")).toMatch(/^\/parole\/case\/.+$/);
    });
  });
});

describe("ParoleDocketView docket subheading and search", () => {
  it("shows the subheading and search input for a tenant that configures them", async () => {
    mockCurrentTenant("US_CO");
    render(
      <MemoryRouter>
        <ParoleDocketView />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Two Week Outlook")).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText("Search by name or DOC ID"),
    ).toBeInTheDocument();
  });

  it("hides the subheading for a tenant that doesn't configure one", async () => {
    mockCurrentTenant("US_ID");
    render(
      <MemoryRouter>
        <ParoleDocketView />
      </MemoryRouter>,
    );

    await screen.findAllByRole("link");
    expect(screen.queryByText("Two Week Outlook")).not.toBeInTheDocument();
  });

  it("names the id in the search box with the tenant's own column header", async () => {
    mockCurrentTenant("US_ID");
    render(
      <MemoryRouter>
        <ParoleDocketView />
      </MemoryRouter>,
    );

    expect(
      await screen.findByPlaceholderText("Search by name or IDOC ID"),
    ).toBeInTheDocument();
  });
});

describe("ParoleDocketView columns", () => {
  it("heads the docket with Idaho's own id label and a month-only hearing column", async () => {
    mockCurrentTenant("US_ID");
    render(
      <MemoryRouter>
        <ParoleDocketView />
      </MemoryRouter>,
    );

    // The docket hydrates asynchronously, so wait for its rows once here
    // rather than in whichever assertion happens to come first.
    await screen.findAllByRole("link");

    expect(screen.getByText("IDOC ID")).toBeInTheDocument();
    expect(screen.getByText("Hearing Month")).toBeInTheDocument();
    expect(screen.queryByText("Hearing Date")).not.toBeInTheDocument();
    // A month-precision cell names the month alone -- no "June 2026", and
    // no "June 1, 2026".
    expect(screen.queryByText(/^\w+ \d{4}$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^\w+ \d{1,2}, \d{4}$/)).not.toBeInTheDocument();
  });

  it("keeps the generic id label and a dated hearing column elsewhere", async () => {
    render(
      <MemoryRouter>
        <ParoleDocketView />
      </MemoryRouter>,
    );

    await screen.findAllByRole("link");

    expect(screen.getByText("DOC ID")).toBeInTheDocument();
    expect(screen.getByText("Hearing Date")).toBeInTheDocument();
    expect(screen.queryByText("Hearing Month")).not.toBeInTheDocument();
  });
});

describe("ParoleDocketView hearing count summary", () => {
  it("shows the summary when pagination is off", async () => {
    const paginationSpy = vi
      .spyOn(ParoleDocketPresenter.prototype, "docketPaginationEnabled", "get")
      .mockReturnValue(false);
    render(
      <MemoryRouter>
        <ParoleDocketView />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/upcoming hearings$/)).toBeInTheDocument();
    paginationSpy.mockRestore();
  });

  it.each(["US_CO", "US_ID"] as const)(
    "drops the summary for %s, whose pagination counter replaces it",
    async (tenantId) => {
      mockCurrentTenant(tenantId);
      render(
        <MemoryRouter>
          <ParoleDocketView />
        </MemoryRouter>,
      );

      await screen.findAllByRole("link");
      expect(screen.queryByText(/upcoming hearings$/)).not.toBeInTheDocument();
    },
  );
});

describe("ParoleDocketView PHI report status", () => {
  it("shows each resident's report status as a badge in the Status column", async () => {
    const rootStore = new RootStore();
    rootStore.tenantStore.currentTenantId = "US_ID";
    const paroleStore = new ParoleStore(rootStore);
    // ParoleDocketPresenter's tests cover who sees the Status column.
    const columnsSpy = vi
      .spyOn(ParoleDocketPresenter.prototype, "docketColumns", "get")
      .mockReturnValue(paroleStore.config.docketConfig.columns);
    // The soonest hearing sorts onto the first page.
    const [soonest] = [...paroleHearingsFixtureByState.US_ID]
      .filter((hearing) => hearing.hearingDate >= formatDateToISO(new Date()))
      .sort((a, b) => a.hearingDate.localeCompare(b.hearingDate));
    vi.spyOn(
      rootStore.firestoreStore,
      "getParoleBoardReportsForResidents",
    ).mockResolvedValue(
      new Map([
        [
          `us_id_${soonest.displayId}`,
          {
            stateCode: "US_ID",
            activeReportId: "report1",
            latestReport: {
              reportId: "report1",
              status: "IN_PROGRESS",
              hearingDate: soonest.hearingDate,
            },
          },
        ],
      ]),
    );
    useRootStoreMock.mockReturnValue({ paroleStore } as never);

    render(
      <MemoryRouter>
        <ParoleDocketView />
      </MemoryRouter>,
    );
    await screen.findAllByRole("link");

    const table = within(screen.getByRole("table"));
    expect(
      table.getByRole("columnheader", { name: /^Status/ }),
    ).toBeInTheDocument();
    expect(table.getByText("In Progress")).toBeInTheDocument();
    expect(table.getAllByText("Not Yet Started").length).toBeGreaterThan(0);
    columnsSpy.mockRestore();
  });

  it("leaves the Status column out for users who don't read statuses", async () => {
    mockCurrentTenant("US_ID");
    render(
      <MemoryRouter>
        <ParoleDocketView />
      </MemoryRouter>,
    );
    await screen.findAllByRole("link");

    expect(
      screen.queryByRole("columnheader", { name: /^Status/ }),
    ).not.toBeInTheDocument();
  });
});
