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

import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { useUsNvApiClient } from "../client";
import { searchResponseFixture } from "../fixtures";
import { ResidentListPage } from "./ResidentListPage";

vi.mock("../client", () => ({ useUsNvApiClient: vi.fn() }));

function serve(searchResidents: () => Promise<unknown>) {
  const client = {
    searchResidents: vi.fn(searchResidents),
    getResident: vi.fn(),
  };
  vi.mocked(useUsNvApiClient).mockReturnValue(
    client as unknown as ReturnType<typeof useUsNvApiClient>,
  );
  return client;
}

function renderPage() {
  return render(
    <MemoryRouter>
      <ResidentListPage />
    </MemoryRouter>,
  );
}

describe("ResidentListPage", () => {
  it("lists each resident's IDs, OSM dates, and regime", async () => {
    const client = serve(() => Promise.resolve(searchResponseFixture));
    renderPage();

    expect(
      await screen.findByRole("link", { name: "Janice Smith" }),
    ).toHaveAttribute("href", "/timeCalculation/fx-nv-001");
    expect(screen.getByText("2403120417")).toBeInTheDocument();
    expect(screen.getByText("Jul 2, 2027")).toBeInTheDocument();
    expect(screen.getAllByText("Current law")).toHaveLength(2);
    expect(
      screen.queryByRole("columnheader", { name: /Imprisonment status/ }),
    ).not.toBeInTheDocument();
    expect(client.searchResidents).toHaveBeenCalledWith({
      query: "",
      sortKey: "NAME",
      sortDirection: "ASC",
      page: 1,
    });
  });

  it("says which dates don't apply, for a safekeeper and a LIFE sentence", async () => {
    serve(() => Promise.resolve(searchResponseFixture));
    renderPage();

    expect(await screen.findAllByText("Not applicable")).toHaveLength(3);
    expect(screen.getByText("Sep 3, 2024")).toBeInTheDocument();
  });

  it("shows the placeholder when the state has no residents", async () => {
    serve(() =>
      Promise.resolve({
        ...searchResponseFixture,
        residents: [],
        totalCount: 0,
      }),
    );
    renderPage();

    expect(await screen.findByText("No residents found.")).toBeInTheDocument();
  });
});
