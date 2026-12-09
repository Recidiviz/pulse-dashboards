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

import type { SystemId } from "~datatypes";

import type { RootStore } from "../RootStore";

export type ScopedKeyMintBody = {
  system: SystemId | undefined;
  impersonatedEmail?: string;
};

/**
 * Returns the request body for a Typesense scoped-key mint endpoint.
 *
 * Every scoped Typesense client must build its body here. Without
 * impersonatedEmail, the server sees only the Recidiviz caller and mints a key
 * for the whole tenant, so impersonation stops showing what the user sees.
 */
export function scopedKeyMintBody(
  rootStore: Pick<RootStore, "isImpersonating"> & {
    userStore: Pick<RootStore["userStore"], "userEmail">;
  },
  system: SystemId | undefined,
): ScopedKeyMintBody {
  return {
    system,
    ...(rootStore.isImpersonating
      ? { impersonatedEmail: rootStore.userStore.userEmail }
      : {}),
  };
}
