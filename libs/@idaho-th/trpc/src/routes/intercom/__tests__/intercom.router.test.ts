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

import { describe, expect, it } from "vitest";

import {
  anonymousCaller,
  providerCaller,
  staffCaller,
  TEST_PROVIDER_PSEUDONYMIZED_ID,
  TEST_STAFF_PSEUDONYMIZED_ID,
} from "~@idaho-th/trpc/test/caller";
import { seedProviderUserWithHousingProviders } from "~@idaho-th/trpc/test/factories";
import { testPrismaClient } from "~@idaho-th/trpc/test/setup";

describe("intercomRouter.resolveMessengerIdentityForStaff", () => {
  it("returns the external_id the contact sync stored for the caller", async () => {
    await testPrismaClient.housingStaff.create({
      data: {
        email: "staff@example.com",
        pseudonymizedId: TEST_STAFF_PSEUDONYMIZED_ID,
        intercomExternalId: "shared-workspace-id=",
      },
    });

    const result =
      await staffCaller().intercom.resolveMessengerIdentityForStaff();

    expect(result.userId).toBe("shared-workspace-id=");
  });

  it("returns no identity until the caller's contact is resolved", async () => {
    const result =
      await staffCaller().intercom.resolveMessengerIdentityForStaff();

    expect(result).toEqual({ userId: null, userHash: null });
  });

  it("rejects an unauthenticated caller", async () => {
    await expect(
      anonymousCaller().intercom.resolveMessengerIdentityForStaff(),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("rejects a provider caller", async () => {
    await expect(
      providerCaller().intercom.resolveMessengerIdentityForStaff(),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("rejects a staff caller with no pseudonymized id", async () => {
    await expect(
      staffCaller({
        staffPseudonymizedId: undefined,
      }).intercom.resolveMessengerIdentityForStaff(),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});

describe("intercomRouter.resolveMessengerIdentityForProvider", () => {
  it("returns the external_id stored on the caller's own user row", async () => {
    await seedProviderUserWithHousingProviders(testPrismaClient, {
      user: {
        pseudonymizedId: TEST_PROVIDER_PSEUDONYMIZED_ID,
        intercomExternalId: "provider-workspace-id=",
      },
    });

    const result =
      await providerCaller().intercom.resolveMessengerIdentityForProvider();

    expect(result.userId).toBe("provider-workspace-id=");
  });

  it("resolves for a provider with several organizations and none chosen yet", async () => {
    // The Messenger loads before the selection screen; an organization gate
    // here would leave the whole session anonymous.
    await seedProviderUserWithHousingProviders(testPrismaClient, {
      user: {
        pseudonymizedId: TEST_PROVIDER_PSEUDONYMIZED_ID,
        intercomExternalId: "provider-workspace-id=",
      },
      housingProviders: [{}, {}],
    });

    const result =
      await providerCaller().intercom.resolveMessengerIdentityForProvider();

    expect(result.userId).toBe("provider-workspace-id=");
  });

  it("rejects an unauthenticated caller", async () => {
    await expect(
      anonymousCaller().intercom.resolveMessengerIdentityForProvider(),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("rejects a staff caller", async () => {
    await expect(
      staffCaller().intercom.resolveMessengerIdentityForProvider(),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("rejects a provider caller with no pseudonymized id", async () => {
    await expect(
      providerCaller({
        providerPseudonymizedId: undefined,
      }).intercom.resolveMessengerIdentityForProvider(),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});
