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

import * as Sentry from "@sentry/react";
import { difference } from "lodash";
import { makeAutoObservable, observable, runInAction } from "mobx";

import {
  OpportunityRecordBase,
  opportunitySchemaBase,
  OpportunityType,
} from "~datatypes";
import {
  castToError,
  compositeHydrationState,
  Hydratable,
  HydrationState,
} from "~hydration-utils";

import { FeatureGateError } from "../../errors";
import { RootStore } from "../../RootStore";
import { JusticeInvolvedPerson } from "../types";
import { OpportunityBase } from "./OpportunityBase";
import { opportunityConstructors } from "./opportunityConstructors";
import {
  OpportunityLoadPlan,
  planOpportunityLoad,
} from "./opportunityLoadPlan";
import {
  Opportunity,
  OpportunityManagerInterface,
  OpportunityMapping,
} from "./types";

/**
 * Where the manager is with loading one opportunity type. A type comes back
 * empty when the person has no records of it or none of them parse.
 */
type TypeLoad =
  | { status: "loading" }
  | { status: "loaded"; opportunities: Opportunity[] }
  | { status: "empty" }
  | { status: "failed"; error: Error };

function typesPlanned(
  plans: Map<OpportunityType, OpportunityLoadPlan>,
  kind: OpportunityLoadPlan["kind"],
): OpportunityType[] {
  return [...plans]
    .filter(([, plan]) => plan.kind === kind)
    .map(([type]) => type);
}

/**
 * Loads a person's opportunities from Firestore, one request per opportunity
 * type, and reports their combined hydration state. Which types it loads, and
 * whether it includes ineligible records, comes from planOpportunityLoad.
 */
export class OpportunityManager<PersonType extends JusticeInvolvedPerson>
  implements OpportunityManagerInterface
{
  // The opportunity types the manager is told to care about from an external
  // source. Until one is set, the manager cares about all incoming types.
  private selectedOpportunityTypes?: OpportunityType[];

  // Each type hydrate has requested. A type is absent until it is requested.
  private loads = observable.map<OpportunityType, TypeLoad>(
    {},
    { deep: false },
  );

  constructor(
    private rootStore: RootStore,
    private person: PersonType,
    private eligibleOpportunityTypes: OpportunityType[],
  ) {
    makeAutoObservable<this, "rootStore" | "person">(this, {
      rootStore: false,
      person: false,
    });
  }

  private get configs() {
    return this.rootStore.workflowsRootStore.opportunityConfigurationStore
      .opportunities;
  }

  /**
   * The enabled opportunity types in the person's own system. Clients are only
   * ever eligible for supervision opportunities and residents for
   * incarceration ones, so the manager never loads or plans the other
   * system's types.
   */
  private get enabledOpportunityTypes(): OpportunityType[] {
    const system =
      this.person.personType === "RESIDENT" ? "INCARCERATION" : "SUPERVISION";
    return this.rootStore.workflowsRootStore.opportunityConfigurationStore.enabledOpportunityTypes.filter(
      (type) => this.configs[type]?.systemType === system,
    );
  }

  get ineligibleOpportunityTypes(): OpportunityType[] {
    if (
      this.rootStore.userStore.activeFeatureVariants
        .useRecordForIneligibleOpps &&
      this.person.record.allIneligibleOpportunities
    ) {
      return this.person.record.allIneligibleOpportunities.filter((oppType) =>
        this.enabledOpportunityTypes.includes(oppType),
      );
    }
    return difference(
      this.enabledOpportunityTypes,
      this.eligibleOpportunityTypes,
    );
  }

  /**
   * The plan for each enabled opportunity type.
   */
  private get loadPlans(): Map<OpportunityType, OpportunityLoadPlan> {
    const { submittedOpportunityUpdatesStore } =
      this.rootStore.workflowsRootStore;
    return new Map(
      this.enabledOpportunityTypes.map((type) => [
        type,
        planOpportunityLoad({
          isEligible: this.eligibleOpportunityTypes.includes(type),
          isIneligible: this.ineligibleOpportunityTypes.includes(type),
          ineligibleRecords:
            this.configs[type].ineligibleRecordsInOpportunityManager,
          hasSubmittedUpdate: () =>
            submittedOpportunityUpdatesStore
              .recordIdsFor(type)
              ?.has(this.person.recordId),
        }),
      ]),
    );
  }

  /**
   * The enabled opportunity types whose records the manager loads for this
   * person.
   */
  get incomingOpportunityTypes(): OpportunityType[] {
    return typesPlanned(this.loadPlans, "load");
  }

  private get typesAwaitingSubmittedLookup(): OpportunityType[] {
    return typesPlanned(this.loadPlans, "awaitingSubmittedLookup");
  }

  setSelectedOpportunityTypes(opportunityTypes: OpportunityType[]): void {
    this.selectedOpportunityTypes = opportunityTypes;
  }

  /**
   * The opportunity types that hydrate loads and hydrationState reports on.
   */
  private get activeOpportunityTypes(): OpportunityType[] {
    return this.incomingOpportunityTypes.filter(
      (type) => this.selectedOpportunityTypes?.includes(type) ?? true,
    );
  }

  async hydrate(): Promise<void> {
    await this.loadSubmittedLookups(this.typesAwaitingSubmittedLookup);
    await this.requestTypes(this.activeOpportunityTypes);
  }

  /**
   * Loads only the given types, for views that show a few types for many
   * people. Leaves the rest of the person's types untouched, so hydrationState
   * stays unhydrated until something calls hydrate.
   */
  async hydrateTypes(types: OpportunityType[]): Promise<void> {
    await this.loadSubmittedLookups(
      this.typesAwaitingSubmittedLookup.filter((type) => types.includes(type)),
    );
    await this.requestTypes(
      this.incomingOpportunityTypes.filter((type) => types.includes(type)),
    );
  }

  private async loadSubmittedLookups(types: OpportunityType[]): Promise<void> {
    if (!types.length) return;
    const { submittedOpportunityUpdatesStore } =
      this.rootStore.workflowsRootStore;
    await Promise.all(
      types.map((type) => submittedOpportunityUpdatesStore.load(type)),
    );
  }

  /**
   * Requests each of the given types that has not loaded yet or whose last
   * load failed.
   */
  private async requestTypes(types: OpportunityType[]): Promise<void> {
    const typesToRequest = types.filter((type) => {
      const load = this.loads.get(type);
      return !load || load.status === "failed";
    });
    runInAction(() =>
      typesToRequest.forEach((type) =>
        this.loads.set(type, { status: "loading" }),
      ),
    );
    await Promise.all(typesToRequest.map((type) => this.loadType(type)));
  }

  private async loadType(opportunityType: OpportunityType): Promise<void> {
    let load: TypeLoad;
    try {
      const opportunities = await this.fetchOpportunities(opportunityType);
      load = opportunities.length
        ? { status: "loaded", opportunities }
        : { status: "empty" };
    } catch (e) {
      Sentry.captureException(e);
      load = { status: "failed", error: castToError(e) };
    }
    runInAction(() => this.loads.set(opportunityType, load));
  }

  /**
   * Fetches the person's records of the given type and returns an opportunity
   * for each record that parses, having started its hydration.
   */
  private async fetchOpportunities(
    opportunityType: OpportunityType,
  ): Promise<Opportunity[]> {
    const tenantId = this.rootStore.currentTenantId;
    if (!tenantId) throw new Error("No tenant to load opportunities for");

    const plan = this.loadPlans.get(opportunityType);
    const { firestoreCollection, supportsAlmostEligible } =
      this.configs[opportunityType];
    const records =
      await this.rootStore.firestoreStore.getOpportunitiesForJIIAndOpportunityType(
        this.person.externalId,
        firestoreCollection,
        tenantId,
        {
          includeEligible: true,
          includeAlmostEligible: supportsAlmostEligible,
          includeIneligible:
            plan?.kind === "load" ? plan.includeIneligible : false,
        },
      );

    const constructor = opportunityConstructors[opportunityType];
    return records.flatMap((record) => {
      let opp: Opportunity;
      try {
        opp = constructor
          ? new constructor(this.person as any, record, opportunityType)
          : new OpportunityBase<JusticeInvolvedPerson, OpportunityRecordBase>(
              this.person,
              opportunityType,
              this.rootStore,
              opportunitySchemaBase.parse(record),
            );
      } catch (e) {
        // don't log routine feature flag checks, but do log everything else
        if (!(e instanceof FeatureGateError)) {
          Sentry.captureException(e);
        }
        return [];
      }
      // Starts the opportunity's own Firestore subscriptions
      opp.hydrate();
      return [opp];
    });
  }

  get hydrationState(): HydrationState {
    return this.hydrationStateOf(
      this.activeOpportunityTypes,
      this.typesAwaitingSubmittedLookup,
      () => this.hydrate(),
    );
  }

  /**
   * Returns the hydration state of only the given types, the counterpart of
   * hydrateTypes.
   */
  hydrationStateFor(types: OpportunityType[]): HydrationState {
    return this.hydrationStateOf(
      this.incomingOpportunityTypes.filter((type) => types.includes(type)),
      this.typesAwaitingSubmittedLookup.filter((type) => types.includes(type)),
      () => this.hydrateTypes(types),
    );
  }

  private hydrationStateOf(
    activeTypes: OpportunityType[],
    typesAwaitingLookup: OpportunityType[],
    retry: () => Promise<void>,
  ): HydrationState {
    if (typesAwaitingLookup.length) {
      const lookupState =
        this.rootStore.workflowsRootStore.submittedOpportunityUpdatesStore.hydrationStateFor(
          typesAwaitingLookup,
        );
      if (lookupState.status !== "hydrated") return lookupState;
    }

    // A type can become active after hydrate has run, for example when a
    // person is marked submitted, so the check covers every active type.
    const hydratables: Hydratable[] = [];
    for (const type of activeTypes) {
      const load = this.loads.get(type);
      if (!load) return { status: "needs hydration" };
      switch (load.status) {
        case "loaded":
          hydratables.push(...load.opportunities);
          break;
        case "empty":
          break;
        case "loading":
        case "failed":
          hydratables.push({ hydrationState: load, hydrate: retry });
          break;
      }
    }
    return compositeHydrationState(hydratables);
  }

  /**
   * The person's opportunities of each active type that has fully hydrated.
   * A type appears as soon as it is ready, whether or not the other types are.
   */
  get opportunities(): OpportunityMapping {
    return Object.fromEntries(
      this.activeOpportunityTypes.flatMap((type) => {
        const load = this.loads.get(type);
        if (load?.status !== "loaded") return [];
        if (this.hydrationStateFor([type]).status !== "hydrated") return [];
        // The submitted update that loaded an ineligible record may belong to
        // an earlier eligibility span, in which case the record's own update
        // is not submitted and the person does not belong on the page.
        const kept =
          this.configs[type].ineligibleRecordsInOpportunityManager ===
          "submitted"
            ? load.opportunities.filter(
                (opp) => !opp.isIneligible || opp.isSubmitted,
              )
            : load.opportunities;
        return kept.length ? [[type, kept]] : [];
      }),
    );
  }
}
