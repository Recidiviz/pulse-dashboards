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
  type PrismaClient,
} from "~@idaho-th/prisma/client";
import { THREAD_MESSAGE_MAX_LENGTH } from "~@idaho-th/shared";
import {
  STAFF_CASE_CLOSED_MESSAGE,
  STAFF_CASE_DRAFT_MESSAGE,
} from "~@idaho-th/trpc/routes/housing-common/housingApplication.errors";
import { seedProviderReviewApplication } from "~@idaho-th/trpc/routes/providerResponse/__tests__/providerResponse.fixtures";
import {
  createHousingProvider,
  createHousingProviderLocation,
  createProviderHousingApplication,
  seedProviderUserWithHousingProviders,
  TEST_DATES,
  TEST_PROVIDER_PSEUDONYMIZED_ID,
  TEST_STAFF_PSEUDONYMIZED_ID,
} from "~@idaho-th/trpc/test/factories";
import { readHousingApplication } from "~@idaho-th/trpc/test/reads";
import { testPrismaClient } from "~@idaho-th/trpc/test/setup";

import { MESSAGE_ERRORS } from "../messages.helpers";
import {
  staffPostBroadcastSchema,
  staffPostMessageSchema,
} from "../messages.schema";
import {
  editMessage,
  getInbox,
  getThread,
  getUnreadCount,
  markThreadRead,
  postBroadcast,
  postMessage,
} from "../messages.service";
import type {
  ProviderMessageActor,
  StaffMessageActor,
} from "../messages.types";

const PAGE = { limit: 50 };

describe("messages", () => {
  let providerId: string;
  let provider: ProviderMessageActor;
  const staff: StaffMessageActor = {
    audience: "STAFF",
    staffPseudonymizedId: TEST_STAFF_PSEUDONYMIZED_ID,
  };

  beforeEach(async () => {
    const { housingProviders } =
      await seedProviderUserWithHousingProviders(testPrismaClient);
    providerId = housingProviders[0].id;
    provider = {
      audience: "PROVIDER",
      providerId,
      providerPseudonymizedId: TEST_PROVIDER_PSEUDONYMIZED_ID,
    };
  });

  async function seed(
    options?: Parameters<typeof seedProviderReviewApplication>[2],
  ) {
    const seeded = await seedProviderReviewApplication(
      testPrismaClient,
      providerId,
      options,
    );
    return {
      ...seeded,
      staffLocator: {
        applicationId: seeded.application.id,
        providerApplicationId: seeded.providerApplication.id,
      },
      providerLocator: { applicationId: seeded.application.id },
    };
  }

  async function seedSecondProvider(
    applicationId: string,
    subStage: ApplicationSubStage = ApplicationSubStage.PROVIDER_REVIEW,
  ) {
    const other = await createHousingProvider(testPrismaClient);
    const location = await createHousingProviderLocation(testPrismaClient, {
      providerId: other.id,
    });
    const providerApplication = await createProviderHousingApplication(
      testPrismaClient,
      {
        applicationId,
        providerId: other.id,
        providerLocationId: location.id,
        subStage,
      },
    );
    const actor: ProviderMessageActor = {
      audience: "PROVIDER",
      providerId: other.id,
      providerPseudonymizedId: "provider-2",
    };
    return { other, providerApplication, actor };
  }

  describe("posting", () => {
    it("lets the case manager send the first message and the provider reply in one thread", async () => {
      const { staffLocator, providerLocator, providerApplication } =
        await seed();

      await postMessage(testPrismaClient, staff, staffLocator, "Hello");
      await postMessage(testPrismaClient, provider, providerLocator, "Hi back");

      const threads = await testPrismaClient.providerApplicationThread.findMany(
        { where: { providerApplicationId: providerApplication.id } },
      );
      expect(threads).toHaveLength(1);
      expect(threads[0].status).toBeNull();

      const page = await getThread(testPrismaClient, staff, staffLocator, PAGE);
      expect(page.messages.map((message) => message.body)).toEqual([
        "Hi back",
        "Hello",
      ]);
    });

    it("lets the provider send the first message", async () => {
      const { staffLocator, providerLocator } = await seed();

      await postMessage(testPrismaClient, provider, providerLocator, "First");

      const page = await getThread(testPrismaClient, staff, staffLocator, PAGE);
      expect(page.messages).toHaveLength(1);
      expect(page.messages[0]).toMatchObject({
        senderType: MessageSenderType.PROVIDER,
        isOwn: false,
      });
    });

    it("creates one thread when two first messages race", async () => {
      const { staffLocator, providerLocator, providerApplication } =
        await seed();

      await Promise.all([
        postMessage(testPrismaClient, staff, staffLocator, "From the CM"),
        postMessage(
          testPrismaClient,
          provider,
          providerLocator,
          "From provider",
        ),
      ]);

      await expect(
        testPrismaClient.providerApplicationThread.count({
          where: { providerApplicationId: providerApplication.id },
        }),
      ).resolves.toBe(1);
    });

    it("returns the posted message as the caller's own, editable message", async () => {
      const { staffLocator } = await seed();

      const posted = await postMessage(
        testPrismaClient,
        staff,
        staffLocator,
        "Hello",
      );

      expect(posted).toMatchObject({
        body: "Hello",
        isOwn: true,
        canEdit: true,
      });
    });

    it("rejects an empty or over-long body at the schema", () => {
      const base = {
        applicationId: crypto.randomUUID(),
        providerApplicationId: crypto.randomUUID(),
      };

      expect(
        staffPostMessageSchema.safeParse({ ...base, body: "   " }).success,
      ).toBe(false);
      expect(
        staffPostMessageSchema.safeParse({
          ...base,
          body: "x".repeat(THREAD_MESSAGE_MAX_LENGTH + 1),
        }).success,
      ).toBe(false);
      expect(
        staffPostMessageSchema.parse({ ...base, body: "  hi  " }).body,
      ).toBe("hi");
    });

    it("never changes status, sub-stage or the timeline; it only bumps lastActivityAt", async () => {
      const {
        application,
        staffApplication,
        providerApplication,
        staffLocator,
      } = await seed({ subStage: ApplicationSubStage.CONDITIONALLY_APPROVED });

      await postMessage(testPrismaClient, staff, staffLocator, "Question");

      const after = await readHousingApplication(
        testPrismaClient,
        application.id,
      );
      expect(after.lastActivityAt.getTime()).toBeGreaterThan(
        TEST_DATES.LAST_ACTIVITY.getTime(),
      );
      await expect(
        testPrismaClient.providerHousingApplication.findUniqueOrThrow({
          where: { id: providerApplication.id },
        }),
      ).resolves.toMatchObject({
        subStage: ApplicationSubStage.CONDITIONALLY_APPROVED,
        status: providerApplication.status,
      });
      await expect(
        testPrismaClient.staffHousingApplication.findUniqueOrThrow({
          where: { id: staffApplication.id },
        }),
      ).resolves.toMatchObject({
        subStage: staffApplication.subStage,
        status: staffApplication.status,
      });
      await expect(
        testPrismaClient.housingApplicationTimelineEvent.count({
          where: { applicationId: application.id },
        }),
      ).resolves.toBe(0);
    });

    it("stays open after a provider declines, while the case is open", async () => {
      const { staffLocator, providerLocator } = await seed({
        stage: ApplicationStage.CLOSED,
        subStage: ApplicationSubStage.DECLINED,
      });

      await postMessage(testPrismaClient, staff, staffLocator, "Why?");
      await postMessage(
        testPrismaClient,
        provider,
        providerLocator,
        "We were full",
      );

      const page = await getThread(testPrismaClient, staff, staffLocator, PAGE);
      expect(page.messages).toHaveLength(2);
      expect(page.isReadOnly).toBe(false);
    });

    it("rejects a staff post before the application is sent to providers", async () => {
      const { staffLocator } = await seed({ sentToProvidersAt: null });

      await expect(
        postMessage(testPrismaClient, staff, staffLocator, "Hello"),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message: MESSAGE_ERRORS.NOT_SENT_TO_PROVIDERS,
      });
    });
  });

  describe("broadcast", () => {
    async function staffBodies(
      applicationId: string,
      providerApplicationId: string,
    ) {
      const page = await getThread(
        testPrismaClient,
        staff,
        { applicationId, providerApplicationId },
        PAGE,
      );
      return page.messages.map((message) => message.body);
    }

    /** A client whose second message insert fails inside the transaction. */
    function failingOnSecondInsert(): PrismaClient {
      let inserts = 0;
      const wrapTx = (tx: Prisma.TransactionClient) =>
        new Proxy(tx, {
          get(target, property) {
            if (property !== "threadMessage") {
              return Reflect.get(target, property);
            }
            const delegate = target.threadMessage;
            return {
              create: (args: Prisma.ThreadMessageCreateArgs) => {
                inserts += 1;
                if (inserts === 2) throw new Error("Simulated insert failure");
                return delegate.create(args);
              },
            };
          },
        });
      return new Proxy(testPrismaClient, {
        get(target, property) {
          if (property !== "$transaction") {
            return Reflect.get(target, property);
          }
          return (
            callback: (tx: Prisma.TransactionClient) => Promise<unknown>,
            options: Parameters<typeof target.$transaction>[1],
          ) => target.$transaction((tx) => callback(wrapTx(tx)), options);
        },
      });
    }

    it("posts one message to each active provider, as a plain message", async () => {
      const { application, providerApplication } = await seed();
      const second = await seedSecondProvider(application.id);

      await expect(
        postBroadcast(testPrismaClient, staff, application.id, "New date"),
      ).resolves.toEqual({ recipientCount: 2 });

      await expect(
        Promise.all(
          [providerApplication.id, second.providerApplication.id].map((id) =>
            staffBodies(application.id, id),
          ),
        ),
      ).resolves.toEqual([["New date"], ["New date"]]);
      const page = await getThread(
        testPrismaClient,
        second.actor,
        { applicationId: application.id },
        PAGE,
      );
      expect(page).toMatchObject({ unreadCount: 1 });
      expect(page.messages[0]).toMatchObject({ tag: null });
      const after = await readHousingApplication(
        testPrismaClient,
        application.id,
      );
      expect(after.lastActivityAt.getTime()).toBeGreaterThan(
        TEST_DATES.LAST_ACTIVITY.getTime(),
      );
    });

    it("skips providers that declined, revoked or were passed over", async () => {
      const { application, providerApplication } = await seed();
      const leftCase = await Promise.all(
        [
          ApplicationSubStage.DECLINED,
          ApplicationSubStage.CONDITIONAL_APPROVAL_REVOKED,
          ApplicationSubStage.NOT_SELECTED,
          ApplicationSubStage.CANCELED,
        ].map((subStage) => seedSecondProvider(application.id, subStage)),
      );

      await expect(
        postBroadcast(testPrismaClient, staff, application.id, "New date"),
      ).resolves.toEqual({ recipientCount: 1 });

      await expect(
        staffBodies(application.id, providerApplication.id),
      ).resolves.toEqual(["New date"]);
      await expect(
        Promise.all(
          leftCase.map(({ providerApplication: skipped }) =>
            staffBodies(application.id, skipped.id),
          ),
        ),
      ).resolves.toEqual([[], [], [], []]);
    });

    it("is rejected before the application is sent to providers", async () => {
      const { application } = await seed({ sentToProvidersAt: null });

      await expect(
        postBroadcast(testPrismaClient, staff, application.id, "New date"),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message: MESSAGE_ERRORS.NOT_SENT_TO_PROVIDERS,
      });
    });

    it("is rejected on a draft case", async () => {
      const { application } = await seed();
      await testPrismaClient.staffHousingApplication.update({
        where: { applicationId: application.id },
        data: { stage: ApplicationStage.DRAFT },
      });

      await expect(
        postBroadcast(testPrismaClient, staff, application.id, "New date"),
      ).rejects.toMatchObject({ message: STAFF_CASE_DRAFT_MESSAGE });
    });

    it("is rejected on a closed case", async () => {
      const { application, providerApplication } = await seed();
      await testPrismaClient.staffHousingApplication.update({
        where: { applicationId: application.id },
        data: { stage: ApplicationStage.CLOSED },
      });

      await expect(
        postBroadcast(testPrismaClient, staff, application.id, "New date"),
      ).rejects.toMatchObject({ message: STAFF_CASE_CLOSED_MESSAGE });
      await expect(
        staffBodies(application.id, providerApplication.id),
      ).resolves.toEqual([]);
    });

    it("rejects recipients named by the client and an empty body at the schema", () => {
      const base = { applicationId: crypto.randomUUID(), body: "New date" };

      expect(staffPostBroadcastSchema.safeParse(base).success).toBe(true);
      expect(
        staffPostBroadcastSchema.safeParse({
          ...base,
          providerApplicationId: crypto.randomUUID(),
        }).success,
      ).toBe(false);
      expect(
        staffPostBroadcastSchema.safeParse({ ...base, body: "   " }).success,
      ).toBe(false);
    });

    it("is rejected when there is no active provider", async () => {
      const { application } = await seed({
        subStage: ApplicationSubStage.DECLINED,
      });

      await expect(
        postBroadcast(testPrismaClient, staff, application.id, "New date"),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message: MESSAGE_ERRORS.NO_BROADCAST_RECIPIENTS,
      });
    });

    it("keeps another case manager out", async () => {
      const { application, providerApplication } = await seed();
      const otherStaff: StaffMessageActor = {
        audience: "STAFF",
        staffPseudonymizedId: "staff-2",
      };

      await expect(
        postBroadcast(testPrismaClient, otherStaff, application.id, "Hi"),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
      await expect(
        staffBodies(application.id, providerApplication.id),
      ).resolves.toEqual([]);
    });

    it("posts to every provider or none", async () => {
      const { application, providerApplication } = await seed();
      const second = await seedSecondProvider(application.id);

      await expect(
        postBroadcast(failingOnSecondInsert(), staff, application.id, "Hi"),
      ).rejects.toThrow("Simulated insert failure");

      await expect(
        Promise.all(
          [providerApplication.id, second.providerApplication.id].map((id) =>
            staffBodies(application.id, id),
          ),
        ),
      ).resolves.toEqual([[], []]);
    });
  });

  describe("closed cases", () => {
    it("stay open to messages from both sides, but not to edits", async () => {
      const { application, staffLocator, providerLocator } = await seed();
      const posted = await postMessage(
        testPrismaClient,
        staff,
        staffLocator,
        "Before closing",
      );
      await testPrismaClient.staffHousingApplication.update({
        where: { applicationId: application.id },
        data: { stage: ApplicationStage.CLOSED },
      });

      await postMessage(testPrismaClient, staff, staffLocator, "Follow-up");
      await postMessage(testPrismaClient, provider, providerLocator, "Reply");
      await expect(
        editMessage(
          testPrismaClient,
          staff,
          application.id,
          posted.id,
          "Edited late",
        ),
      ).rejects.toMatchObject({ message: STAFF_CASE_CLOSED_MESSAGE });

      const staffPage = await getThread(
        testPrismaClient,
        staff,
        staffLocator,
        PAGE,
      );
      expect(staffPage).toMatchObject({ isReadOnly: false });
      expect(staffPage.messages).toHaveLength(3);
      expect(staffPage.messages.every((message) => !message.canEdit)).toBe(
        true,
      );
      await expect(
        markThreadRead(testPrismaClient, provider, providerLocator, new Date()),
      ).resolves.toMatchObject({ markedReadCount: 2 });
    });
  });

  describe("draft cases", () => {
    it("are read-only and reject posts", async () => {
      const { application, staffLocator } = await seed();
      await testPrismaClient.staffHousingApplication.update({
        where: { applicationId: application.id },
        data: { stage: ApplicationStage.DRAFT },
      });

      await expect(
        postMessage(testPrismaClient, staff, staffLocator, "Hello"),
      ).rejects.toMatchObject({ message: STAFF_CASE_DRAFT_MESSAGE });
      await expect(
        getThread(testPrismaClient, staff, staffLocator, PAGE),
      ).resolves.toMatchObject({ isReadOnly: true });
    });
  });

  describe("scoping", () => {
    it("keeps another provider out of the thread", async () => {
      const { application, staffLocator } = await seed();
      const posted = await postMessage(
        testPrismaClient,
        staff,
        staffLocator,
        "Private",
      );
      const { actor: stranger } = await seedSecondProvider(application.id);
      const outsider: ProviderMessageActor = {
        ...stranger,
        providerId: (await createHousingProvider(testPrismaClient)).id,
      };
      const locator = { applicationId: application.id };

      await expect(
        getThread(testPrismaClient, outsider, locator, PAGE),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
      await expect(
        postMessage(testPrismaClient, outsider, locator, "Hi"),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
      await expect(
        markThreadRead(testPrismaClient, outsider, locator, new Date()),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
      await expect(
        editMessage(testPrismaClient, outsider, application.id, posted.id, "x"),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("keeps a second provider on the same application out of the first one's thread", async () => {
      const { application, staffLocator } = await seed();
      const posted = await postMessage(
        testPrismaClient,
        staff,
        staffLocator,
        "For provider one",
      );
      const { actor: second } = await seedSecondProvider(application.id);

      const page = await getThread(
        testPrismaClient,
        second,
        { applicationId: application.id },
        PAGE,
      );
      expect(page.messages).toEqual([]);
      await expect(
        editMessage(testPrismaClient, second, application.id, posted.id, "x"),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("keeps another case manager out", async () => {
      const { staffLocator, application } = await seed();
      const otherStaff: StaffMessageActor = {
        audience: "STAFF",
        staffPseudonymizedId: "staff-2",
      };

      await expect(
        getThread(testPrismaClient, otherStaff, staffLocator, PAGE),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
      await expect(
        postMessage(testPrismaClient, otherStaff, staffLocator, "Hi"),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
      await expect(
        getInbox(testPrismaClient, "staff-2", application.id),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("does not let a staff call name another application's provider match", async () => {
      const { staffLocator } = await seed();
      const { application: otherApplication } = await seed();

      await expect(
        getThread(
          testPrismaClient,
          staff,
          {
            applicationId: otherApplication.id,
            providerApplicationId: staffLocator.providerApplicationId,
          },
          PAGE,
        ),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("does not let an edit name another application than the message's", async () => {
      const { staffLocator } = await seed();
      const { application: otherApplication } = await seed();
      const posted = await postMessage(
        testPrismaClient,
        staff,
        staffLocator,
        "Original",
      );

      await expect(
        editMessage(
          testPrismaClient,
          staff,
          otherApplication.id,
          posted.id,
          "x",
        ),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("never returns another thread's messages for a cursor taken from it", async () => {
      const { staffLocator } = await seed();
      const { staffLocator: otherLocator } = await seed();
      await postMessage(testPrismaClient, staff, staffLocator, "Mine");
      const foreign = await postMessage(
        testPrismaClient,
        staff,
        otherLocator,
        "Not mine",
      );

      const page = await getThread(testPrismaClient, staff, staffLocator, {
        ...PAGE,
        cursor: foreign.id,
      });

      expect(page.messages.map((message) => message.body)).not.toContain(
        "Not mine",
      );
    });
  });

  describe("unread", () => {
    it("counts only the other side's unread messages and never the author's own", async () => {
      const { staffLocator, providerLocator } = await seed();
      await postMessage(testPrismaClient, staff, staffLocator, "One");
      await postMessage(testPrismaClient, staff, staffLocator, "Two");
      await postMessage(testPrismaClient, provider, providerLocator, "Three");

      await expect(
        getUnreadCount(testPrismaClient, provider, providerLocator),
      ).resolves.toEqual({ unreadCount: 2 });
      await expect(
        getUnreadCount(testPrismaClient, staff, staffLocator),
      ).resolves.toEqual({ unreadCount: 1 });
    });

    it("clears only the opened thread", async () => {
      const { application, staffLocator, providerApplication } = await seed();
      const second = await seedSecondProvider(application.id);
      const secondLocator = {
        applicationId: application.id,
        providerApplicationId: second.providerApplication.id,
      };
      await postMessage(
        testPrismaClient,
        provider,
        { applicationId: application.id },
        "A",
      );
      await postMessage(
        testPrismaClient,
        second.actor,
        { applicationId: application.id },
        "B",
      );

      await markThreadRead(testPrismaClient, staff, staffLocator, new Date());

      const inbox = await getInbox(
        testPrismaClient,
        TEST_STAFF_PSEUDONYMIZED_ID,
        application.id,
      );
      const byProvider = new Map(
        inbox.entries.map((entry) => [entry.providerApplicationId, entry]),
      );
      expect(byProvider.get(providerApplication.id)?.unreadCount).toBe(0);
      expect(byProvider.get(second.providerApplication.id)?.unreadCount).toBe(
        1,
      );
      expect(inbox.totalUnread).toBe(1);
      await expect(
        getUnreadCount(testPrismaClient, staff, secondLocator),
      ).resolves.toEqual({ unreadCount: 1 });
    });

    it("applies a provider read to the whole organization and is idempotent", async () => {
      const { staffLocator, providerLocator } = await seed();
      await postMessage(testPrismaClient, staff, staffLocator, "Hello");
      const colleague: ProviderMessageActor = {
        ...provider,
        providerPseudonymizedId: "provider-colleague",
      };

      await expect(
        markThreadRead(
          testPrismaClient,
          colleague,
          providerLocator,
          new Date(),
        ),
      ).resolves.toMatchObject({ markedReadCount: 1 });
      await expect(
        markThreadRead(testPrismaClient, provider, providerLocator, new Date()),
      ).resolves.toMatchObject({ markedReadCount: 0 });
      await expect(
        getUnreadCount(testPrismaClient, provider, providerLocator),
      ).resolves.toEqual({ unreadCount: 0 });
    });

    it("leaves a message sent after the page was fetched unread", async () => {
      const { staffLocator, providerLocator } = await seed();
      await postMessage(testPrismaClient, staff, staffLocator, "Seen");
      const { fetchedAt } = await getThread(
        testPrismaClient,
        provider,
        providerLocator,
        { limit: 50 },
      );
      await postMessage(testPrismaClient, staff, staffLocator, "Not seen");

      await expect(
        markThreadRead(testPrismaClient, provider, providerLocator, fetchedAt),
      ).resolves.toMatchObject({ markedReadCount: 1 });
      await expect(
        getUnreadCount(testPrismaClient, provider, providerLocator),
      ).resolves.toEqual({ unreadCount: 1 });
    });
  });

  describe("inbox", () => {
    it("lists one entry per provider with the last message, newest first", async () => {
      const { application, staffLocator, providerApplication } = await seed();
      const second = await seedSecondProvider(application.id);
      await postMessage(testPrismaClient, staff, staffLocator, "To first");
      await postMessage(
        testPrismaClient,
        staff,
        {
          applicationId: application.id,
          providerApplicationId: second.providerApplication.id,
        },
        "To second",
      );

      const inbox = await getInbox(
        testPrismaClient,
        TEST_STAFF_PSEUDONYMIZED_ID,
        application.id,
      );

      expect(inbox.entries).toHaveLength(2);
      expect(inbox.entries).toEqual([
        expect.objectContaining({
          providerApplicationId: second.providerApplication.id,
          providerId: second.other.id,
          lastMessageBody: "To second",
        }),
        expect.objectContaining({
          providerApplicationId: providerApplication.id,
          providerId,
        }),
      ]);
      expect(inbox.entries.every((entry) => entry.lastMessageAt != null)).toBe(
        true,
      );
    });
  });

  describe("editing", () => {
    it("keeps the original text once, stamps editedAt, clears readAt and never returns originalBody", async () => {
      const { application, staffLocator, providerLocator } = await seed();
      const posted = await postMessage(
        testPrismaClient,
        staff,
        staffLocator,
        "Original",
      );
      await markThreadRead(
        testPrismaClient,
        provider,
        providerLocator,
        new Date(),
      );

      await editMessage(
        testPrismaClient,
        staff,
        application.id,
        posted.id,
        "Second",
      );
      const edited = await editMessage(
        testPrismaClient,
        staff,
        application.id,
        posted.id,
        "Third",
      );

      expect(edited).toMatchObject({
        body: "Third",
        editedAt: expect.any(Date),
      });
      expect(edited).not.toHaveProperty("originalBody");
      expect(edited.readAt).toBeNull();
      await expect(
        testPrismaClient.threadMessage.findUniqueOrThrow({
          where: { id: posted.id },
        }),
      ).resolves.toMatchObject({ originalBody: "Original", body: "Third" });
      const page = await getThread(testPrismaClient, staff, staffLocator, PAGE);
      expect(page.messages[0]).not.toHaveProperty("originalBody");
    });

    it("lets only the sender edit", async () => {
      const { application, staffLocator, providerLocator } = await seed();
      const fromStaff = await postMessage(
        testPrismaClient,
        staff,
        staffLocator,
        "CM text",
      );
      const fromProvider = await postMessage(
        testPrismaClient,
        provider,
        providerLocator,
        "Provider text",
      );
      const colleague: ProviderMessageActor = {
        ...provider,
        providerPseudonymizedId: "provider-colleague",
      };

      await expect(
        editMessage(
          testPrismaClient,
          provider,
          application.id,
          fromStaff.id,
          "x",
        ),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(
        editMessage(
          testPrismaClient,
          staff,
          application.id,
          fromProvider.id,
          "x",
        ),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(
        editMessage(
          testPrismaClient,
          colleague,
          application.id,
          fromProvider.id,
          "x",
        ),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    });

    it("marks a read message unread again when its text changes", async () => {
      const { application, staffLocator, providerLocator } = await seed();
      const posted = await postMessage(
        testPrismaClient,
        staff,
        staffLocator,
        "Hello",
      );
      await markThreadRead(
        testPrismaClient,
        provider,
        providerLocator,
        new Date(),
      );

      await editMessage(
        testPrismaClient,
        staff,
        application.id,
        posted.id,
        "Hello, can you also send the lease?",
      );

      await expect(
        getUnreadCount(testPrismaClient, provider, providerLocator),
      ).resolves.toEqual({ unreadCount: 1 });
    });

    it("leaves a read message read when the text is unchanged", async () => {
      const { application, staffLocator, providerLocator } = await seed();
      const posted = await postMessage(
        testPrismaClient,
        staff,
        staffLocator,
        "Hello",
      );
      await markThreadRead(
        testPrismaClient,
        provider,
        providerLocator,
        new Date(),
      );

      await editMessage(
        testPrismaClient,
        staff,
        application.id,
        posted.id,
        "Hello",
      );

      await expect(
        getUnreadCount(testPrismaClient, provider, providerLocator),
      ).resolves.toEqual({ unreadCount: 0 });
    });
  });

  describe("paging", () => {
    it("pages newest first with a cursor", async () => {
      const { staffLocator } = await seed();
      for (const body of ["a", "b", "c"]) {
        // eslint-disable-next-line no-await-in-loop -- order matters
        await postMessage(testPrismaClient, staff, staffLocator, body);
      }

      const first = await getThread(testPrismaClient, staff, staffLocator, {
        limit: 2,
      });
      expect(first.messages.map((message) => message.body)).toEqual(["c", "b"]);
      expect(first.nextCursor).not.toBeNull();

      const second = await getThread(testPrismaClient, staff, staffLocator, {
        limit: 2,
        cursor: first.nextCursor ?? undefined,
      });
      expect(second.messages.map((message) => message.body)).toEqual(["a"]);
      expect(second.nextCursor).toBeNull();
    });
  });
});
