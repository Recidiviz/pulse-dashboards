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

import type { CreateFastifyContextOptions } from "@trpc/server/adapters/fastify";

import { verifyAuth0Token } from "~server-setup-plugin";

import { createContext, formatAndVerifyUser } from "./context";
import type { Auth0User } from "./types";

vi.mock("~server-setup-plugin", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~server-setup-plugin")>()),
  verifyAuth0Token: vi.fn(),
}));

function auth0User(
  appMetadata: Auth0User["https://dashboard.recidiviz.org/app_metadata"],
  email: string | undefined,
): Auth0User {
  return {
    "https://dashboard.recidiviz.org/app_metadata": appMetadata,
    "https://dashboard.recidiviz.org/email_address": email,
  };
}

describe("formatAndVerifyUser", () => {
  // Auth0 sends state codes in lowercase; the staff UserStore uppercases them
  // too.
  it("uppercases the lowercase state code Auth0 sends and fills routes", () => {
    const user = formatAndVerifyUser(
      auth0User(
        {
          stateCode: "recidiviz",
          routes: { workflows: true, insights: false },
          allowedStates: ["US_MI"],
        },
        "editor@example.com",
      ),
      "US_MI",
    );

    expect(user).toEqual({
      email: "editor@example.com",
      isRecidivizUser: true,
      featureVariants: {},
      stateCode: "RECIDIVIZ",
      allowedTenants: ["RECIDIVIZ", "US_MI"],
      routes: { workflows: true, insights: false },
    });
  });

  it("defaults routes when the token has no routes claim", () => {
    const user = formatAndVerifyUser(
      auth0User({ stateCode: "us_tn" }, "editor@example.com"),
      "US_TN",
    );

    expect(user).toEqual({
      email: "editor@example.com",
      isRecidivizUser: false,
      featureVariants: {},
      stateCode: "US_TN",
      allowedTenants: ["US_TN"],
      routes: {},
    });
  });

  it("returns undefined when the token has no email claim", () => {
    expect(
      formatAndVerifyUser(
        auth0User({ stateCode: "us_tn" }, undefined),
        "US_TN",
      ),
    ).toBeUndefined();
  });
});

describe("createContext", () => {
  function contextOptions(headers: Record<string, string>) {
    return {
      req: { headers },
      res: {},
    } as unknown as CreateFastifyContextOptions;
  }

  beforeEach(() => {
    vi.mocked(verifyAuth0Token).mockReset();
  });

  it.each<Record<string, string>>([
    {},
    { tenantid: "us_tn" },
    { tenantid: "RECIDIVIZ" },
  ])("throws BAD_REQUEST for the headers %j", async (headers) => {
    await expect(createContext(contextOptions(headers))).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    expect(verifyAuth0Token).not.toHaveBeenCalled();
  });

  it("adds the tenant to an anonymous request's context", async () => {
    vi.mocked(verifyAuth0Token).mockResolvedValue(undefined);

    await expect(
      createContext(contextOptions({ tenantid: "US_CO" })),
    ).resolves.toMatchObject({ tenantId: "US_CO", isAuth0Authorized: false });
  });
});
