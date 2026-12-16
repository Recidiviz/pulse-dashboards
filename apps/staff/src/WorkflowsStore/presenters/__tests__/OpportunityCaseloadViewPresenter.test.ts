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

import { OpportunityType } from "~datatypes";

import { IneligibleRecordsInOpportunityManager } from "../../Opportunity/OpportunityConfigurations/interfaces/OpportunityConfiguration";
import { OpportunityConfigurationStore } from "../../Opportunity/OpportunityConfigurations/OpportunityConfigurationStore";
import { WorkflowsStore } from "../../WorkflowsStore";
import { OpportunityCaseloadViewPresenter } from "../OpportunityCaseloadViewPresenter";

let workflowsStore: WorkflowsStore;
let opportunityConfigurationStore: OpportunityConfigurationStore;
let presenter: OpportunityCaseloadViewPresenter;

const MOCK_OPPORTUNITY_TYPE = "type1";
const MOCK_OPPORTUNITY_CONFIG = {
  type1: { label: "Opportunity Type 1" },
};

beforeEach(() => {
  workflowsStore = {
    selectedOpportunityType: MOCK_OPPORTUNITY_TYPE,
  } as unknown as WorkflowsStore;

  opportunityConfigurationStore = {
    opportunities: MOCK_OPPORTUNITY_CONFIG,
  } as unknown as OpportunityConfigurationStore;

  presenter = new OpportunityCaseloadViewPresenter(
    workflowsStore,
    opportunityConfigurationStore,
    MOCK_OPPORTUNITY_TYPE as OpportunityType,
  );
});

describe("the page's opportunity type", () => {
  it("returns the selected opportunity type from workflowsStore", () => {
    expect(presenter.opportunityType).toBe(MOCK_OPPORTUNITY_TYPE);
  });

  it("returns the opportunity configuration based on the selected opportunity type", () => {
    // @ts-expect-error opportunityConfiguration is private
    expect(presenter.opportunityConfiguration).toEqual(
      MOCK_OPPORTUNITY_CONFIG[MOCK_OPPORTUNITY_TYPE],
    );
  });
});

describe("which people the page hydrates", () => {
  /** A person whose manager reports the given incoming types. */
  function personWith(incomingOpportunityTypes: string[]) {
    return {
      opportunityManager: {
        incomingOpportunityTypes,
        hydrationState: { status: "needs hydration" },
        hydrationStateFor: vi.fn(() => ({ status: "needs hydration" })),
        hydrate: vi.fn().mockResolvedValue(undefined),
        hydrateTypes: vi.fn().mockResolvedValue(undefined),
      },
    };
  }

  function presenterFor(
    persons: ReturnType<typeof personWith>[],
    config: Record<string, unknown> = {},
  ) {
    return new OpportunityCaseloadViewPresenter(
      { caseloadPersons: persons } as unknown as WorkflowsStore,
      {
        opportunities: { type1: config },
      } as unknown as OpportunityConfigurationStore,
      MOCK_OPPORTUNITY_TYPE as OpportunityType,
    );
  }

  it("hydrates only the people the page's type could surface", async () => {
    const surfaced = personWith(["type1", "type2"]);
    const other = personWith(["type2"]);

    await presenterFor([surfaced, other]).populateCaseloads();

    expect(
      surfaced.opportunityManager.hydrateTypes,
    ).toHaveBeenCalledExactlyOnceWith(["type1"]);
    expect(other.opportunityManager.hydrateTypes).not.toHaveBeenCalled();
  });

  it("loads only the page's types, not every type a person has", async () => {
    const surfaced = personWith(["type1", "type2"]);

    await presenterFor([surfaced]).populateCaseloads();

    expect(surfaced.opportunityManager.hydrate).not.toHaveBeenCalled();
  });

  it("also hydrates the people the linked overdue type could surface", async () => {
    // The list's overdue callout counts that type's eligible opportunities.
    const overdue = personWith(["overdueType"]);

    await presenterFor([overdue], {
      linkedOverdueOpportunityType: "overdueType",
    }).populateCaseloads();

    expect(
      overdue.opportunityManager.hydrateTypes,
    ).toHaveBeenCalledExactlyOnceWith(["type1", "overdueType"]);
  });

  it("also loads the types the page's opportunities read", async () => {
    const surfaced = personWith(["type1", "companionType", "snoozeType"]);

    await presenterFor([surfaced], {
      companionOpportunityTypes: ["companionType"],
      snoozeCompanionOpportunityTypes: ["snoozeType", "type1"],
    }).populateCaseloads();

    expect(
      surfaced.opportunityManager.hydrateTypes,
    ).toHaveBeenCalledExactlyOnceWith(["type1", "companionType", "snoozeType"]);
  });

  it("does not hydrate people who have only a companion type", async () => {
    const companionOnly = personWith(["companionType"]);

    await presenterFor([companionOnly], {
      companionOpportunityTypes: ["companionType"],
    }).populateCaseloads();

    expect(
      companionOnly.opportunityManager.hydrateTypes,
    ).not.toHaveBeenCalled();
  });
});

describe("people marked submitted while ineligible", () => {
  /**
   * A stand-in for the store of submitted updates. Its lookup resolves when
   * the test calls finishLookup, and finishing it makes the given person start
   * surfacing the page's type, as their manager would.
   */
  function fakeSubmittedUpdatesStore() {
    let finishLookup: () => void = () => undefined;
    const lookup = new Promise<void>((resolve) => {
      finishLookup = resolve;
    });
    return {
      store: {
        load: vi.fn(() => lookup),
        hydrationStateFor: vi.fn(() => ({ status: "loading" })),
      },
      finishLookup: () => finishLookup(),
    };
  }

  function ineligiblePerson() {
    return {
      opportunityManager: {
        incomingOpportunityTypes: [] as string[],
        hydrationState: { status: "needs hydration" },
        hydrationStateFor: vi.fn(() => ({ status: "needs hydration" })),
        hydrate: vi.fn().mockResolvedValue(undefined),
        hydrateTypes: vi.fn().mockResolvedValue(undefined),
      },
    };
  }

  function presenterFor(
    persons: ReturnType<typeof ineligiblePerson>[],
    store: ReturnType<typeof fakeSubmittedUpdatesStore>["store"],
    ineligibleRecordsInOpportunityManager: IneligibleRecordsInOpportunityManager,
  ) {
    return new OpportunityCaseloadViewPresenter(
      {
        caseloadPersons: persons,
        hydrationState: { status: "hydrated" },
        rootStore: {
          workflowsRootStore: { submittedOpportunityUpdatesStore: store },
        },
      } as unknown as WorkflowsStore,
      {
        opportunities: {
          type1: { ineligibleRecordsInOpportunityManager },
        },
      } as unknown as OpportunityConfigurationStore,
      MOCK_OPPORTUNITY_TYPE as OpportunityType,
    );
  }

  it("hydrates the people the lookup adds, once it finishes", async () => {
    const { store, finishLookup } = fakeSubmittedUpdatesStore();
    const submitted = ineligiblePerson();
    const untouched = ineligiblePerson();

    const populated = presenterFor(
      [submitted, untouched],
      store,
      "submitted",
    ).populateCaseloads();
    expect(store.load).toHaveBeenCalledExactlyOnceWith("type1");

    submitted.opportunityManager.incomingOpportunityTypes.push("type1");
    finishLookup();
    await populated;

    expect(submitted.opportunityManager.hydrateTypes).toHaveBeenCalledTimes(1);
    expect(untouched.opportunityManager.hydrateTypes).not.toHaveBeenCalled();
  });

  it("does not look up submitted updates when the configuration is off", async () => {
    const { store } = fakeSubmittedUpdatesStore();

    await presenterFor([ineligiblePerson()], store, "none").populateCaseloads();

    expect(store.load).not.toHaveBeenCalled();
  });

  it("is loading while the lookup is", () => {
    const { store } = fakeSubmittedUpdatesStore();
    const presenter = presenterFor([], store, "submitted");
    vi.spyOn(presenter, "isDebug", "get").mockReturnValue(false);

    expect(presenter.hydrationState).toEqual({ status: "loading" });
  });
});
