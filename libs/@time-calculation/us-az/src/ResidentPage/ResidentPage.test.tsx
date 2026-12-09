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

import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { createUsAzApiClient } from "../client";
import { residentDetailFixture } from "../fixtures";
import { ResidentPage } from "./ResidentPage";

vi.mock("../client", () => ({ createUsAzApiClient: vi.fn() }));

function serve(getResident: (pseudonymizedId: string) => Promise<unknown>) {
  const client = { getResident: vi.fn(getResident) };
  vi.mocked(createUsAzApiClient).mockReturnValue(
    client as unknown as ReturnType<typeof createUsAzApiClient>,
  );
  return client;
}

function renderAt(pseudonymizedId: string) {
  return render(
    <MemoryRouter initialEntries={[`/timeCalculation/${pseudonymizedId}`]}>
      <Routes>
        <Route
          path="/timeCalculation/:pseudonymizedId"
          element={<ResidentPage />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ResidentPage", () => {
  it("loads the resident in the URL and shows the info card", async () => {
    const client = serve(() =>
      Promise.resolve({
        resident: residentDetailFixture,
        lastSyncedDate: "2026-11-12",
      }),
    );

    renderAt("fx-az-001");

    expect(
      await screen.findByRole("heading", { name: "Test Resident" }),
    ).toBeInTheDocument();
    expect(client.getResident).toHaveBeenCalledWith("fx-az-001");
    expect(screen.getByText("ADC 100001")).toBeInTheDocument();
    expect(screen.getByText("ASPC-Test · North unit")).toBeInTheDocument();
    expect(screen.getByText("STP · 12/10/2029")).toBeInTheDocument();
    expect(screen.getAllByText("Tentative").length).toBeGreaterThan(0);
    expect(screen.getByText("Medium · risk level 3")).toBeInTheDocument();
    expect(screen.getByText("Not a violator")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Sentence calculation" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Current sentences" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Recalculation history/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back" })).toHaveAttribute(
      "href",
      "/timeCalculation",
    );
  });

  it("folds the release audit and resident details away until opened", async () => {
    serve(() =>
      Promise.resolve({
        resident: residentDetailFixture,
        lastSyncedDate: "2026-11-12",
      }),
    );
    renderAt("fx-az-001");
    await screen.findByRole("heading", { name: "Test Resident" });

    expect(screen.queryByText("Home plan")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Release audit" }));
    expect(screen.getByText("Home plan")).toBeInTheDocument();

    expect(screen.queryByText("Admission date")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Resident details" }));
    expect(screen.getByText("Admission date")).toBeInTheDocument();
  });

  it("tells the user when the resident cannot be loaded", async () => {
    serve(() => Promise.reject(new Error("boom")));

    renderAt("nobody");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This resident could not be loaded.",
    );
  });
});
