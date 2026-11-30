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

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const syncStaffContactMock = vi.hoisted(() => vi.fn());
const syncProviderContactBestEffortMock = vi.hoisted(() => vi.fn());

vi.mock("~@idaho-th/trpc/intercom/intercom.staff.sync", () => ({
  syncStaffContact: syncStaffContactMock,
}));
vi.mock("~@idaho-th/trpc/intercom/intercom.provider.sync", () => ({
  syncProviderContactBestEffort: syncProviderContactBestEffortMock,
}));

const loggerMocks = vi.hoisted(() => ({
  debug: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
  fatal: vi.fn(),
}));
vi.mock("~@idaho-th/trpc/routes/common/logger", () => ({
  getLogger: () => loggerMocks,
}));

import type { PrismaClient } from "~@idaho-th/prisma/client";
import { computeIntercomUserHash } from "~@idaho-th/trpc/intercom/intercom.messenger";
import { TEST_STAFF_PSEUDONYMIZED_ID } from "~@idaho-th/trpc/test/factories";

import { INTERCOM_MESSENGER_ENV } from "../intercom.constants";
import {
  getProviderMessengerAuth,
  getStaffMessengerAuth,
} from "../intercom.service";

const SECRET_KEY = INTERCOM_MESSENGER_ENV.IDENTITY_VERIFICATION_SECRET;
const STORED_ID = "stored-external-id=";
const ANONYMOUS = { userId: null, userHash: null };
const UNRESOLVED_MESSAGE = "Intercom Messenger identity unresolved";
const STAFF_EMAIL = "cm@example.test";

/** The fallback log must carry status, code and an id only — never the email. */
function expectNoEmailLogged() {
  expect(JSON.stringify(loggerMocks.warning.mock.calls)).not.toContain(
    STAFF_EMAIL,
  );
}

function staffRow(intercomExternalId: string | null) {
  return {
    id: "staff-row-1",
    email: STAFF_EMAIL,
    pseudonymizedId: TEST_STAFF_PSEUDONYMIZED_ID,
    intercomContactId: intercomExternalId ? "ic-1" : null,
    intercomExternalId,
    intercomSyncedAt: intercomExternalId ? new Date() : null,
  };
}

/** A client whose staff and provider tables each hold the given row (or none). */
function fakePrisma({
  staff = null,
  providerExternalId = null,
}: {
  staff?: ReturnType<typeof staffRow> | null;
  providerExternalId?: string | null;
}) {
  const staffFindUnique = vi.fn(async () => staff);
  const providerFindUnique = vi.fn(async () => ({
    intercomExternalId: providerExternalId,
  }));
  return {
    prisma: {
      housingStaff: { findUnique: staffFindUnique },
      housingProviderUser: { findUnique: providerFindUnique },
    } as unknown as PrismaClient,
    staffFindUnique,
    providerFindUnique,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getStaffMessengerAuth", () => {
  it("returns the stored external_id without calling Intercom", async () => {
    const { prisma, staffFindUnique } = fakePrisma({
      staff: staffRow(STORED_ID),
    });

    const result = await getStaffMessengerAuth(
      prisma,
      TEST_STAFF_PSEUDONYMIZED_ID,
    );

    expect(result.userId).toBe(STORED_ID);
    expect(staffFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { pseudonymizedId: TEST_STAFF_PSEUDONYMIZED_ID },
      }),
    );
    expect(syncStaffContactMock).not.toHaveBeenCalled();
  });

  it("resolves the contact on demand when none is stored yet", async () => {
    vi.stubEnv(SECRET_KEY, "test-secret");
    const row = staffRow(null);
    const { prisma } = fakePrisma({ staff: row });
    syncStaffContactMock.mockResolvedValue({
      status: "updated",
      contactId: "ic-original",
      externalId: "original-id=",
    });

    const result = await getStaffMessengerAuth(
      prisma,
      TEST_STAFF_PSEUDONYMIZED_ID,
    );

    // The same lookup the login sync runs, on the caller's own row.
    expect(syncStaffContactMock).toHaveBeenCalledWith({ prisma, staff: row });
    expect(result).toEqual({
      userId: "original-id=",
      userHash: computeIntercomUserHash("original-id=", "test-secret"),
    });
  });

  it.each([
    ["Intercom failed", { status: "failed", code: "intercom_timeout" }],
    [
      "several users match",
      { status: "failed", code: "intercom_contact_ambiguous" },
    ],
    ["Intercom is not configured", { status: "disabled" }],
  ])("stays anonymous rather than guess when %s", async (_label, outcome) => {
    const { prisma } = fakePrisma({ staff: staffRow(null) });
    syncStaffContactMock.mockResolvedValue(outcome);

    await expect(
      getStaffMessengerAuth(prisma, TEST_STAFF_PSEUDONYMIZED_ID),
    ).resolves.toEqual(ANONYMOUS);
  });

  it("stays anonymous when the on-demand sync throws", async () => {
    const { prisma } = fakePrisma({ staff: staffRow(null) });
    syncStaffContactMock.mockRejectedValue(new Error("db down"));

    await expect(
      getStaffMessengerAuth(prisma, TEST_STAFF_PSEUDONYMIZED_ID),
    ).resolves.toEqual(ANONYMOUS);
  });

  it("returns no identity and syncs nothing when the staff row does not exist", async () => {
    const { prisma } = fakePrisma({ staff: null });

    await expect(
      getStaffMessengerAuth(prisma, TEST_STAFF_PSEUDONYMIZED_ID),
    ).resolves.toEqual(ANONYMOUS);
    expect(syncStaffContactMock).not.toHaveBeenCalled();
  });

  it("logs a failed on-demand sync with its status and code only", async () => {
    const { prisma } = fakePrisma({ staff: staffRow(null) });
    syncStaffContactMock.mockResolvedValue({
      status: "failed",
      code: "intercom_contact_ambiguous",
    });

    await getStaffMessengerAuth(prisma, TEST_STAFF_PSEUDONYMIZED_ID);

    expect(loggerMocks.warning).toHaveBeenCalledWith(UNRESOLVED_MESSAGE, {
      audience: "staff",
      rowId: "staff-row-1",
      status: "failed",
      code: "intercom_contact_ambiguous",
    });
    expectNoEmailLogged();
  });

  it("logs a non-failed fallback without a code", async () => {
    const { prisma } = fakePrisma({ staff: staffRow(null) });
    syncStaffContactMock.mockResolvedValue({ status: "disabled" });

    await getStaffMessengerAuth(prisma, TEST_STAFF_PSEUDONYMIZED_ID);

    expect(loggerMocks.warning).toHaveBeenCalledWith(UNRESOLVED_MESSAGE, {
      audience: "staff",
      rowId: "staff-row-1",
      status: "disabled",
    });
  });

  it("logs a thrown on-demand sync as failed, without the error text", async () => {
    const { prisma } = fakePrisma({ staff: staffRow(null) });
    syncStaffContactMock.mockRejectedValue(
      new Error(`lookup failed for ${STAFF_EMAIL}`),
    );

    await getStaffMessengerAuth(prisma, TEST_STAFF_PSEUDONYMIZED_ID);

    expect(loggerMocks.warning).toHaveBeenCalledWith(
      UNRESOLVED_MESSAGE,
      expect.objectContaining({
        audience: "staff",
        rowId: "staff-row-1",
        status: "failed",
        code: expect.any(String),
      }),
    );
    expectNoEmailLogged();
  });

  it("logs a missing staff row by pseudonymizedId", async () => {
    const { prisma } = fakePrisma({ staff: null });

    await getStaffMessengerAuth(prisma, TEST_STAFF_PSEUDONYMIZED_ID);

    expect(loggerMocks.warning).toHaveBeenCalledWith(UNRESOLVED_MESSAGE, {
      audience: "staff",
      pseudonymizedId: TEST_STAFF_PSEUDONYMIZED_ID,
      status: "no_row",
    });
  });

  it("logs nothing when the stored identity is returned", async () => {
    const { prisma } = fakePrisma({ staff: staffRow(STORED_ID) });

    await getStaffMessengerAuth(prisma, TEST_STAFF_PSEUDONYMIZED_ID);

    expect(loggerMocks.warning).not.toHaveBeenCalled();
  });

  it("returns a null userHash when no verification secret is configured", async () => {
    vi.stubEnv(SECRET_KEY, "");
    const { prisma } = fakePrisma({ staff: staffRow(STORED_ID) });

    const result = await getStaffMessengerAuth(
      prisma,
      TEST_STAFF_PSEUDONYMIZED_ID,
    );

    expect(result.userHash).toBeNull();
  });

  it("returns the HMAC userHash when the verification secret is set", async () => {
    vi.stubEnv(SECRET_KEY, "test-secret");
    const { prisma } = fakePrisma({ staff: staffRow(STORED_ID) });

    const result = await getStaffMessengerAuth(
      prisma,
      TEST_STAFF_PSEUDONYMIZED_ID,
    );

    expect(result.userHash).toBe(
      computeIntercomUserHash(STORED_ID, "test-secret"),
    );
  });

  it("returns the identity and nothing else", async () => {
    const { prisma } = fakePrisma({ staff: staffRow(STORED_ID) });

    const result = await getStaffMessengerAuth(
      prisma,
      TEST_STAFF_PSEUDONYMIZED_ID,
    );

    expect(Object.keys(result).sort()).toEqual(["userHash", "userId"]);
  });
});

describe("getProviderMessengerAuth", () => {
  it("returns the stored external_id without calling Intercom", async () => {
    const { prisma, providerFindUnique } = fakePrisma({
      providerExternalId: STORED_ID,
    });

    const result = await getProviderMessengerAuth(prisma, "provider-user-id");

    expect(result.userId).toBe(STORED_ID);
    expect(providerFindUnique).toHaveBeenCalledWith({
      where: { id: "provider-user-id" },
      select: { intercomExternalId: true },
    });
    expect(syncProviderContactBestEffortMock).not.toHaveBeenCalled();
  });

  it("returns the HMAC userHash when the verification secret is set", async () => {
    vi.stubEnv(SECRET_KEY, "test-secret");
    const { prisma } = fakePrisma({ providerExternalId: STORED_ID });

    const result = await getProviderMessengerAuth(prisma, "provider-user-id");

    expect(result.userHash).toBe(
      computeIntercomUserHash(STORED_ID, "test-secret"),
    );
  });

  it("resolves the contact on demand when none is stored yet", async () => {
    const { prisma } = fakePrisma({ providerExternalId: null });
    syncProviderContactBestEffortMock.mockResolvedValue({
      status: "updated",
      providerUserId: "provider-user-id",
      contactId: "ic-original",
      externalId: "original-id=",
    });

    const result = await getProviderMessengerAuth(prisma, "provider-user-id");

    expect(syncProviderContactBestEffortMock).toHaveBeenCalledWith({
      prisma,
      providerUserId: "provider-user-id",
    });
    expect(result.userId).toBe("original-id=");
  });

  it.each([
    ["failed", { status: "failed", code: "intercom_contact_ambiguous" }],
    ["ineligible", { status: "ineligible" }],
    ["disabled", { status: "disabled" }],
  ])("stays anonymous when the on-demand sync is %s", async (_l, outcome) => {
    const { prisma } = fakePrisma({ providerExternalId: null });
    syncProviderContactBestEffortMock.mockResolvedValue(outcome);

    await expect(
      getProviderMessengerAuth(prisma, "provider-user-id"),
    ).resolves.toEqual(ANONYMOUS);
  });

  it("stays anonymous when the on-demand sync throws", async () => {
    const { prisma } = fakePrisma({ providerExternalId: null });
    syncProviderContactBestEffortMock.mockRejectedValue(new Error("db down"));

    await expect(
      getProviderMessengerAuth(prisma, "provider-user-id"),
    ).resolves.toEqual(ANONYMOUS);
    expect(loggerMocks.warning).toHaveBeenCalledWith(
      UNRESOLVED_MESSAGE,
      expect.objectContaining({
        audience: "provider",
        rowId: "provider-user-id",
        status: "failed",
        code: expect.any(String),
      }),
    );
  });

  it.each([
    [
      "failed",
      { status: "failed", code: "intercom_timeout" },
      { code: "intercom_timeout" },
    ],
    ["ineligible", { status: "ineligible" }, {}],
  ])(
    "logs a %s fallback with its status and row id only",
    async (status, outcome, extra) => {
      const { prisma } = fakePrisma({ providerExternalId: null });
      syncProviderContactBestEffortMock.mockResolvedValue(outcome);

      await getProviderMessengerAuth(prisma, "provider-user-id");

      expect(loggerMocks.warning).toHaveBeenCalledWith(UNRESOLVED_MESSAGE, {
        audience: "provider",
        rowId: "provider-user-id",
        status,
        ...extra,
      });
    },
  );
});
