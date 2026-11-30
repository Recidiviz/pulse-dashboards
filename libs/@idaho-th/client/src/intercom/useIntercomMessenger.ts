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

import Intercom, { shutdown } from "@intercom/messenger-js-sdk";
import { useEffect } from "react";

import { USER_ROLE, type UserRole } from "~@idaho-th/shared";

import { getIdahoThRuntimeConfig } from "../runtimeConfig";
import { trpc } from "../trpc/client";

const MUTATION_OPTIONS = {
  // The server already bounds the Intercom lookup; a failure leaves this one
  // session anonymous and the next login or sync job resolves the contact.
  retry: false,
  meta: { suppressGlobalError: true },
} as const;

/**
 * Boots the Intercom Messenger for the signed-in user and identifies them by
 * the external_id the backend resolved for their contact (plus `user_hash` once
 * Identity Verification is configured server-side). That id is the one the
 * Staff Dashboard uses for the same person, so both apps share one contact.
 * Identity carries no PII — no name or email is sent from the browser.
 *
 * Identity is resolved once per app load by the role's own mutation, each
 * guarded server-side by the matching role procedure. The Messenger boots only
 * once that call settles, so a conversation never starts on an anonymous
 * contact that the person's real one would later be split from.
 *
 * No-ops when no Intercom app id is configured, so local/dev without
 * `VITE_INTERCOM_APP_ID` is unaffected. Shuts the Messenger down on unmount so a
 * conversation never bleeds across users on a shared device.
 *
 * Call this only from an authenticated surface.
 */
export function useIntercomMessenger(role: UserRole | undefined): void {
  const { intercomAppId } = getIdahoThRuntimeConfig();
  const active = Boolean(role) && Boolean(intercomAppId);

  const staffIdentity =
    trpc.intercom.resolveMessengerIdentityForStaff.useMutation(
      MUTATION_OPTIONS,
    );
  const providerIdentity =
    trpc.intercom.resolveMessengerIdentityForProvider.useMutation(
      MUTATION_OPTIONS,
    );
  let identity: typeof staffIdentity | typeof providerIdentity | undefined;
  if (role === USER_ROLE.STAFF) identity = staffIdentity;
  else if (role === USER_ROLE.PROVIDER) identity = providerIdentity;
  const resolve = identity?.mutate;

  useEffect(() => {
    if (active && resolve) resolve();
  }, [active, resolve]);

  const settled = Boolean(identity?.isSuccess || identity?.isError);
  const userId = identity?.data?.userId ?? null;
  const userHash = identity?.data?.userHash ?? null;

  useEffect(() => {
    if (!active || !intercomAppId || !settled) {
      return;
    }
    // No userId means the contact could not be resolved. Boot anonymous rather
    // than guess an id: an unknown user_id makes Intercom create a duplicate.
    Intercom({
      app_id: intercomAppId,
      ...(userId ? { user_id: userId } : {}),
      ...(userId && userHash ? { user_hash: userHash } : {}),
    });
    return () => {
      shutdown();
    };
  }, [active, intercomAppId, settled, userId, userHash]);
}
