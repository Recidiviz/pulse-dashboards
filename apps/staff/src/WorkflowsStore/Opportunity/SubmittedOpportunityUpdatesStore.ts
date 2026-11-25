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

import { makeAutoObservable, observable, when } from "mobx";

import { OpportunityType } from "~datatypes";
import {
  hydrationFailure,
  HydrationState,
  isHydrated,
  isHydrationUntouched,
} from "~hydration-utils";

import { RootStore } from "../../RootStore";
import { SubmittedOpportunityUpdatesSubscription } from "../subscriptions/SubmittedOpportunityUpdatesSubscription";

/**
 * Keeps, for each opportunity type it has been asked to load, a live list of
 * the record ids of the people in the current state who have a submitted
 * update for that type. An OpportunityManager reads it to decide whether to
 * load a person's ineligible record for a type whose configuration sets
 * ineligibleRecordsInOpportunityManager to "submitted".
 */
export class SubmittedOpportunityUpdatesStore {
  private subscriptions = observable.map<
    OpportunityType,
    SubmittedOpportunityUpdatesSubscription
  >({}, { deep: false });

  constructor(private rootStore: RootStore) {
    // The read methods stay plain so that callers' computeds track what they
    // read, which an action would hide.
    makeAutoObservable<this, "rootStore" | "isSettled">(this, {
      rootStore: false,
      isSettled: false,
      recordIdsFor: false,
      hydrationStateFor: false,
    });
  }

  /**
   * Whether the type's first results have arrived. A failed subscription
   * counts as finished, so pages still load the people who are eligible.
   */
  private isSettled(subscription: SubmittedOpportunityUpdatesSubscription) {
    return isHydrated(subscription) || !!hydrationFailure(subscription);
  }

  /**
   * Returns the record ids of the people with a submitted update for the type,
   * or undefined until its first results arrive. A failed subscription counts
   * as nobody.
   */
  recordIdsFor(opportunityType: OpportunityType): Set<string> | undefined {
    const subscription = this.subscriptions.get(opportunityType);
    if (!subscription || !this.isSettled(subscription)) return undefined;
    if (hydrationFailure(subscription)) return new Set();
    return subscription.recordIds;
  }

  /**
   * Starts listening for the type's submitted updates, if nothing has yet,
   * and resolves once its first results arrive.
   */
  load(opportunityType: OpportunityType): Promise<void> {
    if (!this.rootStore.currentTenantId) return Promise.resolve();

    let subscription = this.subscriptions.get(opportunityType);
    if (!subscription) {
      subscription = new SubmittedOpportunityUpdatesSubscription(
        this.rootStore,
        opportunityType,
      );
      this.subscriptions.set(opportunityType, subscription);
    }
    subscription.hydrate();

    const started = subscription;
    return when(() => this.isSettled(started));
  }

  /**
   * Returns hydrated once the first results for all the given types have
   * arrived.
   */
  hydrationStateFor(opportunityTypes: OpportunityType[]): HydrationState {
    const pending = opportunityTypes
      .map((type) => this.subscriptions.get(type))
      .filter((subscription) => !subscription || !this.isSettled(subscription));
    if (!pending.length) return { status: "hydrated" };
    return pending.some(
      (subscription) => !subscription || isHydrationUntouched(subscription),
    )
      ? { status: "needs hydration" }
      : { status: "loading" };
  }

  reset(): void {
    this.subscriptions.forEach((subscription) => subscription.unsubscribe());
    this.subscriptions.clear();
  }
}
