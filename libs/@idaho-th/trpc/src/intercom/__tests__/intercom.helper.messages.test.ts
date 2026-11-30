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

import {
  ApplicationStage,
  ApplicationSubStage,
  MessageSenderType,
  type Prisma,
  ThreadStatus,
  ThreadType,
} from "~@idaho-th/prisma/client";
import {
  listProviderUsersNeedingDigestPage,
  listStaffNeedingDigestPage,
} from "~@idaho-th/trpc/intercom/intercom.helper";
import {
  createHousingApplication,
  createHousingProvider,
  createHousingProviderLocation,
  createHousingProviderUser,
  createHousingProviderUserAssignment,
  createProviderApplicationThread,
  createProviderHousingApplication,
  createStaffHousingApplication,
  createThreadMessage,
  uniqueId,
} from "~@idaho-th/trpc/test/factories";
import { testPrismaClient } from "~@idaho-th/trpc/test/setup";

// dayStart for NOW is 2026-09-01T06:00Z (midnight America/Denver).
const NOW = new Date("2026-09-01T18:00:00.000Z");
const SENT_TODAY = new Date("2026-09-01T17:00:00.000Z");
// Inside and outside the 7-day window a closed case stays on the dashboard.
const CLOSED_RECENTLY = new Date("2026-08-30T12:00:00.000Z");
const CLOSED_LONG_AGO = new Date("2026-08-01T12:00:00.000Z");

const STAFF_ID = "staff-msg-digest";

/**
 * One application with no timeline events at all, so any digest nudge in these
 * tests can only come from a message.
 */
async function seedConversation(
  overrides: {
    staffApplication?: Partial<Prisma.StaffHousingApplicationUncheckedCreateInput>;
    providerApplication?: Partial<Prisma.ProviderHousingApplicationUncheckedCreateInput>;
  } = {},
) {
  const housingProvider = await createHousingProvider(testPrismaClient);
  const location = await createHousingProviderLocation(testPrismaClient, {
    providerId: housingProvider.id,
  });
  const application = await createHousingApplication(testPrismaClient);
  await createStaffHousingApplication(testPrismaClient, {
    applicationId: application.id,
    staffPseudonymizedId: STAFF_ID,
    ...overrides.staffApplication,
  });
  const providerApplication = await createProviderHousingApplication(
    testPrismaClient,
    {
      applicationId: application.id,
      providerId: housingProvider.id,
      providerLocationId: location.id,
      ...overrides.providerApplication,
    },
  );
  const thread = await createProviderApplicationThread(testPrismaClient, {
    providerApplicationId: providerApplication.id,
    type: ThreadType.MESSAGES,
    status: null,
  });

  const providerUser = await createHousingProviderUser(testPrismaClient, {
    name: "Jane Doe",
    email: `${uniqueId("person")}@example.com`,
    pseudonymizedId: uniqueId("person-pseudo"),
    digestEnabled: true,
  });
  await createHousingProviderUserAssignment(testPrismaClient, {
    providerUserId: providerUser.id,
    providerId: housingProvider.id,
  });
  const staff = await testPrismaClient.housingStaff.create({
    data: { email: "cm@example.com", pseudonymizedId: STAFF_ID },
  });

  return { thread, providerUser, staff };
}

const providerDigest = () =>
  listProviderUsersNeedingDigestPage(testPrismaClient, 50, undefined, NOW);
const staffDigest = () =>
  listStaffNeedingDigestPage(testPrismaClient, 50, undefined, NOW);

describe("digest recipients from unread messages", () => {
  it("nudges the provider about an unread message from the case manager, and not the author", async () => {
    const { thread, providerUser } = await seedConversation();
    await createThreadMessage(testPrismaClient, {
      threadId: thread.id,
      senderType: MessageSenderType.STAFF,
      senderPseudonymizedId: STAFF_ID,
      body: "Question",
    });

    await expect(providerDigest()).resolves.toEqual([
      expect.objectContaining({ id: providerUser.id }),
    ]);
    await expect(staffDigest()).resolves.toEqual([]);
  });

  it("nudges the case manager about an unread provider message, and not the author", async () => {
    const { thread, staff, providerUser } = await seedConversation();
    await createThreadMessage(testPrismaClient, {
      threadId: thread.id,
      senderType: MessageSenderType.PROVIDER,
      senderPseudonymizedId: providerUser.pseudonymizedId ?? "p",
      body: "Answer",
    });

    await expect(staffDigest()).resolves.toEqual([
      expect.objectContaining({ id: staff.id }),
    ]);
    await expect(providerDigest()).resolves.toEqual([]);
  });

  it("stops nudging once the message is read", async () => {
    const { thread } = await seedConversation();
    await createThreadMessage(testPrismaClient, {
      threadId: thread.id,
      senderType: MessageSenderType.STAFF,
      senderPseudonymizedId: STAFF_ID,
      body: "Question",
      readAt: new Date("2026-09-01T13:00:00.000Z"),
    });

    await expect(providerDigest()).resolves.toEqual([]);
  });

  it("keeps the once-a-day cap", async () => {
    const { thread, providerUser } = await seedConversation();
    await createThreadMessage(testPrismaClient, {
      threadId: thread.id,
      senderType: MessageSenderType.STAFF,
      senderPseudonymizedId: STAFF_ID,
      body: "Question",
    });
    await testPrismaClient.housingProviderUser.update({
      where: { id: providerUser.id },
      data: { lastDigestSentAt: SENT_TODAY },
    });

    await expect(providerDigest()).resolves.toEqual([]);
  });

  it("ignores legacy info-request threads", async () => {
    const { thread } = await seedConversation();
    await testPrismaClient.providerApplicationThread.update({
      where: { id: thread.id },
      data: { type: ThreadType.INFO_REQUEST },
    });
    await createThreadMessage(testPrismaClient, {
      threadId: thread.id,
      senderType: MessageSenderType.STAFF,
      senderPseudonymizedId: STAFF_ID,
      body: "Old",
    });

    await expect(providerDigest()).resolves.toEqual([]);
  });

  describe("provider messages in typed threads", () => {
    async function seedUnreadProviderMessage(
      type: ThreadType,
      status: ThreadStatus,
      overrides?: Parameters<typeof seedConversation>[0],
    ) {
      const seeded = await seedConversation(overrides);
      await testPrismaClient.providerApplicationThread.update({
        where: { id: seeded.thread.id },
        data: { type, status },
      });
      await createThreadMessage(testPrismaClient, {
        threadId: seeded.thread.id,
        senderType: MessageSenderType.PROVIDER,
        senderPseudonymizedId: seeded.providerUser.pseudonymizedId ?? "p",
        body: "Edited request",
      });
      return seeded;
    }

    it("nudges the case manager about an open info request marked unread by an edit", async () => {
      const { staff } = await seedUnreadProviderMessage(
        ThreadType.INFO_REQUEST,
        ThreadStatus.OPEN,
      );

      await expect(staffDigest()).resolves.toEqual([
        expect.objectContaining({ id: staff.id }),
      ]);
    });

    it("ignores an unread provider message in a closed info request", async () => {
      await seedUnreadProviderMessage(
        ThreadType.INFO_REQUEST,
        ThreadStatus.CLOSED,
      );

      await expect(staffDigest()).resolves.toEqual([]);
    });

    it("ignores an unread revoke reason, which reaches the digest as a timeline event", async () => {
      await seedUnreadProviderMessage(
        ThreadType.CONDITIONAL_APPROVAL_REVOKED,
        ThreadStatus.OPEN,
      );

      await expect(staffDigest()).resolves.toEqual([]);
    });

    it("ignores an open info request on a closed case, which cannot be replied to", async () => {
      await seedUnreadProviderMessage(
        ThreadType.INFO_REQUEST,
        ThreadStatus.OPEN,
        {
          staffApplication: {
            stage: ApplicationStage.CLOSED,
            subStage: ApplicationSubStage.CANCELED,
            updatedAt: CLOSED_RECENTLY,
          },
        },
      );

      await expect(staffDigest()).resolves.toEqual([]);
    });
  });

  describe("closed cases", () => {
    async function seedMessage(
      senderType: MessageSenderType,
      overrides: Parameters<typeof seedConversation>[0],
    ) {
      const seeded = await seedConversation(overrides);
      await createThreadMessage(testPrismaClient, {
        threadId: seeded.thread.id,
        senderType,
        senderPseudonymizedId:
          senderType === MessageSenderType.STAFF
            ? STAFF_ID
            : seeded.providerUser.pseudonymizedId ?? "p",
        body: "After closing",
      });
      return seeded;
    }

    const closedStaffCase = (updatedAt: Date) => ({
      staffApplication: {
        stage: ApplicationStage.CLOSED,
        subStage: ApplicationSubStage.CANCELED,
        updatedAt,
      },
    });

    it("still nudges the case manager about a message on a recently closed case", async () => {
      const { staff } = await seedMessage(
        MessageSenderType.PROVIDER,
        closedStaffCase(CLOSED_RECENTLY),
      );

      await expect(staffDigest()).resolves.toEqual([
        expect.objectContaining({ id: staff.id }),
      ]);
    });

    it("does not nudge the case manager about a case hidden from the dashboard", async () => {
      await seedMessage(
        MessageSenderType.PROVIDER,
        closedStaffCase(CLOSED_LONG_AGO),
      );

      await expect(staffDigest()).resolves.toEqual([]);
    });

    it("does not nudge a provider whose match closed without them", async () => {
      await seedMessage(MessageSenderType.STAFF, {
        providerApplication: {
          stage: ApplicationStage.CLOSED,
          subStage: ApplicationSubStage.DECLINED,
          updatedAt: CLOSED_RECENTLY,
        },
      });

      await expect(providerDigest()).resolves.toEqual([]);
    });

    it("does not nudge a provider about a case hidden from the dashboard", async () => {
      await seedMessage(MessageSenderType.STAFF, {
        providerApplication: {
          stage: ApplicationStage.CLOSED,
          subStage: ApplicationSubStage.RELEASED,
          updatedAt: CLOSED_LONG_AGO,
        },
      });

      await expect(providerDigest()).resolves.toEqual([]);
    });
  });
});
