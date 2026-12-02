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

import { ResidentListPresenter } from "./ResidentListPresenter";
import type { ResidentSearchClient, ResidentSearchResponse } from "./types";

type SortKey = "NAME" | "RELEASE_DATE";
type Summary = { pseudonymizedId: string; name: string };

// Synthetic residents.
const searchResponseFixture: ResidentSearchResponse<Summary> = {
  residents: [
    { pseudonymizedId: "p-1", name: "Ada Okafor" },
    { pseudonymizedId: "p-2", name: "Ben Alvarez" },
  ],
  totalCount: 2,
  page: 1,
  pageSize: 10,
  lastSyncedDate: "2026-11-12",
};

function presenterWith(client: ResidentSearchClient<SortKey, Summary>) {
  return new ResidentListPresenter(client, "NAME");
}

describe("ResidentListPresenter", () => {
  it("starts unhydrated and hydrates with the first page", async () => {
    const searchResidents = vi.fn().mockResolvedValue(searchResponseFixture);
    const presenter = presenterWith({ searchResidents });

    expect(presenter.hydrationState).toEqual({ status: "needs hydration" });

    await presenter.hydrate();

    expect(presenter.hydrationState).toEqual({ status: "hydrated" });
    expect(searchResidents).toHaveBeenCalledWith({
      query: "",
      sortKey: "NAME",
      sortDirection: "ASC",
      page: 1,
    });
    expect(presenter.response?.residents).toHaveLength(2);
  });

  it("resets to page one when the query changes", async () => {
    const searchResidents = vi.fn().mockResolvedValue(searchResponseFixture);
    const presenter = presenterWith({ searchResidents });
    presenter.setPage(3);
    presenter.setQuery("  rey ");
    await vi.waitFor(() => expect(searchResidents).toHaveBeenCalledTimes(2));

    expect(presenter.request).toEqual({
      query: "rey",
      sortKey: "NAME",
      sortDirection: "ASC",
      page: 1,
    });
  });

  it("flips the direction when sorting by the same key twice", async () => {
    const searchResidents = vi.fn().mockResolvedValue(searchResponseFixture);
    const presenter = presenterWith({ searchResidents });

    presenter.sortBy("RELEASE_DATE");
    expect(presenter.request.sortDirection).toBe("ASC");
    presenter.sortBy("RELEASE_DATE");
    expect(presenter.request.sortDirection).toBe("DESC");
    presenter.sortBy("NAME");
    expect(presenter.request).toMatchObject({
      sortKey: "NAME",
      sortDirection: "ASC",
    });
  });

  it("keeps only the latest request's results", async () => {
    let resolveFirst: (value: unknown) => void = () => undefined;
    const searchResidents = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockResolvedValueOnce({ ...searchResponseFixture, totalCount: 1 });
    const presenter = presenterWith({ searchResidents });

    presenter.setQuery("a");
    presenter.setQuery("ab");
    await vi.waitFor(() => expect(presenter.response?.totalCount).toBe(1));
    resolveFirst({ ...searchResponseFixture, totalCount: 99 });
    await Promise.resolve();

    expect(presenter.response?.totalCount).toBe(1);
  });

  it("reports a failed request", async () => {
    const presenter = presenterWith({
      searchResidents: vi.fn().mockRejectedValue(new Error("boom")),
    });

    await presenter.hydrate();

    expect(presenter.hydrationState).toMatchObject({ status: "failed" });
  });

  it("counts pages from the total and page size", async () => {
    const presenter = presenterWith({
      searchResidents: vi
        .fn()
        .mockResolvedValue({ ...searchResponseFixture, totalCount: 23 }),
    });

    await presenter.hydrate();

    expect(presenter.pageCount).toBe(3);
  });

  it("distinguishes between a search with no results and there being no residents in the data", async () => {
    const searchResidents = vi.fn().mockResolvedValue({
      ...searchResponseFixture,
      residents: [],
      totalCount: 0,
    });
    const presenter = presenterWith({ searchResidents });

    await presenter.hydrate();
    expect(presenter.hasNoResidents).toBe(true);

    presenter.setQuery("okafor");
    await vi.waitFor(() => expect(presenter.responseQuery).toBe("okafor"));
    expect(presenter.hasNoResidents).toBe(false);
  });

  it("keeps naming the search that found no one until a cleared search loads", async () => {
    const noMatches = {
      ...searchResponseFixture,
      residents: [],
      totalCount: 0,
    };
    let resolveCleared: (response: typeof searchResponseFixture) => void = () =>
      undefined;
    const searchResidents = vi
      .fn()
      .mockResolvedValueOnce(searchResponseFixture)
      .mockResolvedValueOnce(noMatches)
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveCleared = resolve;
        }),
      );
    const presenter = presenterWith({ searchResidents });
    await presenter.hydrate();
    presenter.setQuery("nobody");
    await vi.waitFor(() => expect(presenter.responseQuery).toBe("nobody"));

    presenter.setQuery("");

    expect(presenter.hasNoResidents).toBe(false);
    expect(presenter.responseQuery).toBe("nobody");

    resolveCleared(searchResponseFixture);
    await vi.waitFor(() => expect(presenter.responseQuery).toBe(""));
    expect(presenter.response?.residents).toHaveLength(2);
  });
});
