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
  MessageSenderType,
  type Prisma,
  ThreadType,
} from "~@idaho-th/prisma/client";

/** The plain conversation thread: the only one the composer and edits write to. */
export const MESSAGES_THREAD_WHERE = { type: ThreadType.MESSAGES } as const;

/** The CM's answer inside an info request: shown under the request, not in the list. */
const INFO_REQUEST_REPLY_WHERE = {
  senderType: MessageSenderType.STAFF,
  thread: { type: ThreadType.INFO_REQUEST },
} satisfies Prisma.ThreadMessageWhereInput;

export const MAIN_LIST_MESSAGE_WHERE = {
  NOT: INFO_REQUEST_REPLY_WHERE,
} satisfies Prisma.ThreadMessageWhereInput;

/** `originalBody` is deliberately absent: the pre-edit text is never returned. */
export const MESSAGE_FIELDS_SELECT = {
  id: true,
  senderType: true,
  senderPseudonymizedId: true,
  body: true,
  editedAt: true,
  readAt: true,
  createdAt: true,
} satisfies Prisma.ThreadMessageSelect;

/**
 * A message plus what its thread says about it: the type (for the tag), the
 * status (open request or not) and, for an info request, the CM's one reply.
 * The reply filter matches nothing in other thread types.
 */
export const THREAD_MESSAGE_SELECT = {
  ...MESSAGE_FIELDS_SELECT,
  thread: {
    select: {
      type: true,
      status: true,
      messages: {
        where: INFO_REQUEST_REPLY_WHERE,
        orderBy: { createdAt: "asc" },
        take: 1,
        select: MESSAGE_FIELDS_SELECT,
      },
    },
  },
} satisfies Prisma.ThreadMessageSelect;

/**
 * A typed thread with only its opening provider message (the request, revoke
 * or decline reason), so the payload does not grow with the conversation.
 */
export const TYPED_THREAD_SUMMARY_SELECT = {
  id: true,
  type: true,
  status: true,
  messages: {
    where: { senderType: MessageSenderType.PROVIDER },
    orderBy: { createdAt: "asc" },
    take: 1,
    select: { body: true, createdAt: true },
  },
} satisfies Prisma.ProviderApplicationThreadSelect;

export const THREAD_MESSAGE_ORDER_BY = [
  { createdAt: "desc" },
  { id: "desc" },
] satisfies Prisma.ThreadMessageOrderByWithRelationInput[];

export const STAFF_THREAD_CONTEXT_SELECT = (providerApplicationId: string) =>
  ({
    id: true,
    sentToProvidersAt: true,
    staffApplication: {
      select: { staffPseudonymizedId: true, stage: true },
    },
    providerApplications: {
      where: { id: providerApplicationId },
      select: { id: true, providerId: true, subStage: true },
    },
  }) satisfies Prisma.HousingApplicationSelect;

export const STAFF_BROADCAST_CONTEXT_SELECT = {
  id: true,
  sentToProvidersAt: true,
  staffApplication: {
    select: { staffPseudonymizedId: true, stage: true },
  },
  providerApplications: {
    select: { id: true, subStage: true },
  },
} satisfies Prisma.HousingApplicationSelect;

export const PROVIDER_THREAD_CONTEXT_SELECT = (providerId: string) =>
  ({
    id: true,
    staffApplication: { select: { stage: true } },
    providerApplications: {
      where: { providerId },
      select: { id: true, providerId: true, subStage: true },
    },
  }) satisfies Prisma.HousingApplicationSelect;

export const INBOX_SELECT = {
  id: true,
  staffApplication: {
    select: { staffPseudonymizedId: true },
  },
  providerApplications: {
    select: {
      id: true,
      providerId: true,
      stage: true,
      subStage: true,
      provider: { select: { name: true } },
      threads: {
        select: {
          id: true,
          messages: {
            orderBy: THREAD_MESSAGE_ORDER_BY,
            take: 1,
            select: { createdAt: true, body: true },
          },
        },
      },
    },
  },
} satisfies Prisma.HousingApplicationSelect;

export const EDITABLE_MESSAGE_SELECT = {
  id: true,
  body: true,
  originalBody: true,
  senderType: true,
  senderPseudonymizedId: true,
  thread: {
    select: {
      type: true,
      providerApplication: {
        select: {
          providerId: true,
          application: {
            select: {
              id: true,
              staffApplication: {
                select: { staffPseudonymizedId: true, stage: true },
              },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.ThreadMessageSelect;
