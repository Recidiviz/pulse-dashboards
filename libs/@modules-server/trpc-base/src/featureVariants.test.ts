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

import { activeFeatureVariants } from "./featureVariants";

const { warning } = vi.hoisted(() => ({ warning: vi.fn() }));

vi.mock("~server-setup-plugin", () => ({
  createLogger: () => ({ warning }),
}));

const NOW = new Date("2026-11-23T12:00:00Z");

function fetchFeatureVariants(
  featureVariants: Record<string, unknown> | undefined,
  tenantId = "US_TN",
) {
  return activeFeatureVariants(featureVariants, tenantId, NOW);
}

describe("activeFeatureVariants", () => {
  beforeEach(() => {
    warning.mockReset();
  });

  it("returns no variants when the user has none", () => {
    expect(fetchFeatureVariants(undefined)).toEqual({});
    expect(fetchFeatureVariants({})).toEqual({});
  });

  it("turns empty and 'true' variants", () => {
    expect(fetchFeatureVariants({ empty: {}, legacy: true })).toEqual({
      empty: true,
      legacy: true,
    });
  });

  it.each([undefined, null, false, 0, "", "yes", 1, []])(
    "does not return the fv with the value: %j",
    (value) => {
      expect(fetchFeatureVariants({ fv: value })).toEqual({});
    },
  );

  it("turns a variant on only once its activeDate has passed", () => {
    expect(
      fetchFeatureVariants({
        past: { activeDate: new Date("2026-11-01T00:00:00Z") },
        future: { activeDate: new Date("2027-01-01T00:00:00Z") },
      }),
    ).toEqual({ past: true });
  });

  it("turns a variant on only in its activeTenants", () => {
    const raw = {
      tnAndMi: { activeTenants: ["US_TN", "US_MI"] },
      coOnly: { activeTenants: ["US_CO"] },
      none: { activeTenants: [] },
    };

    expect(fetchFeatureVariants(raw, "US_TN")).toEqual({ tnAndMi: true });
    expect(fetchFeatureVariants(raw, "US_CO")).toEqual({ coOnly: true });
  });

  it("requires both activeDate and activeTenants when both are set", () => {
    const featureVariants = {
      fv: {
        activeDate: new Date("2026-12-01T00:00:00Z"),
        activeTenants: ["US_TN"],
      },
    };

    expect(fetchFeatureVariants(featureVariants)).toEqual({});
    expect(
      activeFeatureVariants(
        featureVariants,
        "US_TN",
        new Date("2026-12-02T00:00:00Z"),
      ),
    ).toEqual({ fv: true });
  });

  it("ignores the variant field and warns with the feature variant's name", () => {
    expect(fetchFeatureVariants({ buttonColor: { variant: "blue" } })).toEqual({
      buttonColor: true,
    });
    expect(warning).toHaveBeenCalledExactlyOnceWith(
      "Feature variant sets the unsupported variant field",
      {
        featureVariantName: "buttonColor",
        featureVariantValue: { variant: "blue" },
      },
    );
  });

  it("does not warn when no variant field is set", () => {
    fetchFeatureVariants({ fv: { activeTenants: ["US_TN"] } });

    expect(warning).not.toHaveBeenCalled();
  });
});
