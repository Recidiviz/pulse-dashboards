// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2024 Recidiviz, Inc.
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

import { captureMessage } from "@sentry/react";
import { computed, makeObservable, observable, runInAction } from "mobx";

import { isTestEnv } from "~client-env-utils";
import { OpportunityType } from "~datatypes";
import {
  compositeHydrationState,
  Hydratable,
  HydrationState,
} from "~hydration-utils";

import { JusticeInvolvedPerson } from "../types";
import { WorkflowsStore } from "../WorkflowsStore";

// Gives Firestore time to recover from throttling before the one retry of
// people whose opportunities failed to load.
export const FAILED_PERSON_RETRY_DELAY_MS = 5000;

// Sentry truncates large extra data, so a report lists at most this many
// people alongside the full count.
export const MAX_REPORTED_PSEUDONYMIZED_IDS = 50;

// TODO: (#6695) [Workflows] Colocate the presenters on Workflows with their components
export class CaseloadOpportunitiesPresenter implements Hydratable {
  // People whose failed load is being retried. They stay out of the list, and
  // out of any other run, until the retry ends.
  private retryingPersons: ReadonlySet<JusticeInvolvedPerson> = new Set();

  constructor(protected workflowsStore: WorkflowsStore) {
    makeObservable<CaseloadOpportunitiesPresenter, "retryingPersons">(this, {
      selectedSearchIds: computed,
      opportunitiesByType: computed,
      activeOpportunityTypes: computed,
      opportunityType: computed,
      retryingPersons: observable.ref,
    });
  }

  // =========================
  // Caseload Filters
  // =========================

  /**
   * The list of selected search ids. This is used to filter the caseloads to only show
   * the opportunities that match the selected search ids (i.e. Location, Case Manager, etc.)
   */
  get selectedSearchIds() {
    return this.workflowsStore.searchStore.selectedSearchIds;
  }

  get opportunityType() {
    return this.workflowsStore.selectedOpportunityType;
  }

  /**
   * The list of active opportunity types. This is used to filter the caseloads to only
   * show opportunities with the types that the user is allowed to see.
   */
  get activeOpportunityTypes() {
    return this.workflowsStore.opportunityTypes;
  }

  // =========================
  // Caseload Content (Opportunities)
  // =========================

  get opportunitiesByType() {
    return this.workflowsStore.allOpportunitiesByType;
  }

  // =========================
  // Copy
  // =========================

  get labels() {
    return {
      justiceInvolvedPersonTitle:
        this.workflowsStore.justiceInvolvedPersonTitle,
      workflowsSearchFieldTitle:
        this.workflowsStore.searchStore.workflowsSearchFieldTitle,
    };
  }

  // =========================
  // Population Methods
  // =========================

  // Threshold based on local testing with large facilities.
  get oppHydrationThreshold() {
    return 4000;
  }

  protected get personsToHydrate(): JusticeInvolvedPerson[] {
    return this.workflowsStore.caseloadPersons;
  }

  /**
   * The opportunity types this view loads for each person, or undefined to
   * load all of them.
   */
  protected get typesToHydrate(): OpportunityType[] | undefined {
    return undefined;
  }

  private personHydrationState(person: JusticeInvolvedPerson): HydrationState {
    const types = this.typesToHydrate;
    return types
      ? person.opportunityManager.hydrationStateFor(types)
      : person.opportunityManager.hydrationState;
  }

  private hydratePerson(person: JusticeInvolvedPerson): Promise<void> {
    const types = this.typesToHydrate;
    return types
      ? person.opportunityManager.hydrateTypes(types)
      : person.opportunityManager.hydrate();
  }

  private typeCountToHydrate(person: JusticeInvolvedPerson): number {
    const types = this.typesToHydrate;
    const incoming = person.opportunityManager.incomingOpportunityTypes;
    return types
      ? incoming.filter((type) => types.includes(type)).length
      : incoming.length;
  }

  /**
   * The subscriptions that load caseloadPersons. Until their first snapshot
   * arrives there are no persons to hydrate, which would otherwise read as
   * hydrated. One without a dataSource has no selection to query and never
   * hydrates, so it is left out.
   */
  private get caseloadSubscriptionsToHydrate(): Hydratable[] {
    return (this.workflowsStore.caseloadSubscription ?? []).filter(
      (subscription) => subscription.dataSource,
    );
  }

  async populateCaseloads() {
    const unhydratedPersons = this.personsToHydrate.filter(
      (person) =>
        !this.retryingPersons.has(person) &&
        this.personHydrationState(person).status !== "hydrated",
    );
    await this.hydrateInBatches(unhydratedPersons);
    await this.retryFailedPersons();
  }

  /**
   * Hydrates the given people a batch at a time, each batch holding about
   * oppHydrationThreshold opportunity types, because Firestore throttles a
   * client that opens too many requests at once.
   */
  private async hydrateInBatches(
    persons: JusticeInvolvedPerson[],
  ): Promise<void> {
    let batchStartIndex = 0,
      i = 0,
      opportunityCount = 0;
    while (i <= persons.length) {
      // Kick off hydration once we've hit the threshold or when we've reached the end
      // of the persons list.
      if (
        opportunityCount >= this.oppHydrationThreshold ||
        i === persons.length
      ) {
        // We have to use await to batch the requests.
        // eslint-disable-next-line no-await-in-loop
        await Promise.allSettled(
          persons
            .slice(batchStartIndex, i)
            .map((person) => this.hydratePerson(person)),
        );
        if (i === persons.length) break;

        // Reset batching info
        opportunityCount = 0;
        batchStartIndex = i;
      }
      opportunityCount += this.typeCountToHydrate(persons[i]);
      i++;
    }
  }

  /**
   * Retries, once and after a delay, each person whose opportunities failed to
   * load, and reports to Sentry anyone who still fails and so stays off the
   * list. Firestore throttles a client that opens too many requests at once,
   * so most of these succeed the second time.
   */
  private async retryFailedPersons(): Promise<void> {
    const failed = this.personsToHydrate.filter(
      (person) =>
        !this.retryingPersons.has(person) &&
        this.personHydrationState(person).status === "failed",
    );
    if (!failed.length) return;

    this.setRetrying(failed, true);
    try {
      // TODO(TN-3859): Cancel the retry when the page unmounts.
      await new Promise((resolve) =>
        setTimeout(resolve, FAILED_PERSON_RETRY_DELAY_MS),
      );
      await this.hydrateInBatches(failed);
    } finally {
      this.setRetrying(failed, false);
    }

    const stillFailing = failed.filter(
      (person) => this.personHydrationState(person).status === "failed",
    );
    // TODO(TN-3858): Tell the staff member that these people couldn't be loaded.
    if (stillFailing.length) {
      captureMessage("People left off a caseload after their retry failed", {
        level: "warning",
        extra: {
          count: stillFailing.length,
          pseudonymizedIds: stillFailing
            .slice(0, MAX_REPORTED_PSEUDONYMIZED_IDS)
            .map((person) => person.pseudonymizedId),
        },
      });
    }
  }

  private setRetrying(persons: JusticeInvolvedPerson[], retrying: boolean) {
    runInAction(() => {
      const next = new Set(this.retryingPersons);
      persons.forEach((person) => {
        if (retrying) next.add(person);
        else next.delete(person);
      });
      this.retryingPersons = next;
    });
  }

  hydrate() {
    if (this.isDebug) return;
    this.caseloadSubscriptionsToHydrate.forEach((subscription) =>
      subscription.hydrate(),
    );
    this.populateCaseloads();
  }

  // =========================
  // Caseload Hydration State
  // =========================

  get hasOpportunities() {
    return this.workflowsStore.hasOpportunities(this.activeOpportunityTypes);
  }

  get hydrationState(): HydrationState {
    if (this.isDebug) return { status: "hydrated" };

    const caseloadState = compositeHydrationState([
      this.workflowsStore,
      ...this.caseloadSubscriptionsToHydrate,
    ]);
    if (caseloadState.status !== "hydrated") return caseloadState;
    return this.personsHydrationState;
  }

  /**
   * Combines the people's hydration states, leaving out anyone whose load
   * failed so the rest of the list still shows. The view fails only when
   * nobody loaded, and waits while everyone left is being retried.
   */
  private get personsHydrationState(): HydrationState {
    const people = this.personsToHydrate;
    const retrying = people.filter((person) =>
      this.retryingPersons.has(person),
    );
    const states = people
      .filter((person) => !this.retryingPersons.has(person))
      .map((person) => this.personHydrationState(person));
    const errors = states.flatMap((state) =>
      state.status === "failed" ? [state.error] : [],
    );
    const settled = states.filter((state) => state.status !== "failed");

    if (!settled.length && retrying.length) return { status: "loading" };
    if (!settled.length && errors.length)
      return { status: "failed", error: new AggregateError(errors) };
    return compositeHydrationState(
      settled.map((hydrationState) => ({
        hydrationState,
        hydrate: () => undefined,
      })),
    );
  }

  // =========================
  // Testing
  // =========================

  get isDebug() {
    return isTestEnv();
  }
}
