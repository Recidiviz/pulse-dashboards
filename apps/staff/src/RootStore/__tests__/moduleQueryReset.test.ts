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

import { queryClient } from "../../reactQuery/client";
import { RootStore } from "..";

const classificationKey = [
  ["Classification"],
  ["listForResident"],
  { input: { personExternalId: "000001" }, type: "query" },
];
const otherKey = [["UserSettings"], ["get"], { type: "query" }];

describe("module query reset", () => {
  let rootStore: RootStore;

  beforeEach(() => {
    queryClient.clear();
    rootStore = new RootStore();
    rootStore.tenantStore.currentTenantId = "US_MI";
    queryClient.setQueryData(classificationKey, []);
    queryClient.setQueryData(otherKey, {});
  });

  it("keeps Classification queries while the tenant and user are unchanged", () => {
    expect(queryClient.getQueryData(classificationKey)).toEqual([]);
  });

  it("removes Classification queries when the tenant changes", () => {
    rootStore.tenantStore.currentTenantId = "US_TN";

    expect(queryClient.getQueryData(classificationKey)).toBeUndefined();
    expect(queryClient.getQueryData(otherKey)).toEqual({});
  });

  it("removes Classification queries when the user changes", () => {
    rootStore.userStore.user = { email: "user@example.com" };

    expect(queryClient.getQueryData(classificationKey)).toBeUndefined();
    expect(queryClient.getQueryData(otherKey)).toEqual({});
  });
});
