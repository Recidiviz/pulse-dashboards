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
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { useUsNvApiClient } from "../client";
import { residentDetailFixture } from "../fixtures";
import { UsNvResidentDetail } from "../types";
import { ResidentPage } from "./ResidentPage";

vi.mock("../client", () => ({ useUsNvApiClient: vi.fn() }));

/**
 * Renders the page for fx-nv-001 with a client serving resident, or failing
 * when resident is an Error. The client stays the same across renders, as
 * the real hook's does.
 */
function renderResident(resident: UsNvResidentDetail | Error) {
  const client = {
    searchResidents: vi.fn(),
    getResident: vi.fn(() =>
      resident instanceof Error
        ? Promise.reject(resident)
        : Promise.resolve({ resident, lastSyncedDate: "2026-10-06" }),
    ),
  };
  vi.mocked(useUsNvApiClient).mockReturnValue(
    client as unknown as ReturnType<typeof useUsNvApiClient>,
  );
  render(
    <MemoryRouter initialEntries={["/timeCalculation/fx-nv-001"]}>
      <Routes>
        <Route
          path="/timeCalculation/:pseudonymizedId"
          element={<ResidentPage />}
        />
      </Routes>
    </MemoryRouter>,
  );
  return client;
}

describe("ResidentPage", () => {
  it("loads the resident in the URL and shows the info card", async () => {
    const client = renderResident(residentDetailFixture);

    expect(
      await screen.findByRole("heading", { name: "Janice Smith" }),
    ).toBeInTheDocument();
    expect(client.getResident).toHaveBeenCalledWith("fx-nv-001");
    expect(client.getResident).toHaveBeenCalledTimes(1);
    expect(screen.getByText("NDOC ID 12345")).toBeInTheDocument();
    for (const label of ["Imprisonment status", "Custody", "Facility"]) {
      expect(screen.queryByText(label)).not.toBeInTheDocument();
    }
    expect(
      screen.getByText("OSM data last synced 10/06/2026"),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toEqual([
      screen.getByRole("heading", { name: "Janice Smith" }),
    ]);
    expect(
      screen.getByRole("heading", { level: 2, name: "Sentence Management" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back" })).toHaveAttribute(
      "href",
      "/timeCalculation",
    );
  });

  it("tells the user when the resident cannot be loaded", async () => {
    renderResident(new Error("boom"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This resident could not be loaded.",
    );
  });
});
