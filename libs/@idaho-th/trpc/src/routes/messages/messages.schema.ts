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

import { z } from "zod";

import { THREAD_MESSAGE_MAX_LENGTH } from "~@idaho-th/shared";

export const messageBodySchema = z
  .string()
  .trim()
  .min(1, "Message is required")
  .max(THREAD_MESSAGE_MAX_LENGTH);

// tRPC's infinite queries send `direction` with every page; `.strict()` below
// would reject it if it were not declared here.
const pagingSchema = {
  cursor: z.string().uuid().optional(),
  limit: z.number().int().min(1).max(100).default(50),
  direction: z.enum(["forward", "backward"]).optional(),
};

// The `fetchedAt` of a thread page the server already served. Another instance may
// have stamped it, so allow some clock skew; the helper still caps it at server now.
export const SEEN_AT_CLOCK_SKEW_MS = 60_000;

const seenAtSchema = z
  .date()
  .refine(
    (seenAt) => seenAt.getTime() <= Date.now() + SEEN_AT_CLOCK_SKEW_MS,
    "seenAt cannot be in the future",
  );

const staffThreadKeySchema = {
  applicationId: z.string().uuid(),
  providerApplicationId: z.string().uuid(),
};

export const staffGetInboxSchema = z
  .object({
    applicationId: z.string().uuid(),
  })
  .strict();

export const staffGetThreadSchema = z
  .object({
    ...staffThreadKeySchema,
    ...pagingSchema,
  })
  .strict();

export const staffPostMessageSchema = z
  .object({
    ...staffThreadKeySchema,
    body: messageBodySchema,
  })
  .strict();

// Recipients are chosen by the server; the client never names them.
export const staffPostBroadcastSchema = z
  .object({
    applicationId: z.string().uuid(),
    body: messageBodySchema,
  })
  .strict();

export const staffMarkThreadReadSchema = z
  .object({
    ...staffThreadKeySchema,
    seenAt: seenAtSchema,
  })
  .strict();

export const providerGetThreadSchema = z
  .object({
    applicationId: z.string().uuid(),
    ...pagingSchema,
  })
  .strict();

export const providerPostMessageSchema = z
  .object({
    applicationId: z.string().uuid(),
    body: messageBodySchema,
  })
  .strict();

export const providerApplicationKeySchema = z
  .object({
    applicationId: z.string().uuid(),
  })
  .strict();

export const providerMarkThreadReadSchema = z
  .object({
    applicationId: z.string().uuid(),
    seenAt: seenAtSchema,
  })
  .strict();

export const editMessageSchema = z
  .object({
    applicationId: z.string().uuid(),
    messageId: z.string().uuid(),
    body: messageBodySchema,
  })
  .strict();
