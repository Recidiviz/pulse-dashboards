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
import { INTERCOM_SYNC_STATUS } from "~@idaho-th/trpc/intercom/intercom.constants";
import { intercomErrorCode } from "~@idaho-th/trpc/intercom/intercom.http";
import { syncProviderContactBestEffort } from "~@idaho-th/trpc/intercom/intercom.provider.sync";
import { syncStaffContact } from "~@idaho-th/trpc/intercom/intercom.staff.sync";
import { getLogger } from "~@idaho-th/trpc/routes/common/logger";

import {
  findProviderUserIntercomExternalId,
  findStaffForMessenger,
  resolveMessengerUserHash,
} from "./intercom.helpers";
import type { MessengerAuth } from "./intercom.types";

/**
 * `userId` is the external_id the person's Intercom contact actually carries —
 * shared with the Staff Dashboard — so the Messenger attaches to that contact
 * instead of spawning a duplicate.
 *
 * It is normally read from the row a login or digest sync wrote. When none is
 * stored yet (a session from before the sync existed, or a login sync that
 * failed), the same bounded lookup runs here once and stores the result. It is
 * never guessed: if that lookup cannot resolve a contact (Intercom down,
 * several matching users), the Messenger stays anonymous rather than send an
 * id that would make Intercom create a duplicate.
 *
 * No PII (name/email) is ever returned here.
 */
function signMessengerIdentity(userId: string | null): MessengerAuth {
  return {
    userId,
    userHash: userId ? resolveMessengerUserHash(userId) : null,
  };
}

const ANONYMOUS: MessengerAuth = { userId: null, userHash: null };

const messengerLogger = getLogger("intercom-messenger");

/** The caller's own row was not found, so there is nothing to look up. */
const NO_ROW_STATUS = "no_row";

/**
 * One line per Messenger that falls back to anonymous, so an Intercom outage
 * or an ambiguous contact shows up in the logs. Status, error code and row id
 * only: never the email or Intercom's own error text.
 */
function logUnresolved(fields: {
  audience: "staff" | "provider";
  rowId?: string;
  pseudonymizedId?: string;
  status: string;
  code?: string;
}): MessengerAuth {
  messengerLogger.warning("Intercom Messenger identity unresolved", fields);
  return ANONYMOUS;
}

export async function getStaffMessengerAuth(
  prisma: PrismaClient,
  staffPseudonymizedId: string,
): Promise<MessengerAuth> {
  const staff = await findStaffForMessenger(prisma, staffPseudonymizedId);
  if (!staff) {
    // The login webhook has not created the row; logged by pseudonymizedId
    // since there is no row id.
    return logUnresolved({
      audience: "staff",
      pseudonymizedId: staffPseudonymizedId,
      status: NO_ROW_STATUS,
    });
  }
  if (staff.intercomExternalId) {
    return signMessengerIdentity(staff.intercomExternalId);
  }

  try {
    const outcome = await syncStaffContact({ prisma, staff });
    if (outcome.status === INTERCOM_SYNC_STATUS.UPDATED) {
      return signMessengerIdentity(outcome.externalId);
    }
    return logUnresolved({
      audience: "staff",
      rowId: staff.id,
      status: outcome.status,
      ...(outcome.status === INTERCOM_SYNC_STATUS.FAILED
        ? { code: outcome.code }
        : {}),
    });
  } catch (err) {
    // Best-effort: a failure here only leaves this one chat anonymous.
    return logUnresolved({
      audience: "staff",
      rowId: staff.id,
      status: INTERCOM_SYNC_STATUS.FAILED,
      code: intercomErrorCode(err),
    });
  }
}

/**
 * The Intercom contact is the person, not the organization, so the lookup is
 * by the HousingProviderUser row id. `providerProcedureBase` has already
 * resolved it from the caller's pseudonymizedId, with no organization needed.
 */
export async function getProviderMessengerAuth(
  prisma: PrismaClient,
  providerUserId: string,
): Promise<MessengerAuth> {
  const stored = await findProviderUserIntercomExternalId(
    prisma,
    providerUserId,
  );
  if (stored) return signMessengerIdentity(stored);

  try {
    // Reads the row itself; returns FAILED/DISABLED/INELIGIBLE, never throws
    // for an Intercom error.
    const result = await syncProviderContactBestEffort({
      prisma,
      providerUserId,
    });
    if (
      result.status === INTERCOM_SYNC_STATUS.CREATED ||
      result.status === INTERCOM_SYNC_STATUS.UPDATED
    ) {
      return signMessengerIdentity(result.externalId);
    }
    return logUnresolved({
      audience: "provider",
      rowId: providerUserId,
      status: result.status,
      ...(result.status === INTERCOM_SYNC_STATUS.FAILED
        ? { code: result.code }
        : {}),
    });
  } catch (err) {
    return logUnresolved({
      audience: "provider",
      rowId: providerUserId,
      status: INTERCOM_SYNC_STATUS.FAILED,
      code: intercomErrorCode(err),
    });
  }
}
