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

import { UsAzResidentSearchRequest } from "../types";
import { UsAzOfflineClient } from "./UsAzOfflineClient";

const client = new UsAzOfflineClient();

function search(overrides: Partial<UsAzResidentSearchRequest> = {}) {
  return client.searchResidents({
    query: "",
    sortKey: "NAME",
    sortDirection: "ASC",
    page: 1,
    ...overrides,
  });
}

describe("UsAzOfflineClient", () => {
  it("serves every fixture resident, sorted by surname, on one page", async () => {
    const response = await search();

    expect(response.totalCount).toBe(6);
    expect(response.page).toBe(1);
    expect(response.residents.map((r) => r.fullName.surname)).toEqual([
      "Carrillo",
      "Delgado",
      "Holloway",
      "Reyes",
      "Ruelas",
      "Yazzie",
    ]);
  });

  it("matches a query against the name and ADC number, ignoring case and order", async () => {
    expect((await search({ query: "REYES daniel" })).totalCount).toBe(1);
    expect((await search({ query: "312847" })).totalCount).toBe(1);
    expect((await search({ query: "nobody" })).totalCount).toBe(0);
  });

  it("sorts by earliest release date in both directions", async () => {
    const asc = await search({ sortKey: "EARLIEST_RELEASE_DATE" });
    const desc = await search({
      sortKey: "EARLIEST_RELEASE_DATE",
      sortDirection: "DESC",
    });

    expect(asc.residents[0].earliestRelease.date).toBe("2027-03-01");
    expect(desc.residents[0].earliestRelease.date).toBe("2033-06-22");
  });

  it("serves one resident by pseudonymized ID", async () => {
    const { resident, lastSyncedDate } = await client.getResident("cf3b82e6");

    expect(resident.fullName.surname).toBe("Reyes");
    expect(resident.literacy).toBe("Yes · met 10/21/2026");
    expect(lastSyncedDate).toBe("2026-11-12");
  });

  it("rejects a pseudonymized ID no fixture resident has", async () => {
    await expect(client.getResident("nobody")).rejects.toThrow(
      "No offline resident has the pseudonymized ID [nobody]",
    );
  });
});
