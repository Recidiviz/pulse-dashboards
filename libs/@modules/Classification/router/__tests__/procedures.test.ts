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

import type { ModuleUserInfo } from "~module-registry";

import { moduleRouter } from "../src/router";
import {
  contextFor,
  miStaff,
  recidivizStaff,
  usMiCompletion,
} from "./setup/fixtures";

// Each refusal happens before a database is opened, so these need none.

function callerFor(user: ModuleUserInfo) {
  return moduleRouter.createCaller(contextFor(user, "US_MI"));
}

async function errorOf(call: Promise<unknown>): Promise<TRPCError> {
  try {
    await call;
  } catch (e) {
    if (e instanceof TRPCError) return e;
    throw e;
  }
  throw new Error("Expected the call to fail");
}

describe.each([
  ["no routes", {}],
  ["the route set to false", { workflowsFacilities: false }],
  ["only another route", { workflowsSupervision: true }],
])("a Michigan user with %s", (_label, routes) => {
  const caller = callerFor({ ...miStaff, routes });

  it.each([
    [
      "listForResident",
      () => caller.listForResident({ personExternalId: "900001" }),
    ],
    ["getById", () => caller.getById({ id: "cmhqz0abc0000xyz0000abcd" })],
    ["complete", () => caller.complete(usMiCompletion())],
  ])("is refused %s", async (_procedure, call) => {
    expect(await errorOf(call())).toMatchObject({
      code: "FORBIDDEN",
      message: "Classification access required",
    });
  });
});

describe("a Recidiviz user", () => {
  it("can't complete a form unless the server allows it", async () => {
    vi.stubEnv("CLASSIFICATION_ALLOW_RECIDIVIZ_WRITES", undefined);

    expect(
      await errorOf(callerFor(recidivizStaff).complete(usMiCompletion())),
    ).toMatchObject({ code: "FORBIDDEN" });
  });

  it.each(["false", "1", ""])(
    "can't complete a form when the setting is %j",
    async (value) => {
      vi.stubEnv("CLASSIFICATION_ALLOW_RECIDIVIZ_WRITES", value);

      expect(
        await errorOf(callerFor(recidivizStaff).complete(usMiCompletion())),
      ).toMatchObject({ code: "FORBIDDEN" });
    },
  );
});
