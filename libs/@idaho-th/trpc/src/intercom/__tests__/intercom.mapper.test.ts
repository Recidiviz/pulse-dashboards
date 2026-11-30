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

import crypto from "crypto";
import { describe, expect, it } from "vitest";

import {
  computeIntercomUserId,
  isEmailHashExternalId,
  isLegacyIdahoExternalId,
  mapProviderToIntercomContact,
  mapStaffToIntercomContact,
} from "~@idaho-th/trpc/intercom/intercom.mapper";

/**
 * A copy of `generateSegmentId` in the Staff Dashboard's Auth0 Action
 * (libs/atmos/components/terraform/auth0-staff/actions/post-login/
 * add-user-and-app-metadata-to-id-tokens.js). If that formula changes, both
 * apps stop sharing a contact, so this copy must change with it.
 */
function staffDashboardSegmentId(email: string): string {
  return crypto
    .createHash("sha256")
    .update(Buffer.from(email, "utf8"))
    .digest("base64");
}

describe("computeIntercomUserId", () => {
  it("matches a known answer", () => {
    expect(computeIntercomUserId("test@example.com")).toBe(
      "lz3+Rj7IV4X1+Vr1ujkG7tstkxwk5pgkqJ6mXbpOgTs=",
    );
  });

  it("is the Staff Dashboard's id for the same lowercase email", () => {
    expect(computeIntercomUserId("person@idoc.idaho.gov")).toBe(
      staffDashboardSegmentId("person@idoc.idaho.gov"),
    );
  });

  it("hashes the normalized email", () => {
    expect(computeIntercomUserId("  Test@Example.COM ")).toBe(
      computeIntercomUserId("test@example.com"),
    );
  });

  /**
   * The documented limit: the Action hashes the address exactly as Auth0
   * returns it, so a mixed-case login gets a different id from ours. That is
   * why an existing contact is matched by email before any create.
   */
  it("differs from the Staff Dashboard's id when the login email has capitals", () => {
    expect(computeIntercomUserId("Test@Example.com")).not.toBe(
      staffDashboardSegmentId("Test@Example.com"),
    );
  });
});

describe("isLegacyIdahoExternalId", () => {
  it.each([
    ["staff:abc123", true],
    ["provider:5f1c-uuid", true],
    ["lz3+Rj7IV4X1+Vr1ujkG7tstkxwk5pgkqJ6mXbpOgTs=", false],
    ["", false],
    [null, false],
    [undefined, false],
  ])("%s -> %s", (externalId, expected) => {
    expect(isLegacyIdahoExternalId(externalId)).toBe(expected);
  });
});

describe("isEmailHashExternalId", () => {
  it.each([
    ["lz3+Rj7IV4X1+Vr1ujkG7tstkxwk5pgkqJ6mXbpOgTs=", true],
    ["/vU/FD1EDOXoHxOtGc/l+F0yGPDb3rLGugaEluafO0w=", true],
    ["staff:abc123", false],
    ["ccd60281-f5a0-4bc1-8980-982ba898b4a1", false],
    ["auth0|5f0353d5b07e900019ed09e5", false],
    ["google-apps|someone@recidiviz.org", false],
    ["", false],
    [null, false],
  ])("%s -> %s", (externalId, expected) => {
    expect(isEmailHashExternalId(externalId)).toBe(expected);
  });

  it("recognises every id we compute", () => {
    expect(isEmailHashExternalId(computeIntercomUserId("a@b.com"))).toBe(true);
  });
});

describe("contact mappers", () => {
  it("gives a staff member the email-hash id, not a namespaced one", () => {
    expect(mapStaffToIntercomContact({ email: "Test@Example.com" })).toEqual({
      email: "test@example.com",
      externalId: "lz3+Rj7IV4X1+Vr1ujkG7tstkxwk5pgkqJ6mXbpOgTs=",
    });
  });

  it("gives a provider the same id as a staff member with the same email", () => {
    // One person holding both roles must resolve to one Intercom contact.
    const provider = mapProviderToIntercomContact({
      id: "provider-user-1",
      email: "test@example.com",
      name: "Jane Doe",
    });
    const staff = mapStaffToIntercomContact({ email: "test@example.com" });

    expect(provider?.externalId).toBe(staff?.externalId);
    expect(provider?.name).toBe("Jane Doe");
  });

  it("carries the row's own legacy id for matching", () => {
    expect(
      mapStaffToIntercomContact({
        email: "test@example.com",
        pseudonymizedId: "abc123",
      })?.legacyExternalId,
    ).toBe("staff:abc123");
    expect(
      mapProviderToIntercomContact({
        id: "provider-user-1",
        email: "test@example.com",
        name: "Jane Doe",
      })?.legacyExternalId,
    ).toBe("provider:provider-user-1");
  });

  it("omits the legacy id when the row has no pseudonymizedId", () => {
    expect(
      mapStaffToIntercomContact({
        email: "test@example.com",
        pseudonymizedId: null,
      }),
    ).not.toHaveProperty("legacyExternalId");
  });

  it("maps nothing for a row with no email", () => {
    expect(mapStaffToIntercomContact({ email: "  " })).toBeNull();
    expect(
      mapProviderToIntercomContact({ id: "p", email: "", name: "X" }),
    ).toBeNull();
  });
});
