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

describe("ResidentListPage", () => {
  it("lists each resident's name and ADC number", async () => {
    serve(() => Promise.resolve(searchResponseFixture));
    render(<ResidentListPage host={host} />);

    expect(
      await screen.findByText("Test Resident · 100001"),
    ).toBeInTheDocument();
    expect(screen.getByText("Other Person · 100002")).toBeInTheDocument();
  });

  it("says when there are no residents", async () => {
    serve(() =>
      Promise.resolve({
        ...searchResponseFixture,
        residents: [],
        totalCount: 0,
      }),
    );
    render(<ResidentListPage host={host} />);

    expect(await screen.findByText("No residents yet.")).toBeInTheDocument();
  });

  it("tells the user when the list cannot be loaded", async () => {
    serve(() => Promise.reject(new Error("boom")));
    render(<ResidentListPage host={host} />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The resident list could not be loaded.",
    );
  });
});
