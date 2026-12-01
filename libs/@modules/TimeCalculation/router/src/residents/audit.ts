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

import type { FastifyBaseLogger } from "fastify";

export type ResidentAccessAction = "search" | "get";

/**
 * Whether the request was answered: "served" when residents' records were
 * returned, "denied" when the request named another state, and "not_found"
 * when no resident had the requested ID.
 */
export type ResidentAccessOutcome = "served" | "denied" | "not_found";

export interface ResidentAccessEvent {
  action: ResidentAccessAction;
  outcome: ResidentAccessOutcome;
  /** The state whose residents the router serves. */
  stateCode: string;
  /** The state the request's TenantId header named. */
  requestedStateCode: string;
  actorEmail: string;
  /**
   * The residents the response held, or for "not_found" the ID that matched
   * no one. Empty for "denied", since the input isn't validated yet.
   */
  pseudonymizedIds: string[];
}

/**
 * Logs one attempt to read residents' records, whether or not it was served.
 * It carries only the residents' pseudonymized IDs and a hash of the actor's
 * email, never a name, a state ID, or the search text. A denied request logs
 * at warn, so an alert can match on the level.
 */
export function logResidentAccess(
  log: FastifyBaseLogger,
  {
    action,
    outcome,
    stateCode,
    requestedStateCode,
    actorEmail,
    pseudonymizedIds,
  }: ResidentAccessEvent,
): void {
  const level = outcome === "denied" ? "warn" : "info";
  log[level](
    {
      action,
      outcome,
      stateCode,
      requestedStateCode,
      // Lowercased so one person's hash doesn't vary with how their token
      // capitalizes their email.
      // TODO(OBT-57798): Use the hash shared with the Classification module's
      // audit line, so one person's actorHash matches across modules.
      actorHash: createHash("sha256")
        .update(actorEmail.toLowerCase())
        .digest("hex"),
      pseudonymizedIds,
    },
    "Time Calculation residents accessed",
  );
}
