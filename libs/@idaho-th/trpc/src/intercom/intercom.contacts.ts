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
  INTERCOM_CONTACT,
  INTERCOM_ERROR_CODE,
  INTERCOM_ERROR_MESSAGE,
  INTERCOM_HTTP_METHOD,
  INTERCOM_PATH,
  INTERCOM_SYNC_STATUS,
} from "~@idaho-th/trpc/intercom/intercom.constants";
import {
  IntercomApiError,
  intercomRequest,
  isIntercomApiError,
} from "~@idaho-th/trpc/intercom/intercom.http";
import {
  isEmailHashExternalId,
  isLegacyIdahoExternalId,
  normalizeEmail,
} from "~@idaho-th/trpc/intercom/intercom.mapper";
import type {
  IntercomContactInput,
  IntercomContactRecord,
  IntercomListResponse,
  IntercomRequestOptions,
  UpsertContactResult,
} from "~@idaho-th/trpc/intercom/intercom.types";

async function searchContactsByField(
  field: string,
  value: string,
  options: IntercomRequestOptions,
): Promise<IntercomContactRecord[]> {
  const { data } = await intercomRequest<IntercomListResponse>(
    INTERCOM_HTTP_METHOD.POST,
    INTERCOM_PATH.CONTACTS_SEARCH,
    options,
    {
      query: {
        field,
        operator: INTERCOM_CONTACT.SEARCH_OPERATOR_EQUALS,
        value,
      },
    },
  );
  return data?.data ?? [];
}

/**
 * Preferred lookup: `external_id` is unique in Intercom, so this resolves to
 * exactly one contact. An email search can match several, ambiguously.
 */
export async function searchContactByExternalId(
  externalId: string,
  options: IntercomRequestOptions = {},
): Promise<IntercomContactRecord | null> {
  const [match] = await searchContactsByField(
    INTERCOM_CONTACT.SEARCH_FIELD_EXTERNAL_ID,
    externalId,
    options,
  );
  return match ?? null;
}

/**
 * Every Intercom *user* holding this email. Intercom lets several users share
 * an address, so this can return more than one; leads are left out because
 * they are anonymous visitors, not people we sync.
 */
export async function searchUsersByEmail(
  email: string,
  options: IntercomRequestOptions = {},
): Promise<IntercomContactRecord[]> {
  const matches = await searchContactsByField(
    INTERCOM_CONTACT.SEARCH_FIELD_EMAIL,
    normalizeEmail(email),
    options,
  );
  return matches.filter(
    (contact) =>
      !contact.archived &&
      (contact.role ?? INTERCOM_CONTACT.ROLE_USER) ===
        INTERCOM_CONTACT.ROLE_USER,
  );
}

/** Reads a contact by id. Returns null when Intercom no longer has it. */
export async function getContact(
  contactId: string,
  options: IntercomRequestOptions = {},
): Promise<IntercomContactRecord | null> {
  try {
    const { data } = await intercomRequest<IntercomContactRecord>(
      INTERCOM_HTTP_METHOD.GET,
      `${INTERCOM_PATH.CONTACTS}/${contactId}`,
      options,
    );
    return data ?? null;
  } catch (err) {
    if (isIntercomApiError(err) && err.status === 404) return null;
    throw err;
  }
}

export async function createContact(
  input: IntercomContactInput,
  options: IntercomRequestOptions = {},
): Promise<IntercomContactRecord> {
  const { data } = await intercomRequest<IntercomContactRecord>(
    INTERCOM_HTTP_METHOD.POST,
    INTERCOM_PATH.CONTACTS,
    options,
    {
      role: INTERCOM_CONTACT.ROLE_USER,
      external_id: input.externalId,
      email: input.email,
      ...(input.name ? { name: input.name } : {}),
    },
  );
  if (!data?.id) {
    throw new IntercomApiError(
      "Intercom POST /contacts returned no contact id",
      {
        status: 502,
        code: INTERCOM_ERROR_CODE.INVALID_RESPONSE,
        retryable: true,
      },
    );
  }
  return data;
}

/**
 * Archived contacts are invisible to `/contacts/search` but still hold the
 * email, so a create conflicts with them and nothing else can reach them.
 */
export async function unarchiveContact(
  contactId: string,
  options: IntercomRequestOptions = {},
): Promise<void> {
  await intercomRequest(
    INTERCOM_HTTP_METHOD.POST,
    `${INTERCOM_PATH.CONTACTS}/${contactId}${INTERCOM_PATH.UNARCHIVE_SUFFIX}`,
    options,
  );
}

/** Inverse of {@link unarchiveContact}: puts a contact back out of reach. */
export async function archiveContact(
  contactId: string,
  options: IntercomRequestOptions = {},
): Promise<void> {
  await intercomRequest(
    INTERCOM_HTTP_METHOD.POST,
    `${INTERCOM_PATH.CONTACTS}/${contactId}${INTERCOM_PATH.ARCHIVE_SUFFIX}`,
    options,
  );
}

/**
 * Pushes our email/name onto a contact. Idaho TH is the source of truth for a
 * provider's name, so it is always sent; staff contacts carry no name.
 * `externalId` is only sent when the contact is being re-keyed (a legacy
 * Idaho TH id, or none at all); an existing workspace id is never overwritten.
 */
export async function updateContact(
  contactId: string,
  input: IntercomContactInput,
  options: IntercomRequestOptions = {},
  externalId?: string,
): Promise<IntercomContactRecord> {
  const { data } = await intercomRequest<IntercomContactRecord>(
    INTERCOM_HTTP_METHOD.PUT,
    `${INTERCOM_PATH.CONTACTS}/${contactId}`,
    options,
    {
      email: input.email,
      ...(input.name ? { name: input.name } : {}),
      ...(externalId ? { external_id: externalId } : {}),
    },
  );
  return data ?? { id: contactId, email: input.email };
}

/** The id a contact ends up with after we have written to it. */
function resultExternalId(
  record: IntercomContactRecord,
  fallback: string,
): string {
  return record.external_id || fallback;
}

function extractConflictContactId(err: IntercomApiError): string | undefined {
  return /\bid=([A-Za-z0-9]+)/.exec(err.detail ?? "")?.[1];
}

function isArchivedConflict(err: IntercomApiError): boolean {
  return /archived/i.test(err.detail ?? "");
}

async function restoreArchivedContact(
  contactId: string,
  options: IntercomRequestOptions,
): Promise<void> {
  try {
    await unarchiveContact(contactId, options);
  } catch (err) {
    if (
      isIntercomApiError(err) &&
      /permanent deletion|not restorable/i.test(err.detail ?? "")
    ) {
      // Terminal: the email is unusable until Intercom finishes deleting.
      throw new IntercomApiError(
        INTERCOM_ERROR_MESSAGE[INTERCOM_ERROR_CODE.CONTACT_PENDING_DELETION],
        {
          status: err.status,
          code: INTERCOM_ERROR_CODE.CONTACT_PENDING_DELETION,
          retryable: false,
          cause: err,
        },
      );
    }
    throw err;
  }
}

function holdsSameEmail(
  existing: IntercomContactRecord,
  input: IntercomContactInput,
): boolean {
  if (!existing.email) return false;
  return normalizeEmail(existing.email) === normalizeEmail(input.email);
}

async function rollbackRestore(
  contactId: string,
  options: IntercomRequestOptions,
): Promise<void> {
  try {
    await archiveContact(contactId, options);
  } catch {
    // Intentionally swallowed: the ownership refusal is the error that matters.
  }
}

async function adoptConflictContact(
  err: IntercomApiError,
  input: IntercomContactInput,
  options: IntercomRequestOptions,
): Promise<UpsertContactResult | null> {
  const conflictId = extractConflictContactId(err);
  if (!conflictId) return null;

  let existing = await getContact(conflictId, options);
  let restored = false;

  if (!existing) {
    if (!isArchivedConflict(err)) return null;
    await restoreArchivedContact(conflictId, options);
    restored = true;
    existing = await getContact(conflictId, options);
  }

  // Unverifiable even restored: undo the restore rather than guess.
  if (!existing) {
    if (restored) await rollbackRestore(conflictId, options);
    return null;
  }

  if (existing.external_id && existing.external_id !== input.externalId) {
    if (restored) await rollbackRestore(conflictId, options);
    throw new IntercomApiError(
      INTERCOM_ERROR_MESSAGE[
        INTERCOM_ERROR_CODE.CONTACT_OWNED_BY_ANOTHER_IDENTITY
      ],
      {
        status: err.status,
        code: INTERCOM_ERROR_CODE.CONTACT_OWNED_BY_ANOTHER_IDENTITY,
        retryable: false,
      },
    );
  }

  if (!existing.external_id && !holdsSameEmail(existing, input)) {
    if (restored) await rollbackRestore(conflictId, options);
    throw new IntercomApiError(
      INTERCOM_ERROR_MESSAGE[INTERCOM_ERROR_CODE.CONTACT_EMAIL_MISMATCH],
      {
        status: err.status,
        code: INTERCOM_ERROR_CODE.CONTACT_EMAIL_MISMATCH,
        retryable: false,
      },
    );
  }

  if (!restored && (existing.archived || isArchivedConflict(err))) {
    await restoreArchivedContact(conflictId, options);
  }

  if (existing.external_id) {
    await updateContact(conflictId, input, options);
  }

  return {
    status: INTERCOM_SYNC_STATUS.UPDATED,
    contactId: conflictId,
    externalId: existing.external_id || input.externalId,
  };
}

async function resolveConflict(
  err: IntercomApiError,
  input: IntercomContactInput,
  options: IntercomRequestOptions,
): Promise<UpsertContactResult | null> {
  const mine = await searchContactByExternalId(input.externalId, options);
  if (mine) {
    await updateContact(mine.id, input, options);
    return {
      status: INTERCOM_SYNC_STATUS.UPDATED,
      contactId: mine.id,
      externalId: input.externalId,
    };
  }

  return adoptConflictContact(err, input, options);
}

function ambiguousContactError(): IntercomApiError {
  return new IntercomApiError(
    INTERCOM_ERROR_MESSAGE[INTERCOM_ERROR_CODE.CONTACT_AMBIGUOUS],
    {
      status: 409,
      code: INTERCOM_ERROR_CODE.CONTACT_AMBIGUOUS,
      retryable: false,
    },
  );
}

/**
 * Picks the one existing user this person already is in Intercom, matched by
 * email, so we never create a second profile for them. In order:
 *
 * 1. A Staff Dashboard profile (email-hash id). It is the real one; its id is
 *    kept.
 * 2. A profile with no id. These are imported (e.g. a list of Idaho TH staff
 *    Recidiviz loaded into Intercom), so Idaho TH joins it rather than leave
 *    the person split across two active profiles.
 * 3. This row's own legacy `staff:`/`provider:` profile, or the only legacy
 *    one. Re-keying it keeps the Idaho TH history in one place.
 * 4. Any other id (a visitor's UUID, a retired `auth0|` login id). Nothing
 *    current uses these; adopted only when nothing above matched, keeping its
 *    id.
 *
 * Within a tier we never guess: more than one match with no clear winner
 * throws `CONTACT_AMBIGUOUS` and leaves the person for the duplicate cleanup,
 * since adopting the wrong one would tie them to a profile that gets archived.
 *
 * Returns null when nothing matched: the caller then creates the contact.
 */
function pickExistingUser(
  candidates: IntercomContactRecord[],
  input: IntercomContactInput,
): IntercomContactRecord | null {
  const emailHash: IntercomContactRecord[] = [];
  const noId: IntercomContactRecord[] = [];
  const legacy: IntercomContactRecord[] = [];
  const other: IntercomContactRecord[] = [];
  for (const contact of candidates) {
    if (!contact.external_id) noId.push(contact);
    else if (isLegacyIdahoExternalId(contact.external_id)) legacy.push(contact);
    else if (isEmailHashExternalId(contact.external_id))
      emailHash.push(contact);
    else other.push(contact);
  }

  const own = input.legacyExternalId
    ? legacy.find((contact) => contact.external_id === input.legacyExternalId)
    : undefined;

  for (const tier of [emailHash, noId, own ? [own] : legacy, other]) {
    if (tier.length > 1) throw ambiguousContactError();
    if (tier[0]) return tier[0];
  }
  return null;
}

async function adoptExistingUser(
  existing: IntercomContactRecord,
  input: IntercomContactInput,
  options: IntercomRequestOptions,
): Promise<UpsertContactResult> {
  // Re-key only what Idaho TH itself created, or a contact with no id yet.
  // Another app's id stays: rewriting it would detach that app's Messenger.
  const rekey =
    !existing.external_id || isLegacyIdahoExternalId(existing.external_id)
      ? input.externalId
      : undefined;
  const updated = await updateContact(existing.id, input, options, rekey);
  return {
    status: INTERCOM_SYNC_STATUS.UPDATED,
    contactId: existing.id,
    externalId: rekey ?? resultExternalId(updated, existing.external_id ?? ""),
  };
}

function isGone(err: unknown): boolean {
  return isIntercomApiError(err) && (err.status === 404 || err.status === 410);
}

/**
 * Finds or creates the one Intercom user for this person, in this order:
 *
 * 1. `knownContactId` — the contact a previous sync resolved. Skipped by
 *    callers until that sync has also stored the contact's external_id, so
 *    rows synced under the legacy ids go back through the lookup below.
 * 2. Our external_id — a contact this person already has under the shared id.
 * 3. Their email — a contact another app (or Intercom itself) created. It is
 *    adopted, never duplicated.
 * 4. Only when none exists: create one.
 */
export async function upsertContact(
  input: IntercomContactInput,
  options: IntercomRequestOptions = {},
  knownContactId?: string | null,
): Promise<UpsertContactResult> {
  if (knownContactId) {
    try {
      const updated = await updateContact(knownContactId, input, options);
      if (!updated.archived) {
        return {
          status: INTERCOM_SYNC_STATUS.UPDATED,
          contactId: knownContactId,
          externalId: resultExternalId(updated, input.externalId),
        };
      }
    } catch (err) {
      // Deleted, merged away (410) or archived: resolve afresh below.
      if (!isGone(err)) throw err;
    }
  }

  const mine = await searchContactByExternalId(input.externalId, options);
  if (mine && !mine.archived) {
    await updateContact(mine.id, input, options);
    return {
      status: INTERCOM_SYNC_STATUS.UPDATED,
      contactId: mine.id,
      externalId: input.externalId,
    };
  }

  const existing = pickExistingUser(
    await searchUsersByEmail(input.email, options),
    input,
  );
  if (existing) {
    return adoptExistingUser(existing, input, options);
  }

  try {
    const created = await createContact(input, options);
    return {
      status: INTERCOM_SYNC_STATUS.CREATED,
      contactId: created.id,
      externalId: input.externalId,
    };
  } catch (err) {
    if (isIntercomApiError(err) && err.status === 409) {
      const resolved = await resolveConflict(err, input, options);
      if (!resolved) throw err;
      return resolved;
    }
    throw err;
  }
}
