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

import { getAuthSettings } from "../authConfig";

// AUTH_GATE_ENABLED is read from the build mode when the module loads, so
// each case stubs MODE and loads the module again.
async function loadGateEnabled(mode: string): Promise<boolean> {
  vi.stubEnv("MODE", mode);
  vi.resetModules();
  const { AUTH_GATE_ENABLED } = await import("../authConfig");
  return AUTH_GATE_ENABLED;
}

describe("AUTH_GATE_ENABLED", () => {
  afterEach(() => {
    vi.resetModules();
  });

  it("is off in production, the public site", async () => {
    expect(await loadGateEnabled("production")).toBe(false);
  });

  it("is on in staging, which PR previews also build", async () => {
    expect(await loadGateEnabled("staging")).toBe(true);
  });

  it("is off in local development", async () => {
    expect(await loadGateEnabled("development")).toBe(false);
  });
});

describe("getAuthSettings", () => {
  it("is undefined until the client id is set", () => {
    vi.stubEnv("VITE_US_CO_PUBLIC_CALENDAR_AUTH0_DOMAIN", "login.example.org");
    vi.stubEnv("VITE_US_CO_PUBLIC_CALENDAR_AUTH0_CLIENT_ID", "");

    expect(getAuthSettings()).toBeUndefined();
  });

  it("redirects back to the site's origin and asks for no audience", () => {
    vi.stubEnv("VITE_US_CO_PUBLIC_CALENDAR_AUTH0_DOMAIN", "login.example.org");
    vi.stubEnv("VITE_US_CO_PUBLIC_CALENDAR_AUTH0_CLIENT_ID", "test-client");

    expect(getAuthSettings()).toEqual({
      domain: "login.example.org",
      clientId: "test-client",
      authorizationParams: { redirect_uri: window.location.origin },
    });
  });
});
