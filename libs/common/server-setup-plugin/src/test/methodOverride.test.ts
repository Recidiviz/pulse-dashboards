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

import { describe, expect, test } from "vitest";

import { buildCommonServer } from "~server-setup-plugin";
import {
  createAuth0Context,
  testAuth0Router,
} from "~server-setup-plugin/test/utils/auth0";

function buildTestServer(allowMethodOverride?: boolean) {
  const server = buildCommonServer({
    createContext: createAuth0Context,
    appRouter: testAuth0Router,
    auth0Options: { domain: "test", audience: "test" },
    allowMethodOverride,
  });
  server.addHook("preHandler", (req, _reply, done) => {
    req.jwtVerify = async () => undefined;
    req.user = "test user";
    done();
  });
  return server;
}

const headers = {
  authorization: "Bearer test-token",
  "content-type": "application/json",
};

describe("allowMethodOverride", () => {
  test("rejects a query sent as POST by default", async () => {
    const response = await buildTestServer().inject({
      method: "POST",
      url: "/test",
      headers,
      payload: "{}",
    });

    expect(response.statusCode).toBe(405);
  });

  test.each(["GET", "POST"] as const)(
    "accepts a query sent as %s when enabled",
    async (method) => {
      const response = await buildTestServer(true).inject({
        method,
        url: "/test",
        headers,
        ...(method === "POST" ? { payload: "{}" } : {}),
      });

      expect(response.statusCode).toBe(200);
    },
  );
});
