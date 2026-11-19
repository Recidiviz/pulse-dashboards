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

import { type Auth0Client, createAuth0Client } from "@auth0/auth0-spa-js";

import {
  authorize,
  NOT_ALLOWED_MESSAGE,
  NOT_CONFIGURED_MESSAGE,
} from "../authorize";

vi.mock("@auth0/auth0-spa-js", () => ({ createAuth0Client: vi.fn() }));

const NAMESPACE = "https://example.org/";
const SETTINGS = { domain: "login.example.org", clientId: "test-client" };

function fakeAuth0({
  authenticated = true,
  stateCode = "RECIDIVIZ",
  targetUrl,
}: {
  authenticated?: boolean;
  stateCode?: string;
  targetUrl?: string;
} = {}) {
  const auth0 = {
    handleRedirectCallback: vi.fn().mockResolvedValue({
      appState: targetUrl ? { targetUrl } : undefined,
    }),
    isAuthenticated: vi.fn().mockResolvedValue(authenticated),
    getUser: vi.fn().mockResolvedValue({
      [`${NAMESPACE}app_metadata`]: { stateCode },
    }),
    loginWithRedirect: vi.fn().mockResolvedValue(undefined),
  };
  vi.mocked(createAuth0Client).mockResolvedValue(
    auth0 as unknown as Auth0Client,
  );
  return auth0;
}

beforeEach(() => {
  vi.stubEnv("VITE_US_CO_PUBLIC_CALENDAR_AUTH0_METADATA_NAMESPACE", NAMESPACE);
  window.history.replaceState({}, "", "/2026-11");
});

describe("authorize", () => {
  it("says sign-in isn't set up without settings", async () => {
    expect(await authorize(undefined)).toEqual({
      status: "denied",
      message: NOT_CONFIGURED_MESSAGE,
    });
    expect(createAuth0Client).not.toHaveBeenCalled();
  });

  it("sends a signed-out visitor to Auth0, to come back to this address", async () => {
    const auth0 = fakeAuth0({ authenticated: false });

    expect(await authorize(SETTINGS)).toEqual({ status: "checking" });
    expect(auth0.loginWithRedirect).toHaveBeenCalledWith({
      appState: { targetUrl: `${window.location.origin}/2026-11` },
    });
  });

  it.each(["RECIDIVIZ", "US_CO", "us_co"])(
    "allows a %s user",
    async (stateCode) => {
      fakeAuth0({ stateCode });

      expect(await authorize(SETTINGS)).toEqual({ status: "allowed" });
    },
  );

  it("turns away a user from another state", async () => {
    fakeAuth0({ stateCode: "US_NY" });

    expect(await authorize(SETTINGS)).toEqual({
      status: "denied",
      message: NOT_ALLOWED_MESSAGE,
    });
  });

  it("turns away a user whose token has no app_metadata under the namespace", async () => {
    const auth0 = fakeAuth0();
    auth0.getUser.mockResolvedValue({ app_metadata: { stateCode: "US_CO" } });

    expect(await authorize(SETTINGS)).toEqual({
      status: "denied",
      message: NOT_ALLOWED_MESSAGE,
    });
  });

  it("finishes Auth0's redirect and returns to the address the visitor asked for", async () => {
    window.history.replaceState({}, "", "/?code=abc&state=xyz");
    const auth0 = fakeAuth0({
      targetUrl: `${window.location.origin}/2026-12`,
    });

    expect(await authorize(SETTINGS)).toEqual({ status: "allowed" });
    expect(auth0.handleRedirectCallback).toHaveBeenCalled();
    expect(window.location.pathname).toBe("/2026-12");
    expect(window.location.search).toBe("");
  });

  it("signs in again when Auth0 rejects a stale callback address", async () => {
    window.history.replaceState({}, "", "/?code=abc&state=xyz");
    const auth0 = fakeAuth0();
    auth0.handleRedirectCallback.mockRejectedValue(new Error("Invalid state"));

    expect(await authorize(SETTINGS)).toEqual({ status: "checking" });
    expect(auth0.loginWithRedirect).toHaveBeenCalled();
  });

  it("shows the error Auth0 sends back", async () => {
    window.history.replaceState(
      {},
      "",
      "/?error=access_denied&error_description=Account%20blocked",
    );
    fakeAuth0();

    expect(await authorize(SETTINGS)).toEqual({
      status: "denied",
      message: "Account blocked",
    });
  });
});
