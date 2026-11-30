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

// This file must not import ~@idaho-th/trpc/test/setup (directly or through
// ~@idaho-th/trpc/test/caller): it checks what happens to a test that
// reaches for Postgres without opting in.
import { PrismaPg } from "@prisma/adapter-pg";
import { describe, expect, it } from "vitest";

import * as prismaBarrel from "~@idaho-th/prisma";
import { getPrismaClientForStateCode } from "~@idaho-th/prisma/utils";

const NOT_OPTED_IN = /without importing ~@idaho-th\/trpc\/test\/setup/;

describe("a test file that has not opted into the database", () => {
  it("cannot get a client through the prisma utils module", () => {
    expect(() => getPrismaClientForStateCode("US_ID")).toThrow(NOT_OPTED_IN);
  });

  it("cannot get a client through a namespace import of the prisma barrel", () => {
    expect(() => prismaBarrel.getPrismaClientForStateCode("US_ID")).toThrow(
      NOT_OPTED_IN,
    );
  });

  it("cannot build a client's adapter directly", () => {
    expect(
      () => new PrismaPg({ connectionString: process.env["DATABASE_URL"] }),
    ).toThrow(NOT_OPTED_IN);
  });

  it("cannot get a client through createContext, even by dynamic import", async () => {
    const { createContext } = await import("~@idaho-th/trpc/context");
    await expect(
      createContext({
        req: { id: "request-1", headers: {} },
        res: {},
      } as never),
    ).rejects.toThrow(NOT_OPTED_IN);
  });
});
