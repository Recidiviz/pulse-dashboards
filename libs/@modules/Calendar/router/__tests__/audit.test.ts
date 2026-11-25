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

import { TRPCError } from "@trpc/server";
import type { FastifyReply, FastifyRequest } from "fastify";

import { type AuthUser, router } from "~@modules-server/trpc-base";

import { calendarAuditLogger, userHashOf } from "../src/audit";
import {
  calendarAuthedProcedure,
  createCalendarEditorProcedure,
  type FixedCalendar,
} from "../src/procedures";
import { TEST_RULES } from "./setup/calendarConfig";
import { coEditor, coViewer, idUser, recidivizUser } from "./setup/users";

/**
 * A calendar in US_CO. The tests here stop at the auth checks, which run
 * before any query, so no database is needed.
 */
const TEST_CALENDAR: FixedCalendar = {
  stateCode: "US_CO",
  code: "TEST",
  rules: TEST_RULES,
};

const testRouter = router({
  authed: calendarAuthedProcedure("US_CO").query(() => "OK"),
  authedInUsId: calendarAuthedProcedure("US_ID").query(() => "OK"),
  editor: createCalendarEditorProcedure(TEST_CALENDAR).query(() => "OK"),
  authedFails: calendarAuthedProcedure("US_CO").query(() => {
    throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Boom" });
  }),
});

type TokenUser = typeof coEditor;

function emailOf(user: TokenUser): string {
  const email = user["https://dashboard.recidiviz.org/email_address"];
  if (!email) throw new Error("The fixture has no email");
  return email;
}

/** The context's user for a token, as the Modules context derives it. */
function toAuthUser(user: TokenUser): AuthUser {
  const {
    stateCode,
    allowedStates = [],
    routes = {},
  } = user["https://dashboard.recidiviz.org/app_metadata"];
  const state = stateCode.toUpperCase() as AuthUser["stateCode"];
  const isRecidivizUser = state === "RECIDIVIZ";
  return {
    email: emailOf(user),
    isRecidivizUser,
    allowedTenants: isRecidivizUser ? ["RECIDIVIZ", ...allowedStates] : [state],
    featureVariants: {},
    stateCode: state,
    routes,
  };
}

/**
 * A caller as the Modules context would build it from the token, with the
 * TenantId header the registry's middleware reads. Fastify lowercases header
 * names. A null tenantId sends no header.
 */
function callerFor(
  user: TokenUser | undefined,
  tenantId: string | null = "US_CO",
) {
  const authUser = user && toAuthUser(user);
  const headers = tenantId === null ? {} : { tenantid: tenantId };
  return testRouter.createCaller({
    req: { headers } as unknown as FastifyRequest,
    res: {} as FastifyReply,
    isAuth0Authorized: authUser !== undefined,
    user: authUser,
  });
}

describe("auditing Calendar auth denials", () => {
  let warning: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    warning = vi
      .spyOn(calendarAuditLogger, "warning")
      .mockImplementation(() => undefined);
  });

  test.each([
    {
      caller: "no token",
      user: undefined,
      tenantId: "US_CO",
      stateCode: "US_CO",
      procedure: "editor",
      code: "UNAUTHORIZED",
      userHash: null,
    },
    {
      caller: "a US_ID user",
      user: idUser,
      tenantId: "US_CO",
      stateCode: "US_CO",
      procedure: "editor",
      code: "FORBIDDEN",
      userHash: userHashOf(emailOf(idUser)),
    },
    {
      caller: "a CO user without the editor route",
      user: coViewer,
      tenantId: "US_CO",
      stateCode: "US_CO",
      procedure: "editor",
      code: "FORBIDDEN",
      userHash: userHashOf(emailOf(coViewer)),
    },
    {
      caller: "a CO user on another state's route",
      user: coEditor,
      tenantId: "US_CO",
      stateCode: "US_ID",
      procedure: "authedInUsId",
      code: "FORBIDDEN",
      userHash: userHashOf(emailOf(coEditor)),
    },
    {
      caller: "a CO user naming a tenant the registry doesn't enable",
      user: coEditor,
      tenantId: "US_ID",
      stateCode: "US_CO",
      procedure: "editor",
      code: "FORBIDDEN",
      userHash: userHashOf(emailOf(coEditor)),
    },
    {
      caller: "a Recidiviz user naming a tenant the registry doesn't enable",
      user: recidivizUser,
      tenantId: "US_ID",
      stateCode: "US_CO",
      procedure: "authed",
      code: "FORBIDDEN",
      userHash: userHashOf(emailOf(recidivizUser)),
    },
  ] as const)(
    "writes one entry when $caller is denied",
    async ({ user, tenantId, stateCode, procedure, code, userHash }) => {
      const call = callerFor(user, tenantId)[procedure]();

      await expect(call).rejects.toMatchObject({ code });
      expect(warning).toHaveBeenCalledTimes(1);
      expect(warning).toHaveBeenCalledWith("Calendar call denied", {
        event: "calendar_auth_denied",
        path: procedure,
        stateCode,
        code,
        userHash,
      });
    },
  );

  test("never writes the email, in any case", async () => {
    await expect(callerFor(coViewer).editor()).rejects.toThrow();

    const entry = JSON.stringify(warning.mock.calls[0]);
    expect(entry.toLowerCase()).not.toContain("co-viewer");
    expect(entry).not.toContain("@");
  });

  test("records the house userHash: base64 SHA-256 of the lowercased email", () => {
    // printf 'co.editor@example.com' | openssl dgst -sha256 -binary | base64
    expect(userHashOf("CO.Editor@example.com")).toBe(
      "WlPpSTwOU6IxqDFhrEDOLdfCOx7pUckCKHxqyzVPiVk=",
    );
  });

  test("writes nothing for an allowed call", async () => {
    await expect(callerFor(coEditor).authed()).resolves.toBe("OK");
    await expect(callerFor(recidivizUser).authed()).resolves.toBe("OK");

    expect(warning).not.toHaveBeenCalled();
  });

  test("writes nothing for an error that isn't a denial", async () => {
    await expect(callerFor(coEditor).authedFails()).rejects.toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
    });
    await expect(callerFor(coEditor, null).authed()).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });

    expect(warning).not.toHaveBeenCalled();
  });
});
