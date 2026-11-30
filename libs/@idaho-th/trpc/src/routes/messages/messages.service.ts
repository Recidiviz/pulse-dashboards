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

import { ApplicationStage, type PrismaClient } from "~@idaho-th/prisma/client";
import { isActiveProviderSubStage } from "~@idaho-th/shared";
import {
  assertStaffCaseModifiable,
  assertStaffCaseNotDraft,
  isStaffCaseModifiable,
} from "~@idaho-th/trpc/routes/housing-common/housingApplication.errors";
import {
  HOUSING_APPLICATION_LOCK_TRANSACTION_OPTIONS,
  lockHousingApplicationForUpdate,
} from "~@idaho-th/trpc/routes/housing-common/housingApplication.helpers";
import { updateApplicationLastActivityAt } from "~@idaho-th/trpc/routes/timeline/timeline.events";

import {
  counterpartSenderTypeOf,
  countUnreadMessages,
  findEditableMessage,
  findStaffBroadcastContext,
  findStaffInbox,
  findThreadMessagesPage,
  getAuthorPseudonymizedId,
  getOrCreateMessagesThread,
  insertThreadMessage,
  mapThreadMessage,
  markThreadMessagesRead,
  MESSAGE_ERRORS,
  resolveThreadContext,
  senderTypeOf,
} from "./messages.helpers";
import { THREAD_MESSAGE_SELECT } from "./messages.selects";
import type {
  Inbox,
  MessageAccess,
  MessageActor,
  MessageThreadContext,
  ProviderMessageActor,
  StaffMessageActor,
  ThreadMessageItem,
  ThreadPage,
} from "./messages.types";

function deriveStageAccess(context: MessageThreadContext): MessageAccess {
  return {
    caseIsOpen: isStaffCaseModifiable(context.caseStage),
    providerSubStage: context.providerSubStage,
  };
}

type ThreadLocator = {
  applicationId: string;
  /** Staff name the provider match explicitly; a provider's is derived from its organization. */
  providerApplicationId?: string;
};

export async function getInbox(
  prisma: PrismaClient,
  staffPseudonymizedId: string,
  applicationId: string,
): Promise<Inbox> {
  return findStaffInbox(prisma, applicationId, staffPseudonymizedId);
}

/**
 * Newest first, across the plain, info-request and revoke threads. Reading is
 * allowed at every stage; only a draft is read-only.
 */
export async function getThread(
  prisma: PrismaClient,
  actor: MessageActor,
  locator: ThreadLocator,
  paging: { cursor?: string; limit: number },
): Promise<ThreadPage> {
  const context = await resolveThreadContext(
    prisma,
    actor,
    locator.applicationId,
    locator.providerApplicationId,
  );

  // Taken before the reads: anything written after it stays unread on mark-read.
  const fetchedAt = new Date();
  const [{ rows, nextCursor }, unreadCount] = await Promise.all([
    findThreadMessagesPage(
      prisma,
      context.providerApplicationId,
      paging.cursor,
      paging.limit,
    ),
    countUnreadMessages(
      prisma,
      context.providerApplicationId,
      counterpartSenderTypeOf(actor),
    ),
  ]);

  const access = deriveStageAccess(context);
  return {
    applicationId: context.applicationId,
    providerApplicationId: context.providerApplicationId,
    isReadOnly: context.caseStage === ApplicationStage.DRAFT,
    unreadCount,
    messages: rows.map((row) => mapThreadMessage(row, actor, access)),
    nextCursor,
    fetchedAt,
  };
}

/**
 * Either side may send the first message, at any stage but draft: follow-ups
 * after a release, decline or cancellation stay in the tool. A plain message
 * never changes the application's status, sub-stage or timeline; it only bumps
 * `lastActivityAt`.
 */
export async function postMessage(
  prisma: PrismaClient,
  actor: MessageActor,
  locator: ThreadLocator,
  body: string,
): Promise<ThreadMessageItem> {
  return prisma.$transaction(async (tx) => {
    await lockHousingApplicationForUpdate(tx, locator.applicationId);

    const context = await resolveThreadContext(
      tx,
      actor,
      locator.applicationId,
      locator.providerApplicationId,
    );
    assertStaffCaseNotDraft(context.caseStage);

    const threadId = await getOrCreateMessagesThread(
      tx,
      context.providerApplicationId,
    );
    const created = await insertThreadMessage(tx, { threadId, actor, body });
    await updateApplicationLastActivityAt(tx, context.applicationId);

    return mapThreadMessage(created, actor, deriveStageAccess(context));
  }, HOUSING_APPLICATION_LOCK_TRANSACTION_OPTIONS);
}

/**
 * One CM message to every provider still on the case (see
 * `isActiveProviderSubStage`), each in its own messages thread. The server alone
 * picks the recipients, and one transaction posts to all of them or none.
 */
export async function postBroadcast(
  prisma: PrismaClient,
  actor: StaffMessageActor,
  applicationId: string,
  body: string,
): Promise<{ recipientCount: number }> {
  return prisma.$transaction(async (tx) => {
    await lockHousingApplicationForUpdate(tx, applicationId);

    const application = await findStaffBroadcastContext(
      tx,
      applicationId,
      actor.staffPseudonymizedId,
    );
    if (application.sentToProvidersAt == null) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: MESSAGE_ERRORS.NOT_SENT_TO_PROVIDERS,
      });
    }
    // Unlike a one-thread message, a broadcast reaches every provider, so a
    // closed case can't start one.
    assertStaffCaseModifiable(application.staffApplication.stage);

    const recipients = application.providerApplications.filter(
      (providerApplication) =>
        isActiveProviderSubStage(providerApplication.subStage),
    );
    if (recipients.length === 0) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: MESSAGE_ERRORS.NO_BROADCAST_RECIPIENTS,
      });
    }

    for (const recipient of recipients) {
      // eslint-disable-next-line no-await-in-loop -- the transaction has one connection, so this runs sequentially anyway
      const threadId = await getOrCreateMessagesThread(tx, recipient.id);
      // eslint-disable-next-line no-await-in-loop -- needs the threadId above
      await insertThreadMessage(tx, { threadId, actor, body });
    }
    await updateApplicationLastActivityAt(tx, applicationId);

    return { recipientCount: recipients.length };
  }, HOUSING_APPLICATION_LOCK_TRANSACTION_OPTIONS);
}

/**
 * Opening a provider's conversation clears all of its threads. For a provider the read applies to
 * the whole organization: the rows are the organization's, not a person's.
 *
 * `seenAt` is the `fetchedAt` of the thread page the reader saw: a message sent
 * or edited after it was never on screen, so it stays unread.
 */
export async function markThreadRead(
  prisma: PrismaClient,
  actor: MessageActor,
  locator: ThreadLocator,
  seenAt: Date,
): Promise<{
  applicationId: string;
  providerApplicationId: string;
  markedReadCount: number;
  readAt: Date | null;
}> {
  const context = await resolveThreadContext(
    prisma,
    actor,
    locator.applicationId,
    locator.providerApplicationId,
  );
  const { count, readAt } = await markThreadMessagesRead(
    prisma,
    context.providerApplicationId,
    counterpartSenderTypeOf(actor),
    seenAt,
  );

  return {
    applicationId: context.applicationId,
    providerApplicationId: context.providerApplicationId,
    markedReadCount: count,
    readAt,
  };
}

/**
 * Only the sender edits, at any time while the case is open. The first edit
 * keeps the original text in the database; reads never return it. A changed
 * body marks the message unread again for the other side, as an info-request
 * edit does: an edit can add something the reader has not seen yet.
 */
export async function editMessage(
  prisma: PrismaClient,
  actor: MessageActor,
  applicationId: string,
  messageId: string,
  body: string,
): Promise<ThreadMessageItem> {
  return prisma.$transaction(async (tx) => {
    await lockHousingApplicationForUpdate(tx, applicationId);

    const message = await findEditableMessage(tx, messageId);
    const providerApplication = message?.thread.providerApplication;
    const application = providerApplication?.application;
    const staffApplication = application?.staffApplication;

    const inScope =
      message != null &&
      application?.id === applicationId &&
      staffApplication != null &&
      (actor.audience === "STAFF"
        ? staffApplication.staffPseudonymizedId === actor.staffPseudonymizedId
        : providerApplication?.providerId === actor.providerId);
    if (!inScope) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: MESSAGE_ERRORS.MESSAGE_NOT_FOUND,
      });
    }

    assertStaffCaseModifiable(staffApplication.stage);

    if (
      message.senderType !== senderTypeOf(actor) ||
      message.senderPseudonymizedId !== getAuthorPseudonymizedId(actor)
    ) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: MESSAGE_ERRORS.NOT_MESSAGE_SENDER,
      });
    }

    const updated = await tx.threadMessage.update({
      where: { id: messageId },
      data:
        body === message.body
          ? {}
          : {
              body,
              originalBody: message.originalBody ?? message.body,
              editedAt: new Date(),
              readAt: null,
            },
      select: THREAD_MESSAGE_SELECT,
    });
    // A plain message: no info request, so no sub-stage is needed.
    return mapThreadMessage(updated, actor, {
      caseIsOpen: true,
      providerSubStage: null,
    });
  }, HOUSING_APPLICATION_LOCK_TRANSACTION_OPTIONS);
}

export async function getUnreadCount(
  prisma: PrismaClient,
  actor: ProviderMessageActor | StaffMessageActor,
  locator: ThreadLocator,
): Promise<{ unreadCount: number }> {
  const context = await resolveThreadContext(
    prisma,
    actor,
    locator.applicationId,
    locator.providerApplicationId,
  );
  return {
    unreadCount: await countUnreadMessages(
      prisma,
      context.providerApplicationId,
      counterpartSenderTypeOf(actor),
    ),
  };
}
