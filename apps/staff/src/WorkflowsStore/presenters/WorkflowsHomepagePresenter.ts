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

import pluralize from "pluralize";

import { OpportunityType, SystemId } from "~datatypes";
import {
  compositeHydrationState,
  Hydratable,
  HydrationState,
  isHydrated,
} from "~hydration-utils";

import {
  EMPTY_SUMMARY,
  hasDisplayableTabs,
  type OpportunitySummaryData,
  summaryFromCounts,
  summaryFromOpportunities,
} from "../../core/WorkflowsHomepage/summaryData";
import { Client } from "../Client";
import { Opportunity, OpportunityTab } from "../Opportunity";
import { OpportunityConfigurationStore } from "../Opportunity/OpportunityConfigurations/OpportunityConfigurationStore";
import { JusticeInvolvedPerson } from "../types";
import { opportunitiesByTabForType } from "../utils";
import { WorkflowsStore } from "../WorkflowsStore";
import { CaseloadOpportunitiesPresenter } from "./CaseloadOpportunitiesPresenter";

enum HomepageSpot {
  BOTTOM,
  CARD,
}

export class WorkflowsHomepagePresenter extends CaseloadOpportunitiesPresenter {
  constructor(
    workflowsStore: WorkflowsStore,
    private opportunityConfigurationStore: OpportunityConfigurationStore,
  ) {
    super(workflowsStore);
  }

  /**
   * Whether the homepage reads its opportunities from Typesense. The condition
   * lives on `SearchStore`, which `OpportunitySearchManager` also reads.
   */
  get useTypesenseHomepage(): boolean {
    // Optional: a store that cannot answer means the Firestore path.
    // Defaulting on would move a tenant across by accident.
    return Boolean(this.workflowsStore.searchStore?.isTypesenseHomepageEnabled);
  }

  /**
   * What each type's card renders, from whichever source the gate selects.
   *
   * Both paths resolve here rather than in the components, because the two
   * headline counts are legitimately different: a hydrated list applies the
   * type's `countByFunction`, while the search path can only sum its buckets.
   */
  get summaryByType(): Partial<
    Record<OpportunityType, OpportunitySummaryData>
  > {
    if (!this.useTypesenseHomepage) {
      return Object.fromEntries(
        Object.entries(this.opportunitiesByType ?? {}).map(
          ([type, opportunities]) => [
            type,
            summaryFromOpportunities(opportunities ?? []),
          ],
        ),
      );
    }

    const { countsByType, totalsByType, peopleByType, alertsByType } =
      this.workflowsStore.searchStore.opportunitySearchManager;

    return Object.fromEntries(
      Object.entries(countsByType).map(([type, tabCounts]) => [
        type,
        summaryFromCounts(
          tabCounts,
          totalsByType?.[type] ?? 0,
          peopleByType?.[type],
          alertsByType?.[type],
        ),
      ]),
    );
  }

  /**
   * Whether the page has anything to show. Gates the whole summaries block.
   * The Firestore version reads hydrated opportunities, which Typesense not
   * fetch, so the block would never render however many the census counted.
   */
  get hasOpportunities(): boolean {
    if (!this.useTypesenseHomepage) return super.hasOpportunities;
    return Object.entries(this.summaryByType).some(([type, summary]) =>
      this.hasDisplayableSummary(type, summary ?? EMPTY_SUMMARY),
    );
  }

  /** Whether a type's card would render any tab the first tab group displays. */
  private hasDisplayableSummary(
    opportunityType: string,
    summary: OpportunitySummaryData,
  ): boolean {
    return hasDisplayableTabs(
      summary,
      this.opportunityConfigurationStore.opportunities[
        opportunityType as OpportunityType
      ]?.tabGroups ?? {},
    );
  }

  /**
   * Whether every ENABLED supervision search config selects officers, which is
   * what bounds the task fan-out. Disables the Tasks card if District search is enabled
   */
  private get isOfficerOnlySupervisionSearch(): boolean {
    const searchConfigs =
      this.workflowsStore.systemConfigFor("SUPERVISION").search ?? [];
    return (
      searchConfigs.length > 0 &&
      searchConfigs.every(
        (c) => c.searchField.length === 1 && c.searchField[0] === "officerId",
      )
    );
  }

  /**
   * Under typesense we generate the homepage summaries without actually hydrating anyone
   */
  protected override get personsToHydrate(): JusticeInvolvedPerson[] {
    return this.useTypesenseHomepage ? [] : super.personsToHydrate;
  }

  get shouldHydrateTasks() {
    if (
      this.workflowsStore.activeSystem === "INCARCERATION" ||
      !this.workflowsStore.rootStore.userStore.canUserAccessTasks
    ) {
      return false;
    }

    // The caseload is still fetched from Firestore under typesenseHomepage, so these are
    // the same subscriptions Firestore hydrated homepage opens. Tasks move to Typesense in
    // phase 4.
    if (this.useTypesenseHomepage) {
      // Statewide, that would be one tasks subscription per person.
      if (this.workflowsStore.searchStore.isSearchingAllCaseloads) return false;
      return this.isOfficerOnlySupervisionSearch;
    }

    return true;
  }

  /**
   * Re-runs the count search, on every mount of the homepage.
   *
   * The manager's reaction watches the tenant, system and selection — none of
   * which an officer changes by acting on an opportunity, so without this a
   * snooze taken elsewhere leaves these counts stale.
   *
   * Cheap to repeat: `search()` guards races, and the plan is one
   * `multi_search`.
   */
  refreshCounts(): void {
    if (!this.useTypesenseHomepage) return;
    void this.workflowsStore.searchStore.opportunitySearchManager.search();
  }

  hydrate() {
    // Hydrate opportunities
    super.hydrate();

    this.refreshCounts();

    // Possibly hydrate tasks
    if (this.shouldHydrateTasks) {
      this.workflowsStore.caseloadPersons.forEach((person) => {
        // it's possible that caseloadPersons is a mix of clients and residents
        // when multiple caseloads from different system types are selected
        if (
          person instanceof Client &&
          person.supervisionTasks &&
          !isHydrated(person.supervisionTasks)
        ) {
          person.supervisionTasks.hydrate();
        }
      });
    }
  }

  get hydrationState(): HydrationState {
    if (this.isDebug) {
      return { status: "hydrated" };
    }

    const opportunityHydrators: Hydratable[] = [
      this.workflowsStore,
      ...this.personsToHydrate.map((person) => person.opportunityManager),
      ...(this.useTypesenseHomepage
        ? [this.workflowsStore.searchStore.opportunitySearchManager]
        : []),
    ];

    if (this.shouldHydrateTasks) {
      // If tasks are available, take into account tasks in the hydration state,
      // so that we continue hydration until both tasks and opportunities are hydrated
      const taskHydrators = this.workflowsStore.caseloadPersons
        .flatMap((person) =>
          person.supervisionTasks ? [person.supervisionTasks] : [],
        )
        .concat();
      return compositeHydrationState(
        opportunityHydrators.concat(taskHydrators),
      );
    } else {
      return compositeHydrationState(opportunityHydrators);
    }
  }

  private get listOfSelectedOpportunitiesText() {
    const { opportunities } = this.opportunityConfigurationStore;

    const labels = this.activeOpportunityTypes
      .slice(0, 2)
      .map((ot) => opportunities[ot].label);
    return labels.join(" and ");
  }

  // Resolves the human-facing noun to describe search hits for a given
  // system, defaulting to a fallback when the tenant has no titles configured
  // for that system. Officer-shaped titles get swapped for "caseload" — same
  // callback semantics the old SearchStore.searchTitleOverride had, inlined
  // here since this is the only consumer that still needs it.
  private titleForSystem(
    system: SystemId | undefined,
    fallback: string,
  ): string {
    if (!system || system === "ALL") return fallback;
    const { searchTypeOverride } = this.workflowsStore.searchStore;
    const search = this.workflowsStore.systemConfigFor(system).search;

    let resolved = fallback;
    if (searchTypeOverride) {
      const selected = search.find((s) => s.searchType === searchTypeOverride);
      if (selected) resolved = selected.searchTitle;
    } else if (search.length === 1 && search[0].searchTitle) {
      resolved = search[0].searchTitle;
    }

    return [
      "case manager",
      "prison counselor",
      "officer",
      "agent",
      "supervision officer",
    ].includes(resolved)
      ? "caseload"
      : resolved;
  }

  private get searchResultLabel() {
    const {
      activeSystem,
      searchStore: { selectedSearchIds, searchTypeOverride },
    } = this.workflowsStore;

    const searchIdsCount = selectedSearchIds.length;
    const incarcerationTitle = this.titleForSystem("INCARCERATION", "location");
    const activeSystemTitle = this.titleForSystem(activeSystem, "caseload");

    return activeSystem === "ALL" &&
      !searchTypeOverride &&
      incarcerationTitle !== "caseload"
      ? `${pluralize("caseload", searchIdsCount)} and/or ${pluralize(incarcerationTitle, searchIdsCount)}`
      : pluralize(activeSystemTitle, searchIdsCount);
  }

  get userGivenNames() {
    return this.workflowsStore.user?.info.givenNames;
  }

  get isTypesenseSearchEnabled(): boolean {
    return this.workflowsStore.searchStore.isTypesenseSearchEnabled;
  }

  get isCaseloadLoaded(): boolean {
    return this.workflowsStore.caseloadLoaded();
  }

  private get searchPromptForActiveSystem(): string {
    switch (this.workflowsStore.activeSystem) {
      case "SUPERVISION":
        return "Search for someone's caseload to see the people on it.";
      case "INCARCERATION":
        return this.workflowsStore
          .systemConfigFor("INCARCERATION")
          .search.some((s) => s.searchType === "INCARCERATION_OFFICER")
          ? "Search for someone's caseload or a facility to see the people on it."
          : "Search a facility to see the people in it.";
      default:
        return "Search for someone's caseload or a facility to see the people on it.";
    }
  }

  get welcomeCtaAndHeaderText(): { ctaText: string; headerText: string } {
    if (this.isTypesenseSearchEnabled) {
      return {
        headerText: "Opportunities",
        ctaText: this.searchPromptForActiveSystem,
      };
    }

    const { listOfSelectedOpportunities } = this.labels;
    const salutation = this.userGivenNames
      ? `Hi, ${this.userGivenNames}.`
      : "Hi.";
    return {
      headerText: salutation,
      ctaText: `Search above to review and refer people eligible for opportunities like ${listOfSelectedOpportunities}.`,
    };
  }

  get labels() {
    return {
      ...super.labels,
      searchResultLabel: this.searchResultLabel,
      listOfSelectedOpportunities: this.listOfSelectedOpportunitiesText,
      workflowsSearchFieldTitle:
        this.workflowsStore.searchStore.workflowsSearchFieldTitle,
    };
  }

  get supportsMultipleSystems() {
    return this.workflowsStore.supportsMultipleSystems;
  }

  /**
   * Return true if tasks should be shown on the homepage in some form.
   */
  get showTasksSummary() {
    const { currentTenantConfig } = this.workflowsStore.rootStore.tenantStore;
    return (
      // tasks exists for this tenant, and
      !!currentTenantConfig?.navigation?.workflows?.includes("tasks") &&
      // the current caseload has tasks available, and
      this.workflowsStore.hasSupervisionTasks &&
      // the current user has access to tasks, and
      this.workflowsStore.rootStore.userStore.canUserAccessTasks &&
      // this page hydrates tasks, so tasks hydrated for an earlier selection
      // (e.g. before switching to all caseloads) are not shown
      this.shouldHydrateTasks
    );
  }

  /**
   * Return location of the tasks on the workflows homepage relative to the opportunity summaries
   */
  get tasksSummaryLocation(): HomepageSpot {
    if (
      this.workflowsStore.rootStore.userStore.activeFeatureVariants
        .tasksRoutePlanner
    ) {
      return HomepageSpot.CARD;
    } else {
      return HomepageSpot.BOTTOM;
    }
  }

  get showTasksSummaryBottom() {
    return (
      this.showTasksSummary && this.tasksSummaryLocation === HomepageSpot.BOTTOM
    );
  }
  get showTasksSummaryCard() {
    return (
      this.showTasksSummary && this.tasksSummaryLocation === HomepageSpot.CARD
    );
  }

  get tasks() {
    return this.workflowsStore.supervisionTasks;
  }

  // Match the tabs displayed by OpportunityTypeSummary
  private hasDisplayableOpportunities(opps: Opportunity[]): boolean {
    if (!opps.length) return false;
    const displayedTabs: readonly OpportunityTab[] =
      Object.values(opps[0].config.tabGroups)[0] ?? [];
    return Object.keys(opportunitiesByTabForType(opps)).some((tab) =>
      displayedTabs.includes(tab as OpportunityTab),
    );
  }

  get ctaAndHeaderText(): { ctaText?: string; headerText?: string } {
    const { searchResultLabel } = this.labels;

    const { isSearchingAllCaseloads } = this.workflowsStore.searchStore;

    // `opportunitiesByType` is empty under the gate, so reading it here would
    // assert "no eligible opportunities" over a page full of them.
    const noOpportunities = this.useTypesenseHomepage
      ? !Object.entries(this.summaryByType).some(([type, summary]) =>
          this.hasDisplayableSummary(type, summary ?? EMPTY_SUMMARY),
        )
      : Object.values(this.opportunitiesByType ?? {}).every(
          (opps) => !this.hasDisplayableOpportunities(opps ?? []),
        );
    const noSearchResults = !this.showTasksSummary && noOpportunities;

    const salutation = this.userGivenNames
      ? `Hi, ${this.userGivenNames}.`
      : "Hi.";
    // If no search ids are selected, show a welcome message.
    if (!this.workflowsStore.searchStore.hasSelectedSearch) {
      return this.welcomeCtaAndHeaderText;
    }

    const noResultsCta = isSearchingAllCaseloads
      ? "There are no eligible opportunities across all caseloads."
      : "None of the selected caseloads have eligible opportunities. Search for another caseload.";
    const foundItems = isSearchingAllCaseloads
      ? "We’ve found some outstanding items across all caseloads"
      : `We’ve found some outstanding items across ${this.selectedSearchIds.length} ${searchResultLabel}`;

    // Without the FV, keep the original single-header styling: the "no results"
    // copy is a lone CTA and the "found items" copy is one Serif header line.
    if (!this.isTypesenseSearchEnabled) {
      return noSearchResults
        ? { ctaText: noResultsCta }
        : { headerText: `${salutation} ${foundItems}` };
    }

    // With the FV, both lines are fixed in place. The header never changes and
    // the line below it is never empty, so selecting a caseload swaps the copy
    // rather than resizing the page under the cursor.
    return {
      headerText: "Opportunities",
      ctaText: noSearchResults
        ? noResultsCta
        : this.searchPromptForActiveSystem,
    };
  }

  get hasSelectedSearch(): boolean {
    return this.workflowsStore.searchStore.hasSelectedSearch;
  }

  get resultsSettled(): boolean {
    return this.hasSelectedSearch && this.isCaseloadLoaded && isHydrated(this);
  }

  // Copy for the header rendered above the search bar (typesense search FV)
  get aboveHeaderCopy(): { headerText?: string; callToActionText?: string } {
    if (!this.isTypesenseSearchEnabled) return {};

    const { headerText, ctaText } = this.resultsSettled
      ? this.ctaAndHeaderText
      : this.welcomeCtaAndHeaderText;

    return { headerText, callToActionText: ctaText };
  }

  // Copy for the WorkflowsResults header below the search bar. Empty when the
  // typesense search FV moves the copy above the search bar.
  get workflowsResultCopy(): {
    headerText?: string;
    callToActionText?: string;
  } {
    if (this.isTypesenseSearchEnabled) return {};

    const { headerText, ctaText } = this.ctaAndHeaderText;
    return { headerText, callToActionText: ctaText };
  }
}
