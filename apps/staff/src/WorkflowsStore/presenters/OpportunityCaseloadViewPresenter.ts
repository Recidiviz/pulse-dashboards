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

import { uniq } from "lodash";
import { computed, makeObservable } from "mobx";

import { OpportunityType } from "~datatypes";
import { compositeHydrationState, HydrationState } from "~hydration-utils";

import { OpportunityConfigurationStore } from "../Opportunity/OpportunityConfigurations/OpportunityConfigurationStore";
import { JusticeInvolvedPerson } from "../types";
import { WorkflowsStore } from "../WorkflowsStore";
import { CaseloadOpportunitiesPresenter } from "./CaseloadOpportunitiesPresenter";

export class OpportunityCaseloadViewPresenter extends CaseloadOpportunitiesPresenter {
  constructor(
    protected readonly workflowsStore: WorkflowsStore,
    protected readonly opportunityConfigurationStore: OpportunityConfigurationStore,
    private readonly _opportunityType: OpportunityType,
  ) {
    super(workflowsStore);
    makeObservable<
      OpportunityCaseloadViewPresenter,
      "opportunityConfiguration"
    >(this, {
      labels: computed,
      opportunityConfiguration: computed,
    });
  }

  private get opportunityConfiguration() {
    return this.opportunityConfigurationStore.opportunities[
      this.opportunityType
    ];
  }

  public override get opportunityType(): OpportunityType {
    return this._opportunityType;
  }

  private get surfacedOpportunityTypes(): OpportunityType[] {
    const linked = this.opportunityConfiguration?.linkedOverdueOpportunityType;
    return linked ? [this.opportunityType, linked] : [this.opportunityType];
  }

  // A person can have records of many types, but this view lists only these and
  // the types they read, so loading the rest would multiply Firestore requests.
  protected override get typesToHydrate(): OpportunityType[] {
    const config = this.opportunityConfiguration;
    return uniq([
      ...this.surfacedOpportunityTypes,
      ...(config?.companionOpportunityTypes ?? []),
      ...(config?.snoozeCompanionOpportunityTypes ?? []),
    ]);
  }

  protected override get personsToHydrate(): JusticeInvolvedPerson[] {
    return this.workflowsStore.caseloadPersons.filter((person) =>
      person.opportunityManager.incomingOpportunityTypes.some((type) =>
        this.surfacedOpportunityTypes.includes(type),
      ),
    );
  }

  /**
   * The surfaced types whose configuration loads ineligible records for
   * people marked submitted.
   */
  private get typesHydratingSubmittedIneligible(): OpportunityType[] {
    return this.surfacedOpportunityTypes.filter(
      (type) =>
        this.opportunityConfigurationStore.opportunities[type]
          ?.ineligibleRecordsInOpportunityManager === "submitted",
    );
  }

  private get submittedOpportunityUpdatesStore() {
    return this.workflowsStore.rootStore.workflowsRootStore
      .submittedOpportunityUpdatesStore;
  }

  override async populateCaseloads(): Promise<void> {
    // Most opportunities have no lookup to wait for, and their managers must
    // start hydrating before this method first yields.
    const types = this.typesHydratingSubmittedIneligible;
    if (types.length)
      await Promise.all(
        types.map((type) => this.submittedOpportunityUpdatesStore.load(type)),
      );
    return super.populateCaseloads();
  }

  hydrate(): void {
    this.opportunityConfigurationStore.hydrate();
    super.hydrate();
  }

  override get hydrationState(): HydrationState {
    if (this.isDebug) return { status: "hydrated" };

    const lookupState = this.submittedOpportunityUpdatesStore.hydrationStateFor(
      this.typesHydratingSubmittedIneligible,
    );
    if (lookupState.status === "hydrated") return super.hydrationState;

    // Until the lookups finish, the people to hydrate may be missing those
    // who are ineligible but submitted.
    return compositeHydrationState([
      this.workflowsStore,
      { hydrationState: lookupState, hydrate: () => undefined },
    ]);
  }
}
