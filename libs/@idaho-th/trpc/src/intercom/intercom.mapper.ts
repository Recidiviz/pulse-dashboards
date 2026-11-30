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

import crypto from "crypto";

import {
  INTERCOM_EMAIL_HASH_ID_PATTERN,
  INTERCOM_LEGACY_EXTERNAL_ID_PATTERN,
  INTERCOM_LEGACY_EXTERNAL_ID_PREFIX,
} from "~@idaho-th/trpc/intercom/intercom.constants";
import type {
  IntercomContactInput,
  ProviderContactSource,
  StaffContactSource,
} from "~@idaho-th/trpc/intercom/intercom.types";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * The Intercom `user_id` / `external_id` for a person: base64 SHA-256 of their
 * email. It is the same formula the Staff Dashboard's Auth0 Action uses for
 * `segmentId`, so a person who uses both apps resolves to one Intercom contact.
 *
 * That Action hashes the email exactly as Auth0 returns it, while Idaho TH only
 * ever sees the normalized address. When the two differ in case, the hashes
 * differ too, so this value is only what a *new* contact is created with. An
 * existing contact is matched by email first and keeps its own external_id
 * (see `upsertContact`), and that stored id is what the Messenger is given.
 */
export function computeIntercomUserId(email: string): string {
  return crypto
    .createHash("sha256")
    .update(normalizeEmail(email), "utf8")
    .digest("base64");
}

/** The `staff:<id>` / `provider:<id>` ids Idaho TH used to create contacts with. */
export function isLegacyIdahoExternalId(
  externalId: string | null | undefined,
): boolean {
  return Boolean(
    externalId && INTERCOM_LEGACY_EXTERNAL_ID_PATTERN.test(externalId),
  );
}

/**
 * An id with the shape of {@link computeIntercomUserId}: the Staff Dashboard's
 * email-hash id, possibly for a differently-cased address.
 */
export function isEmailHashExternalId(
  externalId: string | null | undefined,
): boolean {
  return Boolean(externalId && INTERCOM_EMAIL_HASH_ID_PATTERN.test(externalId));
}

/** The `staff:<pseudonymizedId>` id a staff row's contact was created with. */
export function legacyStaffExternalId(
  pseudonymizedId: string | null | undefined,
): string | undefined {
  const id = pseudonymizedId?.trim();
  return id ? `${INTERCOM_LEGACY_EXTERNAL_ID_PREFIX.STAFF}${id}` : undefined;
}

/** The `provider:<providerUserId>` id a provider row's contact was created with. */
export function legacyProviderExternalId(
  providerUserId: string | null | undefined,
): string | undefined {
  const id = providerUserId?.trim();
  return id ? `${INTERCOM_LEGACY_EXTERNAL_ID_PREFIX.PROVIDER}${id}` : undefined;
}

export function mapProviderToIntercomContact(
  provider: ProviderContactSource,
): IntercomContactInput | null {
  const email = provider.email ? normalizeEmail(provider.email) : "";
  if (!email) return null;

  const name = provider.name.trim();
  const legacyExternalId = legacyProviderExternalId(provider.id);
  return {
    email,
    externalId: computeIntercomUserId(email),
    ...(name ? { name } : {}),
    ...(legacyExternalId ? { legacyExternalId } : {}),
  };
}

export function mapStaffToIntercomContact(
  staff: StaffContactSource,
): IntercomContactInput | null {
  const email = normalizeEmail(staff.email);
  if (!email) return null;

  const legacyExternalId = legacyStaffExternalId(staff.pseudonymizedId);
  return {
    email,
    externalId: computeIntercomUserId(email),
    ...(legacyExternalId ? { legacyExternalId } : {}),
  };
}
