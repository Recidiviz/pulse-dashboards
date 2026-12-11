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

import type { ModuleUserInfo, TenantId } from "~module-registry";

import { createSlotRegistry } from "./createSlotRegistry";

const { getSlotRegistrations } = createSlotRegistry({
  UserSettings: { adminPanel: { component: () => null } },
  UsTnReclassification: { adminPanel: { component: () => null } },
  Calendar: {},
});

const RECORDS = {
  UserSettings: {
    moduleName: "UserSettings",
    description: "",
    enabledTenants: ["RECIDIVIZ"],
    featureVariants: [],
  },
  UsTnReclassification: {
    moduleName: "UsTnReclassification",
    description: "",
    enabledTenants: ["US_TN"],
    gatingFeatureVariant: "tnReclass",
    featureVariants: [],
  },
  Calendar: {
    moduleName: "Calendar",
    description: "",
    enabledTenants: ["US_TN"],
    featureVariants: [],
  },
};

// Mocks the registry file rather than the barrel so isModuleEnabledForUser sees RECORDS too
vi.mock("../../../module-registry/src/registry", () => ({
  getModuleRegistryRecord: (module: keyof typeof RECORDS) => RECORDS[module],
}));

vi.mock("~trpc-client-utils", () => ({
  getModuleTrpcQuerier: vi.fn(),
}));

function adminPanelModules(
  user: ModuleUserInfo,
  tenantId: TenantId | undefined,
) {
  return getSlotRegistrations(
    "adminPanel",
    { user, tenantId },
    ({ module }) => module,
  );
}

const tnUser: ModuleUserInfo = {
  email: "tn.staff@example.com",
  stateCode: "US_TN",
  routes: {},
  isRecidivizUser: false,
  allowedTenants: ["US_TN"],
  featureVariants: { tnReclass: {} },
};

const recidivizUser: ModuleUserInfo = {
  email: "staff@recidiviz.org",
  stateCode: "RECIDIVIZ",
  routes: {},
  isRecidivizUser: true,
  allowedTenants: ["US_TN", "US_MI"],
  featureVariants: { tnReclass: {} },
};

describe("createSlotRegistry", () => {
  it("includes modules enabled for the current tenant", () => {
    expect(adminPanelModules(tnUser, "US_TN")).toEqual([
      "UsTnReclassification",
    ]);
  });

  it("includes Recidiviz-only modules for Recidiviz users", () => {
    expect(adminPanelModules(recidivizUser, "US_TN")).toEqual([
      "UserSettings",
      "UsTnReclassification",
    ]);
  });

  it("excludes modules not enabled for the current tenant", () => {
    expect(
      adminPanelModules({ ...tnUser, allowedTenants: ["US_MI"] }, "US_MI"),
    ).toEqual([]);
  });

  it("excludes modules when the user may not access the current tenant", () => {
    expect(
      adminPanelModules(
        { ...recidivizUser, allowedTenants: ["US_MI"] },
        "US_TN",
      ),
    ).toEqual(["UserSettings"]);
  });

  it("excludes all tenant modules when no tenant is selected", () => {
    expect(adminPanelModules(tnUser, undefined)).toEqual([]);
  });

  it("excludes modules whose gating feature variant the user lacks", () => {
    expect(
      adminPanelModules({ ...tnUser, featureVariants: {} }, "US_TN"),
    ).toEqual([]);
  });
});
