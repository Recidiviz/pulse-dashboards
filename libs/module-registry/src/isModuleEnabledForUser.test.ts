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

import { isModuleEnabledForUser } from "./isModuleEnabledForUser";
import type { ModuleName } from "./registry";
import type { ModuleRegistryRecord, ModuleUserInfo } from "./types";

// The module names are stand-ins; the mocked registry gives each the fixture record below
const tnModule = "UsTnReclassification";
const gatedTnModule = "TimeCalculation";
const recidivizModule = "UserSettings";

const fixtureRecords: Partial<
  Record<
    ModuleName,
    Pick<ModuleRegistryRecord, "enabledTenants" | "gatingFeatureVariant">
  >
> = {
  [tnModule]: { enabledTenants: ["US_TN"] },
  [gatedTnModule]: {
    enabledTenants: ["US_TN"],
    gatingFeatureVariant: "tnReclass",
  },
  [recidivizModule]: { enabledTenants: ["RECIDIVIZ"] },
};

vi.mock("./registry", () => ({
  getModuleRegistryRecord: (module: ModuleName) => fixtureRecords[module],
}));

const tnUser = {
  isRecidivizUser: false,
  allowedTenants: ["US_TN"],
  featureVariants: {},
} satisfies Partial<ModuleUserInfo> as ModuleUserInfo;

const recidivizUser = {
  isRecidivizUser: true,
  allowedTenants: ["RECIDIVIZ", "US_TN", "US_MI"],
  featureVariants: {},
} satisfies Partial<ModuleUserInfo> as ModuleUserInfo;

describe("isModuleEnabledForUser", () => {
  it("allows a user in a tenant the module is enabled for", () => {
    expect(isModuleEnabledForUser(tnModule, tnUser, "US_TN")).toBe(true);
  });

  it("rejects a tenant the module is not enabled for", () => {
    expect(
      isModuleEnabledForUser(
        tnModule,
        { ...tnUser, allowedTenants: ["US_MI"] },
        "US_MI",
      ),
    ).toBe(false);
  });

  it("rejects a tenant the user may not act in", () => {
    expect(
      isModuleEnabledForUser(
        tnModule,
        { ...tnUser, allowedTenants: ["US_MI"] },
        "US_TN",
      ),
    ).toBe(false);
  });

  it("rejects a user with no current tenant", () => {
    expect(isModuleEnabledForUser(tnModule, tnUser)).toBe(false);
  });

  it("allows Recidiviz users into Recidiviz-only modules from any tenant", () => {
    expect(
      isModuleEnabledForUser(recidivizModule, recidivizUser, "US_ND"),
    ).toBe(true);
  });

  it("keeps state users out of Recidiviz-only modules", () => {
    expect(isModuleEnabledForUser(recidivizModule, tnUser, "US_TN")).toBe(
      false,
    );
  });

  it("allows Recidiviz users into state modules for states they may view", () => {
    expect(isModuleEnabledForUser(tnModule, recidivizUser, "US_TN")).toBe(true);
  });

  it("rejects users without the gating feature variant", () => {
    expect(isModuleEnabledForUser(gatedTnModule, tnUser, "US_TN")).toBe(false);
    expect(isModuleEnabledForUser(gatedTnModule, recidivizUser, "US_TN")).toBe(
      false,
    );
  });

  it("allows users with the gating feature variant", () => {
    expect(
      isModuleEnabledForUser(
        gatedTnModule,
        { ...tnUser, featureVariants: { tnReclass: {} } },
        "US_TN",
      ),
    ).toBe(true);
  });
});
