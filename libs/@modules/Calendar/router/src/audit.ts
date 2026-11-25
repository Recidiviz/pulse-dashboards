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

import { createHash } from "node:crypto";

import type { TRPCError } from "@trpc/server";

import { createLogger } from "~server-setup-plugin";

/**
 * The Calendar's audit log. Its entries are structured JSON that Cloud
 * Logging parses, under the component "calendar.audit".
 */
export const calendarAuditLogger = createLogger("calendar.audit");

/** The tRPC codes that mean the caller isn't allowed to make the call. */
const AUTH_DENIAL_CODES: ReadonlySet<TRPCError["code"]> = new Set([
  "FORBIDDEN",
  "UNAUTHORIZED",
]);

/**
 * Returns a user's Recidiviz userHash: the base64 SHA-256 of the lowercased
 * email, with a leading "/" changed to "_". It must match the userHash in the
 * user's Auth0 app_metadata, which the Admin Panel computes the same way, so
 * an audit entry can be traced to a user without holding their email.
 */
export function userHashOf(email: string): string {
  const hash = createHash("sha256")
    .update(email.toLowerCase())
    .digest("base64");
  return hash.startsWith("/") ? `_${hash.slice(1)}` : hash;
}

/**
 * Writes an audit entry when a Calendar call fails with FORBIDDEN or
 * UNAUTHORIZED, such as a user without the editor route, and does nothing
 * for any other error. The entry never holds an email, the call's input or
 * the error's message, which a handler could build from that input.
 *
 * Args:
 *   path: The procedure's full tRPC path, such as
 *     "Calendar.usCo.paroleBoard.admin.months.get".
 *   stateCode: The state of the route the call reached, such as "US_CO".
 *   email: The verified user's email, which the entry records only as its
 *     userHash, or undefined when the call had no verified user. The entry
 *     then records userHash as null rather than leaving it out.
 *   error: The error the call failed with.
 */
export function auditCalendarAuthDenial({
  path,
  stateCode,
  email,
  error,
}: {
  path: string;
  stateCode: string;
  email: string | undefined;
  error: TRPCError;
}): void {
  if (!AUTH_DENIAL_CODES.has(error.code)) return;
  calendarAuditLogger.warning("Calendar call denied", {
    event: "calendar_auth_denied",
    path,
    stateCode,
    code: error.code,
    userHash: email === undefined ? null : userHashOf(email),
  });
}
