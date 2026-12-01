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
  createInMemoryResidentSource,
  matchesQuery,
} from "./inMemoryResidentSource";
import type { ResidentSearchRequest } from "./residents.schema";

// All residents here are synthetic.
type TestResident = {
  pseudonymizedId: string;
  givenNames: string;
  surname: string;
  stateId: string;
  releaseDate: string | null;
};

const residents: TestResident[] = [
  {
    pseudonymizedId: "p-1",
    givenNames: "Ada",
    surname: "Okafor",
    stateId: "1048213",
    releaseDate: "2031-02-01",
  },
  {
    pseudonymizedId: "p-2",
    givenNames: "Ben",
    surname: "Alvarez",
    stateId: "98877",
    releaseDate: null,
  },
  {
    pseudonymizedId: "p-3",
    givenNames: "Cora",
    surname: "Alvarez",
    stateId: "12-345",
    releaseDate: "2029-07-16",
  },
];

type SortKey = "NAME" | "STATE_ID" | "RELEASE_DATE";

const source = createInMemoryResidentSource<
  SortKey,
  { pseudonymizedId: string; name: string },
  TestResident
>({
  residents,
  lastSyncedDate: "2026-11-12",
  toSummary: (r) => ({
    pseudonymizedId: r.pseudonymizedId,
    name: `${r.givenNames} ${r.surname}`,
  }),
  searchableFields: (r) => [`${r.givenNames} ${r.surname}`, r.stateId],
  sortValue: (r, key) => {
    switch (key) {
      case "NAME":
        return `${r.surname} ${r.givenNames}`;
      case "STATE_ID":
        return Number(r.stateId.replace(/\D/g, ""));
      case "RELEASE_DATE":
        return r.releaseDate;
    }
  },
});

function search(overrides: Partial<ResidentSearchRequest<SortKey>> = {}) {
  return source.searchResidents({
    query: "",
    sortKey: "NAME",
    sortDirection: "ASC",
    page: 1,
    ...overrides,
  });
}

async function namesOf(overrides: Partial<ResidentSearchRequest<SortKey>>) {
  return (await search(overrides)).residents.map((r) => r.name);
}

describe("matchesQuery", () => {
  it.each([
    ["", true],
    ["alvarez cora", true],
    ["CORA", true],
    ["12345", true],
    ["12-345", true],
    ["cora 98877", false],
    ["nobody", false],
  ])("matches %j against Cora Alvarez: %s", (query, expected) => {
    expect(matchesQuery(["Cora Alvarez", "12-345"], query)).toBe(expected);
  });

  it.each([
    ["C-23-381", "C-23-381", true],
    ["c23381", "C-23-381", true],
    ["C-381-23", "C-23-381", false],
    ["C-23-381", "23381", false],
  ])("matches the ID query %j whole against %j: %s", (query, id, expected) => {
    expect(matchesQuery(["Carl Doe", id], query)).toBe(expected);
  });

  it.each([
    ["jose", true],
    ["JOSÉ", true],
    ["ruíz", true],
    ["josh", false],
  ])("matches %j against José Ruiz ignoring accents: %s", (query, expected) => {
    expect(matchesQuery(["José Ruiz"], query)).toBe(expected);
  });
});

describe("createInMemoryResidentSource", () => {
  it("serves every resident by name with the page and sync date", async () => {
    expect(await search()).toEqual({
      residents: [
        { pseudonymizedId: "p-2", name: "Ben Alvarez" },
        { pseudonymizedId: "p-3", name: "Cora Alvarez" },
        { pseudonymizedId: "p-1", name: "Ada Okafor" },
      ],
      totalCount: 3,
      page: 1,
      pageSize: 10,
      lastSyncedDate: "2026-11-12",
    });
  });

  it("filters by the query before counting", async () => {
    const response = await search({ query: "alvarez" });

    expect(response.totalCount).toBe(2);
  });

  it("sorts numbers as numbers in both directions", async () => {
    expect(await namesOf({ sortKey: "STATE_ID" })).toEqual([
      "Cora Alvarez",
      "Ben Alvarez",
      "Ada Okafor",
    ]);
    expect(
      await namesOf({ sortKey: "STATE_ID", sortDirection: "DESC" }),
    ).toEqual(["Ada Okafor", "Ben Alvarez", "Cora Alvarez"]);
  });

  it("puts residents without a value last whichever way the sort runs", async () => {
    expect(await namesOf({ sortKey: "RELEASE_DATE" })).toEqual([
      "Cora Alvarez",
      "Ada Okafor",
      "Ben Alvarez",
    ]);
    expect(
      await namesOf({ sortKey: "RELEASE_DATE", sortDirection: "DESC" }),
    ).toEqual(["Ada Okafor", "Cora Alvarez", "Ben Alvarez"]);
  });

  it("serves an empty page past the last one", async () => {
    const response = await search({ page: 2 });

    expect(response.residents).toEqual([]);
    expect(response.totalCount).toBe(3);
  });

  it("gets one resident with the sync date, or undefined", async () => {
    expect(await source.getResident("p-3")).toEqual({
      resident: residents[2],
      lastSyncedDate: "2026-11-12",
    });
    expect(await source.getResident("p-404")).toBeUndefined();
  });
});
