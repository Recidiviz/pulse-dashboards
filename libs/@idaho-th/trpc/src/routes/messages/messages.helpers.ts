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

import {
  ApplicationSubStage,
  MessageSenderType,
  ThreadStatus,
  ThreadType,
} from "~@idaho-th/prisma/client";
import { HOUSING_APPLICATION_ERRORS } from "~@idaho-th/shared";
import {
  HOUSING_APPLICATION_NOT_FOUND,
  throwHousingApplicationNotFound,
} from "~@idaho-th/trpc/routes/housing-common/housingApplication.errors";
import {
  buildApplicationWhereForProvider,
  buildApplicationWhereForStaff,
  requireProviderOwnedApplication,
  requireStaffOwnsApplication,
} from "~@idaho-th/trpc/routes/housing-common/housingApplication.helpers";

import {
  EDITABLE_MESSAGE_SELECT,
  INBOX_SELECT,
  MAIN_LIST_MESSAGE_WHERE,
  MESSAGES_THREAD_WHERE,
  PROVIDER_THREAD_CONTEXT_SELECT,
  STAFF_BROADCAST_CONTEXT_SELECT,
  STAFF_THREAD_CONTEXT_SELECT,
  THREAD_MESSAGE_ORDER_BY,
  THREAD_MESSAGE_SELECT,
} from "./messages.selects";
import type {
  DbClient,
  EditableMessageRow,
  Inbox,
  InfoRequestState,
  MessageAccess,
  MessageActor,
  MessageFieldsRow,
  MessageTag,
  MessageThreadContext,
  OpenInfoRequest,
  ProviderMessageActor,
  StaffMessageActor,
  ThreadMessageItem,
  ThreadMessageRow,
  TypedThreadSummaryRow,
} from "./messages.types";

export const MESSAGE_ERRORS = {
  NOT_SENT_TO_PROVIDERS: HOUSING_APPLICATION_ERRORS.NOT_SENT_TO_PROVIDERS,
  MESSAGE_NOT_FOUND: "Message not found",
  NOT_MESSAGE_SENDER: "Only the sender can edit a message",
  NO_BROADCAST_RECIPIENTS: HOUSING_APPLICATION_ERRORS.NO_ACTIVE_PROVIDERS,
} as const;

export function staffActor(staffPseudonymizedId: string): StaffMessageActor {
  return { audience: "STAFF", staffPseudonymizedId };
}

export function providerActor(
  providerId: string,
  providerPseudonymizedId: string,
): ProviderMessageActor {
  return { audience: "PROVIDER", providerId, providerPseudonymizedId };
}

/** The side a message is *from*, as stored on the row. */
export function senderTypeOf(actor: MessageActor): MessageSenderType {
  return actor.audience === "STAFF"
    ? MessageSenderType.STAFF
    : MessageSenderType.PROVIDER;
}

/** The side whose messages the actor reads (and clears as unread). */
export function counterpartSenderTypeOf(
  actor: MessageActor,
): MessageSenderType {
  return actor.audience === "STAFF"
    ? MessageSenderType.PROVIDER
    : MessageSenderType.STAFF;
}

/** The person recorded as author. Attribution only — never a scope. */
export function getAuthorPseudonymizedId(actor: MessageActor): string {
  return actor.audience === "STAFF"
    ? actor.staffPseudonymizedId
    : actor.providerPseudonymizedId;
}

/**
 * Resolves and authorises one thread location for the caller. The only place a
 * messaging read or write is scoped:
 * - staff must own the application, and it must have been sent to providers;
 * - a provider reaches only the match of its own verified organization, so the
 *   `providerApplicationId` of a staff call can never be supplied by a provider.
 *
 * It does not check the case stage: reads are always allowed, writes assert
 * the stage they need from `context.caseStage` themselves.
 */
export async function resolveThreadContext(
  client: DbClient,
  actor: MessageActor,
  applicationId: string,
  staffProviderApplicationId?: string,
): Promise<MessageThreadContext> {
  if (actor.audience === "STAFF") {
    if (staffProviderApplicationId == null) {
      throwHousingApplicationNotFound(
        HOUSING_APPLICATION_NOT_FOUND.PROVIDER_APPLICATION,
      );
    }
    const providerApplicationId = staffProviderApplicationId;
    const application = await client.housingApplication.findFirst({
      where: {
        ...buildApplicationWhereForStaff(
          applicationId,
          actor.staffPseudonymizedId,
        ),
        providerApplications: { some: { id: providerApplicationId } },
      },
      select: STAFF_THREAD_CONTEXT_SELECT(providerApplicationId),
    });
    requireStaffOwnsApplication(application, actor.staffPseudonymizedId);

    if (application.sentToProvidersAt == null) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: MESSAGE_ERRORS.NOT_SENT_TO_PROVIDERS,
      });
    }
    const providerApplication = application.providerApplications[0];
    if (providerApplication == null || application.staffApplication == null) {
      throwHousingApplicationNotFound(
        HOUSING_APPLICATION_NOT_FOUND.PROVIDER_APPLICATION,
      );
    }

    return {
      applicationId: application.id,
      providerApplicationId: providerApplication.id,
      providerId: providerApplication.providerId,
      caseStage: application.staffApplication.stage,
      providerSubStage: providerApplication.subStage,
    };
  }

  const application = await client.housingApplication.findFirst({
    where: buildApplicationWhereForProvider(applicationId, actor.providerId),
    select: PROVIDER_THREAD_CONTEXT_SELECT(actor.providerId),
  });
  if (application == null || application.staffApplication == null) {
    throwHousingApplicationNotFound(
      HOUSING_APPLICATION_NOT_FOUND.PROVIDER_APPLICATION_FOR_PROVIDER,
    );
  }
  const providerApplication = requireProviderOwnedApplication(
    application.providerApplications,
  );

  return {
    applicationId: application.id,
    providerApplicationId: providerApplication.id,
    providerId: providerApplication.providerId,
    // The case's stage, not this provider's own: a provider that declined can
    // still be messaged while the case is open.
    caseStage: application.staffApplication.stage,
    providerSubStage: providerApplication.subStage,
  };
}

export async function findMessagesThreadId(
  client: DbClient,
  providerApplicationId: string,
): Promise<string | null> {
  const thread = await client.providerApplicationThread.findFirst({
    where: { providerApplicationId, ...MESSAGES_THREAD_WHERE },
    select: { id: true },
  });
  return thread?.id ?? null;
}

/**
 * One MESSAGES thread per provider application. Callers hold the application
 * row lock, which is what keeps two concurrent first messages from creating
 * two threads — there is deliberately no partial unique index.
 */
export async function getOrCreateMessagesThread(
  tx: DbClient,
  providerApplicationId: string,
): Promise<string> {
  const existing = await findMessagesThreadId(tx, providerApplicationId);
  if (existing != null) {
    return existing;
  }
  const created = await tx.providerApplicationThread.create({
    // status stays null: a messages thread has no lifecycle.
    data: { providerApplicationId, ...MESSAGES_THREAD_WHERE },
    select: { id: true },
  });
  return created.id;
}

export async function insertThreadMessage(
  tx: DbClient,
  input: {
    id?: string;
    threadId: string;
    actor: MessageActor;
    body: string;
  },
): Promise<ThreadMessageRow> {
  return tx.threadMessage.create({
    data: {
      id: input.id,
      threadId: input.threadId,
      senderType: senderTypeOf(input.actor),
      senderPseudonymizedId: getAuthorPseudonymizedId(input.actor),
      body: input.body,
    },
    select: THREAD_MESSAGE_SELECT,
  });
}

/**
 * One newest-first list across the provider application's conversation
 * threads. A CM's info-request reply is left out: it is nested under its request.
 */
export async function findThreadMessagesPage(
  client: DbClient,
  providerApplicationId: string,
  cursor: string | undefined,
  limit: number,
): Promise<{ rows: ThreadMessageRow[]; nextCursor: string | null }> {
  const rows = await client.threadMessage.findMany({
    where: {
      ...MAIN_LIST_MESSAGE_WHERE,
      thread: { providerApplicationId },
    },
    select: THREAD_MESSAGE_SELECT,
    orderBy: THREAD_MESSAGE_ORDER_BY,
    take: limit + 1,
    ...(cursor != null ? { cursor: { id: cursor }, skip: 1 } : {}),
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  return {
    rows: page,
    nextCursor: hasMore ? page.at(-1)?.id ?? null : null,
  };
}

function isOwnMessage(row: MessageFieldsRow, actor: MessageActor): boolean {
  return (
    row.senderType === senderTypeOf(actor) &&
    row.senderPseudonymizedId === getAuthorPseudonymizedId(actor)
  );
}

/** A message with no actions of its own: an info request's nested reply. */
function mapMessageFields(
  row: MessageFieldsRow,
  actor: MessageActor,
): ThreadMessageItem {
  return {
    id: row.id,
    senderType: row.senderType,
    body: row.body,
    editedAt: row.editedAt,
    readAt: row.readAt,
    createdAt: row.createdAt,
    isOwn: isOwnMessage(row, actor),
    canEdit: false,
    tag: null,
    infoRequest: null,
  };
}

/** Typed threads hold one provider message, so it is always the opening one. */
function getMessageTag(row: ThreadMessageRow): MessageTag | null {
  if (row.senderType !== MessageSenderType.PROVIDER) return null;
  if (row.thread.type === ThreadType.INFO_REQUEST) return "INFO_REQUEST";
  if (row.thread.type === ThreadType.CONDITIONAL_APPROVAL_REVOKED) {
    return "REVOKE_REASON";
  }
  if (row.thread.type === ThreadType.DECLINED) return "DECLINE_REASON";
  return null;
}

/**
 * The one definition of who may act on an info request. Mirrors the reply and
 * edit guards: a request left OPEN on a provider that has since moved on (e.g.
 * cancelled by a home plan) can be neither answered nor edited.
 */
function getInfoRequestPermissions(
  isOpen: boolean,
  audience: MessageActor["audience"],
  access: MessageAccess,
): Pick<InfoRequestState, "canReply" | "canEdit"> {
  const isActionable =
    isOpen &&
    access.caseIsOpen &&
    access.providerSubStage === ApplicationSubStage.INFO_NEEDED;
  return {
    canReply: audience === "STAFF" && isActionable,
    canEdit: audience === "PROVIDER" && isActionable,
  };
}

function getInfoRequestState(
  row: ThreadMessageRow,
  actor: MessageActor,
  access: MessageAccess,
): InfoRequestState {
  const isOpen = row.thread.status === ThreadStatus.OPEN;
  const reply = row.thread.messages[0];
  return {
    isOpen,
    ...getInfoRequestPermissions(isOpen, actor.audience, access),
    reply: reply != null ? mapMessageFields(reply, actor) : null,
  };
}

/** The open info request among a provider application's typed threads, if any. */
export function toOpenInfoRequest(
  threads: TypedThreadSummaryRow[],
  audience: MessageActor["audience"],
  access: MessageAccess,
): OpenInfoRequest | null {
  const thread = threads.find(
    (candidate) =>
      candidate.type === ThreadType.INFO_REQUEST &&
      candidate.status === ThreadStatus.OPEN,
  );
  const request = thread?.messages[0];
  if (thread == null || request == null) return null;

  return {
    id: thread.id,
    body: request.body,
    createdAt: request.createdAt,
    ...getInfoRequestPermissions(true, audience, access),
  };
}

export function mapThreadMessage(
  row: ThreadMessageRow,
  actor: MessageActor,
  access: MessageAccess,
): ThreadMessageItem {
  const tag = getMessageTag(row);
  const isPlainMessage = row.thread.type === ThreadType.MESSAGES;
  const message = mapMessageFields(row, actor);

  return {
    ...message,
    // Typed messages are changed through their own routes, never a plain edit.
    canEdit: message.isOwn && access.caseIsOpen && isPlainMessage,
    tag,
    infoRequest:
      tag === "INFO_REQUEST" ? getInfoRequestState(row, actor, access) : null,
  };
}

/** Unread messages from the other side across one provider application's threads. */
export async function countUnreadMessages(
  client: DbClient,
  providerApplicationId: string,
  unreadFrom: MessageSenderType,
): Promise<number> {
  return client.threadMessage.count({
    where: {
      senderType: unreadFrom,
      readAt: null,
      thread: { providerApplicationId },
    },
  });
}

/** Unread messages from the other side, per thread, across one application. */
export async function countUnreadByThread(
  client: DbClient,
  applicationId: string,
  unreadFrom: MessageSenderType,
): Promise<Map<string, number>> {
  const groups = await client.threadMessage.groupBy({
    by: ["threadId"],
    where: {
      senderType: unreadFrom,
      readAt: null,
      thread: { providerApplication: { applicationId } },
    },
    _count: { _all: true },
  });
  return new Map(groups.map((group) => [group.threadId, group._count._all]));
}

/**
 * Marks the other side's unread messages in one provider application's
 * conversation threads read, in a single idempotent update: re-opening a read thread changes
 * nothing, and a thread that does not exist yet matches no rows. Only messages
 * created and last edited by `seenAt` are covered.
 */
export async function markThreadMessagesRead(
  client: DbClient,
  providerApplicationId: string,
  unreadFrom: MessageSenderType,
  seenAt: Date,
): Promise<{ count: number; readAt: Date | null }> {
  const readAt = new Date();
  // seenAt may run slightly ahead of this clock (skew tolerance); never reach past server now.
  const cutoff = seenAt < readAt ? seenAt : readAt;
  const { count } = await client.threadMessage.updateMany({
    where: {
      senderType: unreadFrom,
      readAt: null,
      thread: { providerApplicationId },
      createdAt: { lte: cutoff },
      OR: [{ editedAt: null }, { editedAt: { lte: cutoff } }],
    },
    data: { readAt },
  });
  return { count, readAt: count > 0 ? readAt : null };
}

export async function findStaffInbox(
  client: DbClient,
  applicationId: string,
  staffPseudonymizedId: string,
): Promise<Inbox> {
  const application = await client.housingApplication.findFirst({
    where: buildApplicationWhereForStaff(applicationId, staffPseudonymizedId),
    select: INBOX_SELECT,
  });
  requireStaffOwnsApplication(application, staffPseudonymizedId);

  const unreadByThread = await countUnreadByThread(
    client,
    applicationId,
    MessageSenderType.PROVIDER,
  );

  const entries = application.providerApplications
    .map((providerApplication) => {
      const { threads } = providerApplication;
      // Newest message across the provider's threads, an info-request reply included.
      const [lastMessage] = threads
        .flatMap((thread) => thread.messages)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      const unreadCount = threads.reduce(
        (total, thread) => total + (unreadByThread.get(thread.id) ?? 0),
        0,
      );
      return {
        providerApplicationId: providerApplication.id,
        providerId: providerApplication.providerId,
        providerName: providerApplication.provider.name,
        stage: providerApplication.stage,
        subStage: providerApplication.subStage,
        lastMessageAt: lastMessage?.createdAt ?? null,
        lastMessageBody: lastMessage?.body ?? null,
        unreadCount,
      };
    })
    .sort((a, b) => {
      const aTime = a.lastMessageAt?.getTime() ?? 0;
      const bTime = b.lastMessageAt?.getTime() ?? 0;
      return bTime - aTime || a.providerName.localeCompare(b.providerName);
    });

  return {
    applicationId,
    entries,
    totalUnread: entries.reduce((total, entry) => total + entry.unreadCount, 0),
  };
}

/** The case a CM broadcasts on, with its provider applications; scoped to the CM. */
export async function findStaffBroadcastContext(
  client: DbClient,
  applicationId: string,
  staffPseudonymizedId: string,
) {
  const application = await client.housingApplication.findFirst({
    where: buildApplicationWhereForStaff(applicationId, staffPseudonymizedId),
    select: STAFF_BROADCAST_CONTEXT_SELECT,
  });
  requireStaffOwnsApplication(application, staffPseudonymizedId);

  const { staffApplication } = application;
  if (staffApplication == null) {
    throwHousingApplicationNotFound(
      HOUSING_APPLICATION_NOT_FOUND.STAFF_APPLICATION,
    );
  }
  return { ...application, staffApplication };
}

export async function findEditableMessage(
  client: DbClient,
  messageId: string,
): Promise<EditableMessageRow | null> {
  return client.threadMessage.findFirst({
    where: { id: messageId, thread: MESSAGES_THREAD_WHERE },
    select: EDITABLE_MESSAGE_SELECT,
  });
}
