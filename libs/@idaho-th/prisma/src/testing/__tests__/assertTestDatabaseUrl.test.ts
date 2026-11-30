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

import { describe, expect, it, vi } from "vitest";

import { assertTestDatabaseUrl } from "../resetDb";

describe("assertTestDatabaseUrl", () => {
  it.each([
    // compose.yml test-db service, used by .env.test
    "postgresql://postgres:postgres@localhost:6601/idaho_th_test?schema=public",
    // the test_idaho_th job in .github/workflows/build.yml
    "postgresql://postgres:postgres@localhost:5432/idaho-th",
    "postgresql://postgres:postgres@127.0.0.1:5432/idaho-th",
  ])("accepts the test database %s", (url) => {
    expect(() => assertTestDatabaseUrl(url)).not.toThrow();
  });

  it.each([
    // compose.yml db service: local dev data
    [
      "the local dev database",
      "postgresql://postgres:postgres@localhost:6600/idaho_th",
    ],
    // a deployed database name reached over a local TCP tunnel, such as the Cloud SQL Auth Proxy
    [
      "a deployed database over a local tunnel",
      "postgresql://user:pw@127.0.0.1:5432/us_id",
    ],
  ])("refuses %s", (_label, url) => {
    expect(() => assertTestDatabaseUrl(url)).toThrow(/not a test database/);
  });

  it("refuses when DATABASE_URL is unset, as in deployed environments", () => {
    expect(() => assertTestDatabaseUrl(undefined)).toThrow(/DATABASE_URL/);
  });

  it("refuses a Cloud SQL socket URL even though its hostname is localhost", () => {
    expect(() =>
      assertTestDatabaseUrl(
        "postgresql://user:pw@localhost/idaho_th_test?host=%2Fcloudsql%2Fproject%3Aus-central1%3Ainstance",
      ),
    ).toThrow(/socket/);
  });

  it("refuses a remote host", () => {
    expect(() =>
      assertTestDatabaseUrl("postgresql://user:pw@10.0.0.5:5432/idaho-th"),
    ).toThrow(/10\.0\.0\.5/);
  });

  it("refuses a malformed URL without repeating it, so its password stays out of logs", () => {
    let thrown: unknown;
    try {
      assertTestDatabaseUrl(
        "postgresql://user:s3cret@localhost:notaport/idaho-th",
      );
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(Error);
    expect(
      JSON.stringify(thrown, Object.getOwnPropertyNames(thrown)),
    ).not.toContain("s3cret");
  });

  it("refuses outside Vitest", () => {
    vi.stubEnv("VITEST", "");
    expect(() =>
      assertTestDatabaseUrl(
        "postgresql://postgres:postgres@localhost:5432/idaho-th",
      ),
    ).toThrow(/Vitest/);
  });
});
