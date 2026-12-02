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

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { ResidentList } from "./ResidentList";
import { ResidentListPresenter } from "./ResidentListPresenter";
import type { ResidentColumn, ResidentSearchResponse } from "./types";

type SortKey = "NAME" | "RELEASE_DATE";
type Summary = { pseudonymizedId: string; name: string; releaseDate: string };

// Synthetic residents.
const response: ResidentSearchResponse<Summary> = {
  residents: [
    { pseudonymizedId: "p-1", name: "Ada Okafor", releaseDate: "2031-02-01" },
    { pseudonymizedId: "p-2", name: "Ben Alvarez", releaseDate: "2029-07-16" },
  ],
  totalCount: 2,
  page: 1,
  pageSize: 10,
  lastSyncedDate: "2026-11-12",
};

const COLUMNS: ResidentColumn<SortKey, Summary>[] = [
  { header: "Name", sortKey: "NAME", value: (r) => r.name },
  { header: "Release", sortKey: "RELEASE_DATE", value: (r) => r.releaseDate },
  { header: "ID", value: (r) => r.pseudonymizedId },
];

function renderList(searchResidents: () => Promise<unknown>) {
  const client = { searchResidents: vi.fn(searchResidents) };
  const presenter = new ResidentListPresenter<SortKey, Summary>(
    client as never,
    "NAME",
  );
  const { container } = render(
    <MemoryRouter initialEntries={["/timeCalculation"]}>
      <Routes>
        <Route
          path="/timeCalculation"
          element={
            <ResidentList
              presenter={presenter}
              title="Time Comp"
              subheading="Find a resident."
              searchLabel="Search by name"
              columns={COLUMNS}
            />
          }
        />
        <Route path="/timeCalculation/:id" element={<p>Resident page</p>} />
      </Routes>
    </MemoryRouter>,
  );
  return { client, container };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("ResidentList", () => {
  it("loads the first page once, without a search from the empty box", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { client } = renderList(() => Promise.resolve(response));

    expect(await screen.findByText("Ada Okafor")).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(client.searchResidents).toHaveBeenCalledTimes(1);
  });

  it("searches once the user pauses typing", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { client } = renderList(() => Promise.resolve(response));
    await screen.findByText("Ada Okafor");

    fireEvent.change(
      screen.getByRole("searchbox", { name: "Search by name" }),
      {
        target: { value: "okafor" },
      },
    );
    await act(() => vi.advanceTimersByTimeAsync(300));

    expect(client.searchResidents).toHaveBeenLastCalledWith(
      expect.objectContaining({ query: "okafor", page: 1 }),
    );
  });

  it("sorts from a header button and marks the sorted column", async () => {
    const { client } = renderList(() => Promise.resolve(response));
    await screen.findByText("Ada Okafor");

    fireEvent.click(screen.getByRole("button", { name: "Release" }));

    expect(client.searchResidents).toHaveBeenLastCalledWith(
      expect.objectContaining({
        sortKey: "RELEASE_DATE",
        sortDirection: "ASC",
      }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("columnheader", { name: "Release" }),
      ).toHaveAttribute("aria-sort", "ascending"),
    );
    expect(
      screen.queryByRole("button", { name: "ID" }),
    ).not.toBeInTheDocument();
  });

  it("sorts a column from the keyboard", async () => {
    const { client } = renderList(() => Promise.resolve(response));
    await screen.findByText("Ada Okafor");

    screen.getByRole("button", { name: "Release" }).focus();
    await act(() => userEvent.keyboard("{Enter}"));

    expect(client.searchResidents).toHaveBeenLastCalledWith(
      expect.objectContaining({ sortKey: "RELEASE_DATE" }),
    );
  });

  it("has a page heading and no axe violations once the list is in", async () => {
    const { container } = renderList(() => Promise.resolve(response));
    await screen.findByText("Ada Okafor");

    expect(
      screen.getByRole("heading", { level: 1, name: "Time Comp" }),
    ).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("links the name and opens the resident's page from anywhere in the row", async () => {
    renderList(() => Promise.resolve(response));

    expect(
      await screen.findByRole("link", { name: "Ben Alvarez" }),
    ).toHaveAttribute("href", "/timeCalculation/p-2");

    fireEvent.click(screen.getByText("2029-07-16"));
    expect(await screen.findByText("Resident page")).toBeInTheDocument();
  });

  it("says when a search matches no one", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { client } = renderList(() => Promise.resolve(response));
    await screen.findByText("Ada Okafor");
    client.searchResidents.mockResolvedValue({
      ...response,
      residents: [],
      totalCount: 0,
    });

    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "nobody" },
    });
    await act(() => vi.advanceTimersByTimeAsync(300));

    expect(
      await screen.findByText("No residents match “nobody”."),
    ).toBeInTheDocument();
  });

  it("says when the state has no residents", async () => {
    renderList(() =>
      Promise.resolve({ ...response, residents: [], totalCount: 0 }),
    );

    expect(await screen.findByText("No residents found.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("tells the user when the list cannot be loaded", async () => {
    renderList(() => Promise.reject(new Error("boom")));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The resident list could not be loaded.",
    );
  });
});
