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

import { render, renderHook, screen } from "@testing-library/react";
import React from "react";
import { expectTypeOf } from "vitest";

import type { ModuleUserInfo, TenantId } from "~module-registry";

import { createSlotRegistry } from "./createSlotRegistry";
import type { AdminPanelSlotSpec } from "./slots/adminPanel";
import type { ModuleHostContext } from "./types";

let hostContext: ModuleHostContext;

const { useSlotRegistrations } = createSlotRegistry(
  {
    UserSettings: {
      adminPanel: {
        title: "User Settings",
        Component: ({ user }) => React.createElement("p", null, user.email),
      },
    },
    UsTnReclassification: {
      adminPanel: {
        title: ({ tenantId }) => `Reclassification for ${tenantId}`,
        Component: () => null,
      },
    },
    Calendar: {},
  },
  { useHostContext: () => hostContext },
);

expectTypeOf<
  ReturnType<typeof useSlotRegistrations<"adminPanel">>[number]
>().toEqualTypeOf<
  {
    module: "UserSettings" | "UsTnReclassification" | "Calendar";
  } & AdminPanelSlotSpec
>();

createSlotRegistry(
  {
    UserSettings: {
      adminPanel: {
        title: "User Settings",
        // @ts-expect-error a capitalized slot key must hold a component
        Component: "not a component",
      },
    },
  },
  { useHostContext: () => hostContext },
);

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

function adminPanels(user: ModuleUserInfo, tenantId: TenantId | undefined) {
  hostContext = { user, tenantId };
  return renderHook(() => useSlotRegistrations("adminPanel")).result.current;
}

function adminPanelModules(
  user: ModuleUserInfo,
  tenantId: TenantId | undefined,
) {
  return adminPanels(user, tenantId).map(({ module }) => module);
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

  it("resolves fields that a module computes from its context", () => {
    expect(
      adminPanels(recidivizUser, "US_TN").map(({ title }) => title),
    ).toEqual(["User Settings", "Reclassification for US_TN"]);
  });

  it("renders components with their module context", () => {
    const [{ Component }] = adminPanels(recidivizUser, "US_TN");
    render(React.createElement(Component));
    expect(screen.getByText("staff@recidiviz.org")).toBeDefined();
  });

  it("returns the same component across renders", () => {
    const first = adminPanels(recidivizUser, "US_TN")[0].Component;
    expect(adminPanels(recidivizUser, "US_TN")[0].Component).toBe(first);
  });

  it("keeps the module context when host props share its keys", () => {
    const [{ Component }] = adminPanels(recidivizUser, "US_TN");
    const hostProps = { user: { email: "host@example.com" } };
    // The spec gives Component no props, so the cast stands in for a host that passes them anyway
    const Untyped = Component as React.ComponentType<typeof hostProps>;
    render(React.createElement(Untyped, hostProps));
    expect(screen.getByText("staff@recidiviz.org")).toBeDefined();
  });
});
