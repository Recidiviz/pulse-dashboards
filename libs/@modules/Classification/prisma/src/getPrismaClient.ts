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

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "./client/client";

/** The Prisma client for one state's Classification database. */
export type ClassificationPrismaClient = PrismaClient;

const clients = new Map<string, ClassificationPrismaClient>();

/**
 * Returns the Prisma client for a state's Classification database, creating
 * it on first use. It reads only CLASSIFICATION__<STATE>_DATABASE_URL, so a
 * caller can't reach another state's or another module's database. Throws
 * when that variable is unset, naming the variable but never printing a URL.
 */
export function getPrismaClient(stateCode: string): ClassificationPrismaClient {
  const existing = clients.get(stateCode);
  if (existing) {
    return existing;
  }

  const variable = `CLASSIFICATION__${stateCode}_DATABASE_URL`;
  const connectionString = process.env[variable];
  if (!connectionString) {
    throw new Error(`${variable} is not set`);
  }

  const client = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
  clients.set(stateCode, client);
  return client;
}
