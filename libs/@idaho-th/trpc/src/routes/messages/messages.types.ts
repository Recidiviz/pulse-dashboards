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

import type { z } from "zod";

import type {
  ApplicationStage,
  ApplicationSubStage,
  MessageSenderType,
  Prisma,
  PrismaClient,
} from "~@idaho-th/prisma/client";

import type {
  editMessageSchema,
  providerGetThreadSchema,
  providerPostMessageSchema,
  staffGetThreadSchema,
  staffPostMessageSchema,
} from "./messages.schema";
import type {
  EDITABLE_MESSAGE_SELECT,
  MESSAGE_FIELDS_SELECT,
  THREAD_MESSAGE_SELECT,
  TYPED_THREAD_SUMMARY_SELECT,
} from "./messages.selects";

export type DbClient = Prisma.TransactionClient | PrismaClient;

export type ThreadMessageRow = Prisma.ThreadMessageGetPayload<{
  select: typeof THREAD_MESSAGE_SELECT;
}>;

export type MessageFieldsRow = Prisma.ThreadMessageGetPayload<{
  select: typeof MESSAGE_FIELDS_SELECT;
}>;

/** What decides the per-caller flags on a message. */
export type MessageAccess = {
  caseIsOpen: boolean;
  /** Null where no info request can appear (a plain message's own result). */
  providerSubStage: ApplicationSubStage | null;
};

export type EditableMessageRow = Prisma.ThreadMessageGetPayload<{
  select: typeof EDITABLE_MESSAGE_SELECT;
}>;

/** What a typed thread's opening message is. Plain messages carry none. */
export type MessageTag = "INFO_REQUEST" | "REVOKE_REASON" | "DECLINE_REASON";

export type InfoRequestState = {
  /** Open until the CM replies, or the provider picks another response. */
  isOpen: boolean;
  /** Staff only, while the request is open. */
  canReply: boolean;
  /** The provider organization, while the request is open and Info Needed. */
  canEdit: boolean;
  /** The CM's one reply, shown under the request rather than in the list. */
  reply: ThreadMessageItem | null;
};

/** The open info request, for screens that show it outside the thread. */
export type OpenInfoRequest = {
  id: string;
  /** The provider's request text. */
  body: string;
  createdAt: Date;
  canReply: boolean;
  canEdit: boolean;
};

export type TypedThreadSummaryRow = Prisma.ProviderApplicationThreadGetPayload<{
  select: typeof TYPED_THREAD_SUMMARY_SELECT;
}>;

export type ThreadMessageItem = {
  id: string;
  senderType: MessageSenderType;
  body: string;
  editedAt: Date | null;
  readAt: Date | null;
  createdAt: Date;
  /** True for the caller's own messages, while the case is still open. */
  canEdit: boolean;
  /** True when the caller sent it (the person, not just their side). */
  isOwn: boolean;
  tag: MessageTag | null;
  /** Set only on an info request message. */
  infoRequest: InfoRequestState | null;
};

export type ThreadPage = {
  applicationId: string;
  providerApplicationId: string;
  /** The case is still a draft: the thread can be read but not written. */
  isReadOnly: boolean;
  unreadCount: number;
  messages: ThreadMessageItem[];
  nextCursor: string | null;
  /** Server time the page was read; sent back as `seenAt` on mark-read. */
  fetchedAt: Date;
};

export type InboxEntry = {
  providerApplicationId: string;
  providerId: string;
  providerName: string;
  stage: ApplicationStage;
  subStage: ApplicationSubStage;
  lastMessageAt: Date | null;
  lastMessageBody: string | null;
  unreadCount: number;
};

export type Inbox = {
  applicationId: string;
  entries: InboxEntry[];
  totalUnread: number;
};

/** Who a message thread call is made for. Sides are told apart by audience. */
export type StaffMessageActor = {
  audience: "STAFF";
  staffPseudonymizedId: string;
};
export type ProviderMessageActor = {
  audience: "PROVIDER";
  /** Verified active organization: what every provider scope is built from. */
  providerId: string;
  /** The person, recorded as the author. Never used for scoping. */
  providerPseudonymizedId: string;
};
export type MessageActor = StaffMessageActor | ProviderMessageActor;

/** A resolved, authorised thread location. */
export type MessageThreadContext = {
  applicationId: string;
  providerApplicationId: string;
  providerId: string;
  caseStage: ApplicationStage;
  /** This provider's own sub-stage: an info request is editable only on INFO_NEEDED. */
  providerSubStage: ApplicationSubStage;
};

export type StaffGetThreadInput = z.infer<typeof staffGetThreadSchema>;
export type StaffPostMessageInput = z.infer<typeof staffPostMessageSchema>;
export type ProviderGetThreadInput = z.infer<typeof providerGetThreadSchema>;
export type ProviderPostMessageInput = z.infer<
  typeof providerPostMessageSchema
>;
export type EditMessageInput = z.infer<typeof editMessageSchema>;
