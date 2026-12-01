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

export interface ClassificationAuditEvent {
  action: "list" | "get" | "complete";
  stateCode: string;
  actorEmail: string;
  formIds: string[];
}

/**
 * Logs one access to classification records. It carries only opaque form ids
 * and a hash of the actor's email, never a person's id or any form contents.
 */
export function logClassificationAccess({
  action,
  stateCode,
  actorEmail,
  formIds,
}: ClassificationAuditEvent): void {
  console.info("Classification records accessed", {
    action,
    stateCode,
    // TODO(OBT-57798): Use the hash shared with the Time Calculation module's
    // audit line, which lowercases the email first, so one person's actorHash
    // matches across modules.
    actorHash: createHash("sha256").update(actorEmail).digest("hex"),
    formIds,
  });
}
