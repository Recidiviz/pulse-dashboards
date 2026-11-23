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
import type { FastifyRequest } from "fastify";

// Matches the StateCode header the staff app sends,
// such as "US_MI", "US_NYC", or "US_DEMO"
const STATE_CODE_PATTERN = /^US_([A-Z]{2,3}|DEMO)$/;

/**
 * Returns the TenantId request header, or throws BAD_REQUEST when it is
 * missing or not an uppercase tenant code.
 */
export function requireStateCodeHeader(req: FastifyRequest): string {
  // Fastify lowercases header names.
  const header = req.headers["tenantid"];
  if (typeof header !== "string" || !STATE_CODE_PATTERN.test(header)) {
    throw new TRPCError({ code: "BAD_REQUEST" });
  }
  return header;
}
