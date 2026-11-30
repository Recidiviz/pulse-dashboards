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
import { describe, expect, it, vi } from "vitest";

import { InfoNeededCard } from "../InfoNeededCard";

vi.mock("../../../../../../datastores/IdahoTHStoreContext", () => ({
  useIdahoTHStore: () => ({
    rootStore: { userStore: { user: { role: "staff" } } },
  }),
}));

const REQUEST = "Please send the medication list";

const renderCard = (canReply: boolean) =>
  render(
    <InfoNeededCard
      providerName="Acme Housing"
      openInfoRequest={{
        id: "info-request-1",
        body: REQUEST,
        createdAt: new Date("2026-10-20T00:00:00Z"),
        canReply,
        canEdit: false,
      }}
      onProvideInfo={vi.fn()}
    />,
  );

describe("InfoNeededCard", () => {
  it("offers Provide Info while the CM can reply", () => {
    renderCard(true);

    expect(screen.getByText(REQUEST)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Provide Info" }),
    ).toBeInTheDocument();
  });

  // The server decides: e.g. a closed case still shows the request, unanswerable.
  it("shows the request without Provide Info once the server says no reply", () => {
    renderCard(false);

    expect(screen.getByText(REQUEST)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Provide Info" }),
    ).not.toBeInTheDocument();
  });
});
