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

import type { PrismaClient } from "~@idaho-th/prisma/client";
import { computeIntercomUserHash } from "~@idaho-th/trpc/intercom/intercom.messenger";
import type { HousingStaffSyncRow } from "~@idaho-th/trpc/intercom/intercom.types";
import { getOptionalEnv } from "~@idaho-th/trpc/routes/common/env";

import { INTERCOM_MESSENGER_ENV } from "./intercom.constants";

/**
 * The caller's own staff row, with what the Messenger and an on-demand contact
 * sync need. Null when the login webhook has not created it.
 */
export function findStaffForMessenger(
  prisma: PrismaClient,
  staffPseudonymizedId: string,
): Promise<HousingStaffSyncRow | null> {
  return prisma.housingStaff.findUnique({
    where: { pseudonymizedId: staffPseudonymizedId },
    select: {
      id: true,
      email: true,
      pseudonymizedId: true,
      intercomContactId: true,
      intercomExternalId: true,
      intercomSyncedAt: true,
    },
  });
}

/** The external_id stored on the caller's own provider user row, if any. */
export async function findProviderUserIntercomExternalId(
  prisma: PrismaClient,
  providerUserId: string,
): Promise<string | null> {
  const providerUser = await prisma.housingProviderUser.findUnique({
    where: { id: providerUserId },
    select: { intercomExternalId: true },
  });
  return providerUser?.intercomExternalId ?? null;
}

/**
 * Non-null only when Identity Verification is configured for the workspace. The
 * secret is read here and never leaves the server.
 */
export function resolveMessengerUserHash(userId: string): string | null {
  const secret = getOptionalEnv(
    INTERCOM_MESSENGER_ENV.IDENTITY_VERIFICATION_SECRET,
  );
  return secret ? computeIntercomUserHash(userId, secret) : null;
}
