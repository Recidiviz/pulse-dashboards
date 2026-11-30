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
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { MemoryRouter } from "react-router-dom";

import { TimeCalculationHost } from "~time-calculation";

import { createUsAzApiClient } from "../client";
import { searchResponseFixture } from "../fixtures";
import { ResidentListPage } from "./ResidentListPage";

vi.mock("../client", () => ({ createUsAzApiClient: vi.fn() }));

const host: TimeCalculationHost = {
  currentTenantId: "US_AZ",
  userStore: { getToken: () => Promise.resolve("token") },
};

function serve(searchResidents: () => Promise<unknown>) {
  vi.mocked(createUsAzApiClient).mockReturnValue({
    searchResidents,
  } as unknown as ReturnType<typeof createUsAzApiClient>);
}

function renderPage() {
  return render(
    <MemoryRouter>
      <ResidentListPage host={host} />
    </MemoryRouter>,
  );
}

describe("ResidentListPage", () => {
  it("lists each resident's name, ADC number, release, and status", async () => {
    serve(() => Promise.resolve(searchResponseFixture));
    renderPage();

    expect(await screen.findByText("Test Resident")).toBeInTheDocument();
    expect(screen.getByText("100001")).toBeInTheDocument();
    expect(screen.getByText("STP · 12/10/2029")).toBeInTheDocument();
    expect(screen.getByText("Projected release")).toBeInTheDocument();
  });

  it("has a page heading and no axe violations once the list is in", async () => {
    serve(() => Promise.resolve(searchResponseFixture));
    const { container } = renderPage();
    await screen.findByText("Test Resident");

    expect(
      screen.getByRole("heading", { level: 1, name: "Time Computation" }),
    ).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("sorts a column from the keyboard", async () => {
    const searchResidents = vi.fn(() => Promise.resolve(searchResponseFixture));
    serve(searchResidents);
    renderPage();
    await screen.findByText("Test Resident");

    screen.getByRole("button", { name: "ADC number" }).focus();
    await userEvent.keyboard("{Enter}");

    expect(searchResidents).toHaveBeenLastCalledWith(
      expect.objectContaining({ sortKey: "ADC_NUMBER" }),
    );
  });

  it("links each row to the resident's page by pseudonymized ID", async () => {
    serve(() => Promise.resolve(searchResponseFixture));
    renderPage();

    const row = (await screen.findByText("Test Resident")).closest("a");
    expect(row).toHaveAttribute("href", "/timeCalculation/fx-az-001");
  });

  it("says when nothing matches a search", async () => {
    serve(() =>
      Promise.resolve({
        ...searchResponseFixture,
        residents: [],
        totalCount: 0,
      }),
    );
    renderPage();

    expect(await screen.findByText("No residents yet.")).toBeInTheDocument();
  });

  it("tells the user when the list cannot be loaded", async () => {
    serve(() => Promise.reject(new Error("boom")));
    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The resident list could not be loaded.",
    );
  });
});
