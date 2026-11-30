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

/**
 * HousingStaff DB upsert + Intercom contact sync for the Auth0 link-staff
 * webhook. Intercom failures are fail-open: the DB row is still committed so
 * login is never blocked.
 */

import { isIntercomTokenConfigured } from "~@idaho-th/trpc/intercom/intercom.config";
import {
  INTERCOM_LOGIN_SYNC_MAX_ATTEMPTS,
  INTERCOM_LOGIN_SYNC_TIMEOUT_MS,
  INTERCOM_SYNC_STATUS,
} from "~@idaho-th/trpc/intercom/intercom.constants";
import { upsertContact as defaultUpsertContact } from "~@idaho-th/trpc/intercom/intercom.contacts";
import {
  setStaffIntercomSync,
  upsertHousingStaffRow,
} from "~@idaho-th/trpc/intercom/intercom.helper";
import { intercomErrorCode } from "~@idaho-th/trpc/intercom/intercom.http";
import { mapStaffToIntercomContact } from "~@idaho-th/trpc/intercom/intercom.mapper";
import type {
  StaffContactSyncOutcome,
  StaffLinkSyncResult,
  SyncStaffContactDeps,
  UpsertContactFn,
  UpsertStaffAndSyncIntercomDeps,
} from "~@idaho-th/trpc/intercom/intercom.types";

function isTokenAvailable(
  deps: Pick<UpsertStaffAndSyncIntercomDeps, "requestOptions">,
): boolean {
  return Boolean(deps.requestOptions?.token) || isIntercomTokenConfigured();
}

/**
 * Resolves and stores one staff member's Intercom contact. Shared by the login
 * webhook and the Messenger endpoint, so both reach a contact by exactly the
 * same lookup. Bounded like the login sync — one attempt, a short deadline —
 * and never throws: Intercom being down must not break either caller.
 */
export async function syncStaffContact(
  deps: SyncStaffContactDeps,
): Promise<StaffContactSyncOutcome> {
  const { staff } = deps;
  if (!isTokenAvailable(deps)) {
    return { status: INTERCOM_SYNC_STATUS.DISABLED };
  }

  const contact = mapStaffToIntercomContact({
    email: staff.email,
    pseudonymizedId: staff.pseudonymizedId,
  });
  if (!contact) {
    return { status: INTERCOM_SYNC_STATUS.DISABLED };
  }

  const upsertContact: UpsertContactFn =
    deps.upsertContact ?? defaultUpsertContact;

  try {
    const { contactId, externalId } = await upsertContact(
      contact,
      {
        ...deps.requestOptions,
        maxAttempts:
          deps.requestOptions?.maxAttempts ?? INTERCOM_LOGIN_SYNC_MAX_ATTEMPTS,
        timeoutMs:
          deps.requestOptions?.timeoutMs ??
          deps.timeoutMs ??
          INTERCOM_LOGIN_SYNC_TIMEOUT_MS,
      },
      // A new email is a new identity: look it up rather than rewrite the
      // contact the old address belonged to.
      staff.intercomExternalId && !deps.emailChanged
        ? staff.intercomContactId
        : null,
    );

    await setStaffIntercomSync(deps.prisma, staff.id, {
      intercomContactId: contactId,
      intercomExternalId: externalId,
    });

    return { status: INTERCOM_SYNC_STATUS.UPDATED, contactId, externalId };
  } catch (err) {
    return {
      status: INTERCOM_SYNC_STATUS.FAILED,
      code: intercomErrorCode(err),
    };
  }
}

export async function upsertStaffAndSyncIntercom(
  deps: UpsertStaffAndSyncIntercomDeps,
): Promise<StaffLinkSyncResult> {
  const dbResult = await upsertHousingStaffRow(deps.prisma, {
    email: deps.email,
    pseudonymizedId: deps.pseudonymizedId,
  });

  if (dbResult.status === INTERCOM_SYNC_STATUS.CONFLICT) {
    return {
      status: INTERCOM_SYNC_STATUS.CONFLICT,
      existingPseudonymizedId: dbResult.existingPseudonymizedId,
    };
  }

  const { staff, emailChanged } = dbResult;
  const base = {
    staffId: staff.id,
    pseudonymizedId: staff.pseudonymizedId,
  };

  // A row synced before the email-hash id has no external_id yet; it re-syncs
  // so the lookup can move it onto the person's one shared contact.
  const needsIntercom =
    emailChanged || !staff.intercomSyncedAt || !staff.intercomExternalId;
  if (!needsIntercom) {
    return {
      status: INTERCOM_SYNC_STATUS.SKIPPED,
      ...base,
      ...(staff.intercomContactId
        ? { contactId: staff.intercomContactId }
        : {}),
    };
  }

  const outcome = await syncStaffContact({
    prisma: deps.prisma,
    staff,
    emailChanged,
    upsertContact: deps.upsertContact,
    requestOptions: deps.requestOptions,
    timeoutMs: deps.timeoutMs,
  });

  if (outcome.status === INTERCOM_SYNC_STATUS.DISABLED) {
    return { status: INTERCOM_SYNC_STATUS.DISABLED, ...base };
  }
  if (outcome.status === INTERCOM_SYNC_STATUS.FAILED) {
    return { status: INTERCOM_SYNC_STATUS.FAILED, ...base, code: outcome.code };
  }
  return { status: dbResult.status, ...base, contactId: outcome.contactId };
}
