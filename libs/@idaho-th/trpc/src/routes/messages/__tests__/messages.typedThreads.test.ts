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
} from "~@idaho-th/prisma/client";
import { PROVIDER_RESPONSE_TYPE } from "~@idaho-th/shared";
import { postStaffInfoReply } from "~@idaho-th/trpc/routes/infoRequest/infoRequest.service";
import { seedProviderReviewApplication } from "~@idaho-th/trpc/routes/providerResponse/__tests__/providerResponse.fixtures";
import { submitProviderApplicationResponse } from "~@idaho-th/trpc/routes/providerResponse/providerResponse.service";
import {
  seedProviderUserWithHousingProviders,
  TEST_PROVIDER_PSEUDONYMIZED_ID,
  TEST_STAFF_PSEUDONYMIZED_ID,
} from "~@idaho-th/trpc/test/factories";
import { testPrismaClient } from "~@idaho-th/trpc/test/setup";

import {
  getInbox,
  getThread,
  getUnreadCount,
  markThreadRead,
  postMessage,
} from "../messages.service";
import type {
  ProviderMessageActor,
  StaffMessageActor,
} from "../messages.types";

const PAGE = { limit: 50 };
const REVOKE_REASON = "The bed is no longer available";
const INFO_REQUEST = "Please send the medication list";
const CM_REPLY = "The medication list is attached";

/**
 * Info requests and revoke reasons live in their own threads but read as one
 * conversation with the plain MESSAGES thread.
 */
describe("messages across typed threads", () => {
  let provider: ProviderMessageActor;
  const staff: StaffMessageActor = {
    audience: "STAFF",
    staffPseudonymizedId: TEST_STAFF_PSEUDONYMIZED_ID,
  };

  beforeEach(async () => {
    const { housingProviders } =
      await seedProviderUserWithHousingProviders(testPrismaClient);
    provider = {
      audience: "PROVIDER",
      providerId: housingProviders[0].id,
      providerPseudonymizedId: TEST_PROVIDER_PSEUDONYMIZED_ID,
    };
  });

  /** A revoke, then an info request, then a plain message from the CM. */
  async function seedConversation() {
    const { application, providerApplication } =
      await seedProviderReviewApplication(
        testPrismaClient,
        provider.providerId,
        { subStage: ApplicationSubStage.CONDITIONALLY_APPROVED },
      );
    const respond = (
      response: Parameters<typeof submitProviderApplicationResponse>[3],
      message: string,
    ) =>
      submitProviderApplicationResponse(
        testPrismaClient,
        provider,
        application.id,
        response,
        message,
      );
    const staffLocator = {
      applicationId: application.id,
      providerApplicationId: providerApplication.id,
    };

    await respond(
      PROVIDER_RESPONSE_TYPE.REVOKE_CONDITIONAL_APPROVAL,
      REVOKE_REASON,
    );
    await respond(PROVIDER_RESPONSE_TYPE.INFO_NEEDED, INFO_REQUEST);
    await postMessage(testPrismaClient, staff, staffLocator, "Looking now");

    const reply = () =>
      postStaffInfoReply(
        testPrismaClient,
        TEST_STAFF_PSEUDONYMIZED_ID,
        application.id,
        providerApplication.id,
        CM_REPLY,
      );
    return {
      staffLocator,
      providerLocator: { applicationId: application.id },
      reply,
    };
  }

  it("reads one newest-first list with a tag on each typed opening message", async () => {
    const { staffLocator } = await seedConversation();

    const page = await getThread(testPrismaClient, staff, staffLocator, PAGE);

    expect(page.messages.map((message) => [message.body, message.tag])).toEqual(
      [
        ["Looking now", null],
        [INFO_REQUEST, "INFO_REQUEST"],
        [REVOKE_REASON, "REVOKE_REASON"],
      ],
    );
    expect(page.messages[2].infoRequest).toBeNull();
  });

  it("tags a decline reason and leaves regular messages untagged", async () => {
    const { application, providerApplication } =
      await seedProviderReviewApplication(
        testPrismaClient,
        provider.providerId,
      );
    const staffLocator = {
      applicationId: application.id,
      providerApplicationId: providerApplication.id,
    };
    await submitProviderApplicationResponse(
      testPrismaClient,
      provider,
      application.id,
      PROVIDER_RESPONSE_TYPE.DECLINE,
      "No beds available",
    );
    await postMessage(testPrismaClient, staff, staffLocator, "Understood");

    const page = await getThread(testPrismaClient, staff, staffLocator, PAGE);

    expect(page.messages.map((message) => [message.body, message.tag])).toEqual(
      [
        ["Understood", null],
        ["No beds available", "DECLINE_REASON"],
      ],
    );
  });

  it("lets only staff reply and only the provider edit an open request", async () => {
    const { staffLocator, providerLocator } = await seedConversation();

    const staffPage = await getThread(
      testPrismaClient,
      staff,
      staffLocator,
      PAGE,
    );
    const providerPage = await getThread(
      testPrismaClient,
      provider,
      providerLocator,
      PAGE,
    );

    expect(staffPage.messages[1].infoRequest).toEqual({
      isOpen: true,
      canReply: true,
      canEdit: false,
      reply: null,
    });
    expect(providerPage.messages[1].infoRequest).toMatchObject({
      isOpen: true,
      canReply: false,
      canEdit: true,
    });
    // Typed messages change through their own routes, never a plain edit.
    expect(providerPage.messages[1].canEdit).toBe(false);
  });

  it("does not offer an edit on an open request once the case is closed", async () => {
    const { staffLocator, providerLocator } = await seedConversation();
    // Legacy data: the messaging migration leaves closed cases on INFO_NEEDED.
    await testPrismaClient.staffHousingApplication.update({
      where: { applicationId: staffLocator.applicationId },
      data: { stage: ApplicationStage.CLOSED },
    });

    const page = await getThread(
      testPrismaClient,
      provider,
      providerLocator,
      PAGE,
    );

    expect(page.messages[1].infoRequest).toMatchObject({
      isOpen: true,
      canEdit: false,
    });
  });

  it("does not offer a reply once the provider has left INFO_NEEDED", async () => {
    const { staffLocator } = await seedConversation();
    // A request left OPEN on a provider cancelled by the home plan (pre-fix data).
    await testPrismaClient.providerHousingApplication.update({
      where: { id: staffLocator.providerApplicationId },
      data: { subStage: ApplicationSubStage.CANCELED },
    });

    const page = await getThread(testPrismaClient, staff, staffLocator, PAGE);

    expect(page.messages[1].infoRequest).toMatchObject({
      isOpen: true,
      canReply: false,
    });
  });

  it("nests the CM's reply under the request instead of listing it", async () => {
    const { staffLocator, providerLocator, reply } = await seedConversation();
    await reply();

    const page = await getThread(
      testPrismaClient,
      provider,
      providerLocator,
      PAGE,
    );

    expect(page.messages.map((message) => message.body)).not.toContain(
      CM_REPLY,
    );
    expect(page.messages[1].infoRequest).toMatchObject({
      isOpen: false,
      canEdit: false,
      reply: { body: CM_REPLY, readAt: null, tag: null },
    });
    const staffPage = await getThread(
      testPrismaClient,
      staff,
      staffLocator,
      PAGE,
    );
    expect(staffPage.messages[1].infoRequest?.canReply).toBe(false);
  });

  it("counts and clears unread messages from every thread type", async () => {
    const { staffLocator, providerLocator, reply } = await seedConversation();
    await reply();

    // CM: the revoke reason and the request. Provider: the plain message and the reply.
    await expect(
      getUnreadCount(testPrismaClient, staff, staffLocator),
    ).resolves.toEqual({ unreadCount: 2 });
    await expect(
      getUnreadCount(testPrismaClient, provider, providerLocator),
    ).resolves.toEqual({ unreadCount: 2 });
    await expect(
      getInbox(
        testPrismaClient,
        TEST_STAFF_PSEUDONYMIZED_ID,
        staffLocator.applicationId,
      ),
    ).resolves.toMatchObject({ totalUnread: 2 });

    await expect(
      markThreadRead(testPrismaClient, provider, providerLocator, new Date()),
    ).resolves.toMatchObject({ markedReadCount: 2 });
    await expect(
      getUnreadCount(testPrismaClient, provider, providerLocator),
    ).resolves.toEqual({ unreadCount: 0 });
  });

  it("previews the CM's reply in the inbox when it is the newest message", async () => {
    const { staffLocator, reply } = await seedConversation();
    await reply();

    const inbox = await getInbox(
      testPrismaClient,
      TEST_STAFF_PSEUDONYMIZED_ID,
      staffLocator.applicationId,
    );

    expect(inbox.entries[0]).toMatchObject({ lastMessageBody: CM_REPLY });
  });
});
