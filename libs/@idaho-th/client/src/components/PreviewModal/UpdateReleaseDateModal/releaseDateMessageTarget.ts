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
  type ApplicationSubStage,
  isActiveProviderSubStage,
} from "~@idaho-th/shared";

export type ReleaseDateMessageTarget =
  | { type: "none" }
  | { type: "thread"; providerApplicationId: string }
  | { type: "broadcast" };

export type ReleaseDateMessageInput = {
  isSentToProviders: boolean;
  /** The selected home plan's provider, if the home plan is a provider. */
  homePlanProviderId: string | null;
  inboxEntries: {
    providerApplicationId: string;
    providerId: string;
    subStage: ApplicationSubStage;
  }[];
};

/**
 * Where a CM lands after changing the release date, to tell providers why.
 * Picks the view only: who a broadcast reaches is decided by the server, with
 * the same `isActiveProviderSubStage` check.
 */
export function resolveReleaseDateMessageTarget({
  isSentToProviders,
  homePlanProviderId,
  inboxEntries,
}: ReleaseDateMessageInput): ReleaseDateMessageTarget {
  if (!isSentToProviders) return { type: "none" };

  const homePlanEntry = inboxEntries.find(
    (entry) => entry.providerId === homePlanProviderId,
  );
  if (homePlanEntry) {
    return {
      type: "thread",
      providerApplicationId: homePlanEntry.providerApplicationId,
    };
  }

  const activeEntries = inboxEntries.filter((entry) =>
    isActiveProviderSubStage(entry.subStage),
  );
  if (activeEntries.length === 1) {
    return {
      type: "thread",
      providerApplicationId: activeEntries[0].providerApplicationId,
    };
  }
  if (activeEntries.length > 1) return { type: "broadcast" };
  return { type: "none" };
}
