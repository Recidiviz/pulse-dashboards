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
  providerProcedure,
  router,
  staffProcedure,
} from "~@idaho-th/trpc/init";

import { providerActor, staffActor } from "./messages.helpers";
import {
  editMessageSchema,
  providerApplicationKeySchema,
  providerGetThreadSchema,
  providerMarkThreadReadSchema,
  providerPostMessageSchema,
  staffGetInboxSchema,
  staffGetThreadSchema,
  staffMarkThreadReadSchema,
  staffPostBroadcastSchema,
  staffPostMessageSchema,
} from "./messages.schema";
import {
  editMessage,
  getInbox,
  getThread,
  getUnreadCount,
  markThreadRead,
  postBroadcast,
  postMessage,
} from "./messages.service";

const staffMessagesRouter = router({
  getInbox: staffProcedure
    .input(staffGetInboxSchema)
    .query(({ ctx, input }) =>
      getInbox(ctx.prisma, ctx.staffPseudonymizedId, input.applicationId),
    ),

  getThread: staffProcedure
    .input(staffGetThreadSchema)
    .query(({ ctx, input }) =>
      getThread(ctx.prisma, staffActor(ctx.staffPseudonymizedId), input, {
        cursor: input.cursor,
        limit: input.limit,
      }),
    ),

  postMessage: staffProcedure
    .input(staffPostMessageSchema)
    .mutation(({ ctx, input }) =>
      postMessage(
        ctx.prisma,
        staffActor(ctx.staffPseudonymizedId),
        input,
        input.body,
      ),
    ),

  postBroadcast: staffProcedure
    .input(staffPostBroadcastSchema)
    .mutation(({ ctx, input }) =>
      postBroadcast(
        ctx.prisma,
        staffActor(ctx.staffPseudonymizedId),
        input.applicationId,
        input.body,
      ),
    ),

  markThreadRead: staffProcedure
    .input(staffMarkThreadReadSchema)
    .mutation(({ ctx, input }) =>
      markThreadRead(
        ctx.prisma,
        staffActor(ctx.staffPseudonymizedId),
        input,
        input.seenAt,
      ),
    ),

  editMessage: staffProcedure
    .input(editMessageSchema)
    .mutation(({ ctx, input }) =>
      editMessage(
        ctx.prisma,
        staffActor(ctx.staffPseudonymizedId),
        input.applicationId,
        input.messageId,
        input.body,
      ),
    ),
});

const providerMessagesRouter = router({
  getThread: providerProcedure
    .input(providerGetThreadSchema)
    .query(({ ctx, input }) =>
      getThread(
        ctx.prisma,
        providerActor(ctx.providerId, ctx.providerPseudonymizedId),
        input,
        { cursor: input.cursor, limit: input.limit },
      ),
    ),

  postMessage: providerProcedure
    .input(providerPostMessageSchema)
    .mutation(({ ctx, input }) =>
      postMessage(
        ctx.prisma,
        providerActor(ctx.providerId, ctx.providerPseudonymizedId),
        input,
        input.body,
      ),
    ),

  markThreadRead: providerProcedure
    .input(providerMarkThreadReadSchema)
    .mutation(({ ctx, input }) =>
      markThreadRead(
        ctx.prisma,
        providerActor(ctx.providerId, ctx.providerPseudonymizedId),
        input,
        input.seenAt,
      ),
    ),

  editMessage: providerProcedure
    .input(editMessageSchema)
    .mutation(({ ctx, input }) =>
      editMessage(
        ctx.prisma,
        providerActor(ctx.providerId, ctx.providerPseudonymizedId),
        input.applicationId,
        input.messageId,
        input.body,
      ),
    ),

  getUnreadCount: providerProcedure
    .input(providerApplicationKeySchema)
    .query(({ ctx, input }) =>
      getUnreadCount(
        ctx.prisma,
        providerActor(ctx.providerId, ctx.providerPseudonymizedId),
        input,
      ),
    ),
});

export const messagesRouter = router({
  staff: staffMessagesRouter,
  provider: providerMessagesRouter,
});
