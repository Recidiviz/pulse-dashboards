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

import {
  autorun,
  configure,
  IObservableValue,
  observable,
  runInAction,
} from "mobx";
import { MockInstance } from "vitest";

import {
  ClientRecord,
  OpportunityType,
  WorkflowsResidentRecord,
} from "~datatypes";
import { isHydrated } from "~hydration-utils";

import { mockOpportunityConfigs } from "../../../core/__tests__/testUtils";
import FirestoreStore from "../../../FirestoreStore";
import { RootStore } from "../../../RootStore";
import { mockIneligibleClient, mockResidents } from "../../__fixtures__";
import { Client } from "../../Client";
import { Resident } from "../../Resident";
import { JusticeInvolvedPerson } from "../../types";
import { ineligibleClientRecord } from "../__fixtures__";
import { OpportunityBase } from "../OpportunityBase";
import { OpportunityManager } from "../OpportunityManager";
import { SubmittedOpportunityUpdatesStore } from "../SubmittedOpportunityUpdatesStore";
import { LSUOpportunity } from "../UsId";
import {
  EarnedDischargeReferralRecordFixture,
  LSUReferralRecordFixture,
  pastFTRDRecordEligibleFixture,
} from "../UsId/__fixtures__";
import { isEligibleOrAlmostEligible } from "../utils/formUtils";

let rootStore: RootStore;
let person: JusticeInvolvedPerson;
const lsuEligibleClient: ClientRecord = {
  ...mockIneligibleClient,
  allEligibleOpportunities: ["LSU"],
};
const ineligibleResident: WorkflowsResidentRecord = {
  ...mockResidents[0],
  allEligibleOpportunities: [],
};

beforeEach(() => {
  // this lets us spy on observables, e.g. computed getters
  configure({ safeDescriptors: false });
  vi.restoreAllMocks();
  vi.resetAllMocks();
  rootStore = new RootStore();
});

afterEach(() => {
  configure({ safeDescriptors: true });
});

function setTestEnabledOppTypes(oppTypes: OpportunityType[]) {
  vi.spyOn(
    rootStore.workflowsRootStore.opportunityConfigurationStore,
    "enabledOpportunityTypes",
    "get",
  ).mockReturnValue(oppTypes);
}

describe("instantiation", () => {
  beforeEach(() => {
    rootStore.workflowsRootStore.opportunityConfigurationStore.mockHydrated();
  });

  test("ineligible resident", () => {
    setTestEnabledOppTypes(["usTnInitialClassification2026Policy"]);
    vi.spyOn(
      rootStore.userStore,
      "activeFeatureVariants",
      "get",
    ).mockReturnValue({ useRecordForIneligibleOpps: {} });
    person = new Resident(
      {
        ...ineligibleResident,
        allIneligibleOpportunities: [
          "usTnAnnualReclassification2026PolicyV2",
          "usTnInitialClassification2026Policy",
        ],
      },
      rootStore,
    );

    const supportedIneligibleOpps = Object.entries(mockOpportunityConfigs)
      .filter(
        ([oppType, config]) =>
          config.ineligibleRecordsInOpportunityManager === "all" &&
          person.record.allIneligibleOpportunities?.includes(
            oppType as OpportunityType,
          ) &&
          person.opportunityManager.incomingOpportunityTypes.includes(
            oppType as OpportunityType,
          ),
      )
      .map(([oppType, _]) => oppType);

    expect(supportedIneligibleOpps).toEqual([
      "usTnInitialClassification2026Policy",
    ]);
    // @ts-expect-error
    expect(person.opportunityManager.activeOpportunityTypes).toEqual(
      supportedIneligibleOpps,
    );
    expect(person.opportunityManager.opportunities).toBeEmptyObject();
    // There are opportunities we have not yet hydrated
    expect(isHydrated(person.opportunityManager)).toBeFalse();
  });

  test("a client is not planned for incarceration opportunities", () => {
    setTestEnabledOppTypes([
      "LSU",
      "usMiAnnualClassificationReview2026Policy",
      "usTnInitialClassification2026Policy",
    ]);
    person = new Client(lsuEligibleClient, rootStore);
    const loadSpy = vi.spyOn(
      rootStore.workflowsRootStore.submittedOpportunityUpdatesStore,
      "load",
    );

    expect(person.opportunityManager.ineligibleOpportunityTypes).toBeEmpty();
    expect(person.opportunityManager.incomingOpportunityTypes).toEqual(["LSU"]);
    // @ts-expect-error - private
    expect(person.opportunityManager.typesAwaitingSubmittedLookup).toBeEmpty();
    expect(loadSpy).not.toHaveBeenCalled();
  });

  test("a resident is not planned for supervision opportunities", () => {
    setTestEnabledOppTypes(["LSU", "usTnInitialClassification2026Policy"]);
    person = new Resident(
      { ...ineligibleResident, allEligibleOpportunities: ["LSU"] },
      rootStore,
    );

    expect(person.opportunityManager.ineligibleOpportunityTypes).toEqual([
      "usTnInitialClassification2026Policy",
    ]);
    expect(person.opportunityManager.incomingOpportunityTypes).toEqual([
      "usTnInitialClassification2026Policy",
    ]);
  });

  describe("LSU eligible client", () => {
    test("LSU is not enabled", () => {
      setTestEnabledOppTypes(["pastFTRD"]);
      person = new Client(lsuEligibleClient, rootStore);
      // @ts-ignore
      expect(person.opportunityManager.activeOpportunityTypes).toBeEmpty();
    });

    test("LSU is only one enabled", () => {
      setTestEnabledOppTypes(["LSU"]);
      person = new Client(lsuEligibleClient, rootStore);
      // @ts-ignore
      expect(person.opportunityManager.activeOpportunityTypes).toEqual(["LSU"]);
    });

    test("LSU is one of multiple enabled", () => {
      setTestEnabledOppTypes(["LSU", "pastFTRD"]);
      person = new Client(lsuEligibleClient, rootStore);
      // @ts-ignore
      expect(person.opportunityManager.activeOpportunityTypes).toEqual(["LSU"]);
    });
  });
});

describe("hydrate", () => {
  describe("single eligible opportunity for person", () => {
    beforeEach(() => {
      setTestEnabledOppTypes(["LSU"]);
      rootStore.tenantStore.currentTenantId = "US_ID";
      rootStore.workflowsRootStore.opportunityConfigurationStore.mockHydrated();
      person = new Client(lsuEligibleClient, rootStore);

      vi.spyOn(
        FirestoreStore.prototype,
        "getOpportunitiesForJIIAndOpportunityType",
      ).mockResolvedValue([
        {
          ...LSUReferralRecordFixture,
        },
      ]);
    });

    test("successful individual opportunity hydration", async () => {
      vi.spyOn(
        OpportunityBase.prototype,
        "hydrationState",
        "get",
      ).mockReturnValue({ status: "hydrated" });

      await person.opportunityManager.hydrate();
      expect(isHydrated(person.opportunityManager)).toBeTrue();
      expect(person.opportunities).not.toBeEmptyObject();
    });

    test("failed individual opportunity hydration", async () => {
      vi.spyOn(
        OpportunityBase.prototype,
        "hydrationState",
        "get",
      ).mockReturnValue({ status: "failed", error: new Error() });

      await person.opportunityManager.hydrate();
      expect(person.opportunityManager.hydrationState.status).toBe("failed");
      expect(person.opportunities).toBeEmptyObject();
    });
  });

  describe("ineligible records loaded for people with a submitted update", () => {
    let fetchSpy: MockInstance<
      FirestoreStore["getOpportunitiesForJIIAndOpportunityType"]
    >;
    let isSubmittedSpy: MockInstance<() => boolean>;
    let loadSpy: MockInstance<SubmittedOpportunityUpdatesStore["load"]>;
    // The lookup's results, undefined until it finishes
    let submittedRecordIds: IObservableValue<Set<string> | undefined>;
    let finishLookup: () => void;

    /** Finishes the lookup of submitted updates with the given record ids. */
    function lookupFinds(recordIds: string[]) {
      runInAction(() => submittedRecordIds.set(new Set(recordIds)));
      finishLookup();
    }

    beforeEach(() => {
      setTestEnabledOppTypes(["LSU", "pastFTRD"]);
      rootStore.tenantStore.currentTenantId = "US_ID";
      rootStore.workflowsRootStore.opportunityConfigurationStore.mockHydrated();
      Object.defineProperty(
        rootStore.workflowsRootStore.opportunityConfigurationStore
          .opportunities["LSU"],
        "ineligibleRecordsInOpportunityManager",
        { value: "submitted", configurable: true },
      );

      submittedRecordIds = observable.box(undefined, { deep: false });
      const lookup = new Promise<void>((resolve) => {
        finishLookup = resolve;
      });
      const store =
        rootStore.workflowsRootStore.submittedOpportunityUpdatesStore;
      loadSpy = vi.spyOn(store, "load").mockReturnValue(lookup);
      vi.spyOn(store, "recordIdsFor").mockImplementation(() =>
        submittedRecordIds.get(),
      );
      vi.spyOn(store, "hydrationStateFor").mockImplementation((types) => {
        if (!types.length || submittedRecordIds.get())
          return { status: "hydrated" };
        return {
          status: loadSpy.mock.calls.length ? "loading" : "needs hydration",
        };
      });

      person = new Client(mockIneligibleClient, rootStore);

      fetchSpy = vi
        .spyOn(
          FirestoreStore.prototype,
          "getOpportunitiesForJIIAndOpportunityType",
        )
        .mockResolvedValue([{ ...LSUReferralRecordFixture }]);
      vi.spyOn(
        OpportunityBase.prototype,
        "hydrationState",
        "get",
      ).mockReturnValue({ status: "hydrated" });
      vi.spyOn(
        OpportunityBase.prototype,
        "isIneligible",
        "get",
      ).mockReturnValue(true);
      isSubmittedSpy = vi
        .spyOn(OpportunityBase.prototype, "isSubmitted", "get")
        .mockReturnValue(true);
    });

    afterEach(() => {
      // The configs are a shared fixture.
      delete (
        mockOpportunityConfigs["LSU"] as Partial<
          (typeof mockOpportunityConfigs)["LSU"]
        >
      ).ineligibleRecordsInOpportunityManager;
    });

    test("hydration waits for the lookup before fetching", async () => {
      expect(person.opportunityManager.hydrationState).toEqual({
        status: "needs hydration",
      });

      const hydrated = person.opportunityManager.hydrate();

      expect(loadSpy).toHaveBeenCalledExactlyOnceWith("LSU");
      expect(person.opportunityManager.hydrationState).toEqual({
        status: "loading",
      });
      expect(fetchSpy).not.toHaveBeenCalled();

      lookupFinds([person.recordId]);
      await hydrated;

      expect(fetchSpy).toHaveBeenCalledExactlyOnceWith(
        person.externalId,
        expect.anything(),
        "US_ID",
        expect.objectContaining({ includeIneligible: true }),
      );
      expect(isHydrated(person.opportunityManager)).toBeTrue();
      expect(Object.keys(person.opportunities)).toEqual(["LSU"]);
    });

    test("no ineligible record is fetched for a person the lookup did not find", async () => {
      const hydrated = person.opportunityManager.hydrate();
      lookupFinds(["someone_else"]);
      await hydrated;

      expect(fetchSpy).not.toHaveBeenCalled();
      expect(isHydrated(person.opportunityManager)).toBeTrue();
    });

    test("an update submitted after hydration makes the manager hydrate again", async () => {
      const hydrated = person.opportunityManager.hydrate();
      lookupFinds([]);
      await hydrated;
      expect(isHydrated(person.opportunityManager)).toBeTrue();

      const statuses: string[] = [];
      const dispose = autorun(() =>
        statuses.push(person.opportunityManager.hydrationState.status),
      );
      runInAction(() => submittedRecordIds.set(new Set([person.recordId])));
      dispose();

      expect(statuses).toEqual(["hydrated", "needs hydration"]);
      await person.opportunityManager.hydrate();
      expect(fetchSpy).toHaveBeenCalledOnce();
      expect(Object.keys(person.opportunities)).toEqual(["LSU"]);
    });

    test("an ineligible opportunity whose own update is not submitted is left out", async () => {
      isSubmittedSpy.mockReturnValue(false);
      const hydrated = person.opportunityManager.hydrate();
      lookupFinds([person.recordId]);
      await hydrated;

      expect(fetchSpy).toHaveBeenCalledOnce();
      expect(isHydrated(person.opportunityManager)).toBeTrue();
      expect(person.opportunities).toBeEmptyObject();
    });
  });

  describe("person has multiple eligible opportunities", () => {
    test("activeOpportunityTypes set to only one opportunity", async () => {
      setTestEnabledOppTypes(["LSU", "pastFTRD"]);

      const clientRecord = {
        ...ineligibleClientRecord,
        allEligibleOpportunities: ["LSU", "pastFTRD"] as OpportunityType[],
      };
      rootStore.tenantStore.currentTenantId = "US_ID";
      rootStore.workflowsRootStore.opportunityConfigurationStore.mockHydrated();
      person = new Client(clientRecord, rootStore);
      const spy = vi.spyOn(
        OpportunityManager.prototype,
        // @ts-expect-error - spying on a private method
        "fetchOpportunities",
      );

      vi.spyOn(
        FirestoreStore.prototype,
        "getOpportunitiesForJIIAndOpportunityType",
      ).mockResolvedValue([
        {
          ...LSUReferralRecordFixture,
        },
      ]);

      vi.spyOn(
        OpportunityBase.prototype,
        "hydrationState",
        "get",
      ).mockReturnValue({ status: "hydrated" });

      person.opportunityManager.setSelectedOpportunityTypes(["LSU"]);
      await person.opportunityManager.hydrate();
      expect(isHydrated(person.opportunityManager)).toBeTrue();
      expect(Object.keys(person.opportunities).length).toEqual(1);
      expect(spy).toHaveBeenCalledOnce();
    });

    test("activeOpportunityTypes set after hydration; instantiate not called again", async () => {
      setTestEnabledOppTypes(["earnedDischarge", "pastFTRD"]);

      const clientRecord = {
        ...ineligibleClientRecord,
        allEligibleOpportunities: [
          "earnedDischarge",
          "pastFTRD",
        ] as OpportunityType[],
      };
      rootStore.tenantStore.currentTenantId = "US_ID";
      rootStore.workflowsRootStore.opportunityConfigurationStore.mockHydrated();
      person = new Client(clientRecord, rootStore);
      const spy = vi.spyOn(
        OpportunityManager.prototype,
        // @ts-expect-error - spying on a private method
        "fetchOpportunities",
      );

      vi.spyOn(
        FirestoreStore.prototype,
        "getOpportunitiesForJIIAndOpportunityType",
      )
        .mockResolvedValueOnce([
          {
            ...EarnedDischargeReferralRecordFixture,
          },
        ])
        .mockResolvedValueOnce([
          {
            ...pastFTRDRecordEligibleFixture,
          },
        ]);

      vi.spyOn(
        OpportunityBase.prototype,
        "hydrationState",
        "get",
      ).mockReturnValue({
        status: "hydrated",
      });

      await person.opportunityManager.hydrate();
      person.opportunityManager.setSelectedOpportunityTypes([
        "earnedDischarge",
      ]);
      expect(isHydrated(person.opportunityManager)).toBeTrue();
      // We expect that instantiate won't call a third time if earned discharge is already hydrated
      expect(spy).toHaveBeenCalledTimes(2);
      expect(Object.keys(person.opportunityManager.opportunities)).toEqual([
        "earnedDischarge",
      ]);
      expect(isHydrated(person.opportunityManager)).toBeTrue();
    });
  });
});

describe("fetchOpportunities", () => {
  test("instantiation failed on bad record type", async () => {
    setTestEnabledOppTypes(["LSU"]);
    rootStore.tenantStore.currentTenantId = "US_ID";
    rootStore.workflowsRootStore.opportunityConfigurationStore.mockHydrated();
    person = new Client(lsuEligibleClient, rootStore);

    const { formInformation } = LSUReferralRecordFixture;

    const malformedRecord = {
      ...LSUReferralRecordFixture,
      formInformation: {
        ...formInformation,
        // chargeDescriptions should be an array of strings
        chargeDescriptions: "string",
      },
    };
    vi.spyOn(
      FirestoreStore.prototype,
      "getOpportunitiesForJIIAndOpportunityType",
    ).mockResolvedValue([malformedRecord]);

    await person.opportunityManager.hydrate();
    expect(person.opportunityManager.opportunities).toBeEmptyObject();
    expect(isHydrated(person.opportunityManager)).toBeTrue();
  });

  test("instantiation failed on missing record", async () => {
    setTestEnabledOppTypes(["LSU"]);
    rootStore.tenantStore.currentTenantId = "US_ID";
    rootStore.workflowsRootStore.opportunityConfigurationStore.mockHydrated();
    person = new Client(lsuEligibleClient, rootStore);

    vi.spyOn(
      FirestoreStore.prototype,
      "getOpportunitiesForJIIAndOpportunityType",
    ).mockResolvedValue([]);

    await person.opportunityManager.hydrate();
    expect(person.opportunityManager.opportunities).toBeEmptyObject();
    expect(isHydrated(person.opportunityManager)).toBeTrue();
  });

  test("one instantiation failed, but one succeeded", async () => {
    setTestEnabledOppTypes(["LSU"]);
    rootStore.tenantStore.currentTenantId = "US_ID";
    rootStore.workflowsRootStore.opportunityConfigurationStore.mockHydrated();
    person = new Client(lsuEligibleClient, rootStore);

    const { formInformation } = LSUReferralRecordFixture;

    const malformedRecord = {
      ...LSUReferralRecordFixture,
      formInformation: {
        ...formInformation,
        // chargeDescriptions should be an array of strings
        chargeDescriptions: "string",
      },
    };
    vi.spyOn(
      FirestoreStore.prototype,
      "getOpportunitiesForJIIAndOpportunityType",
    ).mockResolvedValue([malformedRecord, LSUReferralRecordFixture]);

    vi.spyOn(
      OpportunityBase.prototype,
      "hydrationState",
      "get",
    ).mockReturnValue({ status: "hydrated" });

    await person.opportunityManager.hydrate();
    expect(Object.keys(person.opportunityManager.opportunities)).toEqual([
      "LSU",
    ]);
    expect(person.opportunityManager.opportunities.LSU?.length).toEqual(1);
    expect(isHydrated(person.opportunityManager)).toBeTrue();
  });

  test("fetch includes almost eligible", async () => {
    setTestEnabledOppTypes(["pastFTRD"]);

    const clientRecord = {
      ...ineligibleClientRecord,
      allEligibleOpportunities: ["pastFTRD"] as OpportunityType[],
    };
    rootStore.tenantStore.currentTenantId = "US_ID";
    rootStore.workflowsRootStore.opportunityConfigurationStore.mockHydrated();
    person = new Client(clientRecord, rootStore);

    const spy = vi
      .spyOn(
        FirestoreStore.prototype,
        "getOpportunitiesForJIIAndOpportunityType",
      )
      .mockResolvedValueOnce([]);

    await person.opportunityManager.hydrate();

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.lastCall?.[3].includeAlmostEligible).toBeTrue();
  });

  test("fetch excludes almost eligible", async () => {
    setTestEnabledOppTypes(["usIdSupervisionLevelDowngrade"]);

    const clientRecord = {
      ...ineligibleClientRecord,
      allEligibleOpportunities: [
        "usIdSupervisionLevelDowngrade",
      ] as OpportunityType[],
    };
    rootStore.tenantStore.currentTenantId = "US_ID";
    rootStore.workflowsRootStore.opportunityConfigurationStore.mockHydrated();
    person = new Client(clientRecord, rootStore);

    const spy = vi
      .spyOn(
        FirestoreStore.prototype,
        "getOpportunitiesForJIIAndOpportunityType",
      )
      .mockResolvedValueOnce([]);

    await person.opportunityManager.hydrate();

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.lastCall?.[3].includeAlmostEligible).toBeFalse();
  });

  test("fetch includes ineligible", async () => {
    setTestEnabledOppTypes(["usTnInitialClassification2026Policy"]);

    rootStore.tenantStore.currentTenantId = "US_ID";
    rootStore.workflowsRootStore.opportunityConfigurationStore.mockHydrated();
    person = new Resident(
      {
        ...ineligibleResident,
        allIneligibleOpportunities: ["usTnInitialClassification2026Policy"],
      },
      rootStore,
    );

    const spy = vi
      .spyOn(
        FirestoreStore.prototype,
        "getOpportunitiesForJIIAndOpportunityType",
      )
      .mockResolvedValueOnce([]);

    await person.opportunityManager.hydrate();

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.lastCall?.[3].includeIneligible).toBeTrue();
  });
});

/** Records a load for the type, as hydrate would. */
function setLoad(
  manager: JusticeInvolvedPerson["opportunityManager"],
  type: OpportunityType,
  load: unknown,
) {
  runInAction(() =>
    (manager as unknown as { loads: Map<OpportunityType, unknown> }).loads.set(
      type,
      load,
    ),
  );
}

describe("hydrationState", () => {
  test("multiple opportunities for given type, but only one is hydrated", () => {
    setTestEnabledOppTypes(["LSU"]);
    rootStore.workflowsRootStore.opportunityConfigurationStore.mockHydrated();
    person = new Client(lsuEligibleClient, rootStore);

    setLoad(person.opportunityManager, "LSU", {
      status: "loaded",
      opportunities: [
        { hydrationState: { status: "loading" } } as LSUOpportunity,
        { hydrationState: { status: "hydrated" } } as LSUOpportunity,
      ],
    });

    expect(isHydrated(person.opportunityManager)).toBeFalse();
  });

  test("a loaded type that is not active does not count", () => {
    setTestEnabledOppTypes(["pastFTRD"]);

    rootStore.workflowsRootStore.opportunityConfigurationStore.mockHydrated();
    const clientRecord = {
      ...ineligibleClientRecord,
      allEligibleOpportunities: ["LSU", "pastFTRD"] as OpportunityType[],
    };
    person = new Client(clientRecord, rootStore);

    setLoad(person.opportunityManager, "LSU", {
      status: "loaded",
      opportunities: [{ hydrationState: { status: "hydrated" } }],
    });
    setLoad(person.opportunityManager, "pastFTRD", { status: "loading" });

    // @ts-expect-error - Ensure that internal fields are populated correctly
    expect(person.opportunityManager.activeOpportunityTypes).toEqual([
      "pastFTRD",
    ]);
    expect(isHydrated(person.opportunityManager)).toBeFalse();
  });

  test("a type with no records counts as hydrated", () => {
    setTestEnabledOppTypes(["LSU"]);
    rootStore.workflowsRootStore.opportunityConfigurationStore.mockHydrated();
    person = new Client(lsuEligibleClient, rootStore);

    setLoad(person.opportunityManager, "LSU", { status: "empty" });

    expect(isHydrated(person.opportunityManager)).toBeTrue();
    expect(person.opportunities).toBeEmptyObject();
  });
});

describe("a request for a person's opportunities that rejects", () => {
  beforeEach(() => {
    setTestEnabledOppTypes(["LSU"]);
    rootStore.tenantStore.currentTenantId = "US_ID";
    rootStore.workflowsRootStore.opportunityConfigurationStore.mockHydrated();
    person = new Client(lsuEligibleClient, rootStore);
    vi.spyOn(
      OpportunityBase.prototype,
      "hydrationState",
      "get",
    ).mockReturnValue({ status: "hydrated" });
  });

  test("reads as failed and is requested again by the next hydrate", async () => {
    const fetchSpy = vi
      .spyOn(
        FirestoreStore.prototype,
        "getOpportunitiesForJIIAndOpportunityType",
      )
      .mockRejectedValueOnce(new Error("unavailable"))
      .mockResolvedValue([{ ...LSUReferralRecordFixture }]);

    await person.opportunityManager.hydrate();
    expect(person.opportunityManager.hydrationState.status).toBe("failed");

    await person.opportunityManager.hydrate();

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(isHydrated(person.opportunityManager)).toBeTrue();
    expect(Object.keys(person.opportunities)).toEqual(["LSU"]);
  });

  test("a type that came back empty is not requested again", async () => {
    const fetchSpy = vi
      .spyOn(
        FirestoreStore.prototype,
        "getOpportunitiesForJIIAndOpportunityType",
      )
      .mockResolvedValue([]);

    await person.opportunityManager.hydrate();
    await person.opportunityManager.hydrate();

    expect(fetchSpy).toHaveBeenCalledOnce();
    expect(isHydrated(person.opportunityManager)).toBeTrue();
  });
});

describe("loading only some of a person's types", () => {
  let fetchSpy: MockInstance;

  beforeEach(() => {
    setTestEnabledOppTypes(["earnedDischarge", "pastFTRD"]);
    rootStore.tenantStore.currentTenantId = "US_ID";
    rootStore.workflowsRootStore.opportunityConfigurationStore.mockHydrated();
    person = new Client(
      {
        ...ineligibleClientRecord,
        allEligibleOpportunities: ["earnedDischarge", "pastFTRD"],
      },
      rootStore,
    );
    vi.spyOn(
      OpportunityBase.prototype,
      "hydrationState",
      "get",
    ).mockReturnValue({ status: "hydrated" });
    fetchSpy = vi
      .spyOn(
        FirestoreStore.prototype,
        "getOpportunitiesForJIIAndOpportunityType",
      )
      .mockImplementation(async (_id, collection) =>
        collection.includes("pastFTRD")
          ? [{ ...pastFTRDRecordEligibleFixture }]
          : [{ ...EarnedDischargeReferralRecordFixture }],
      );
  });

  test("hydrateTypes requests only the given types", async () => {
    await person.opportunityManager.hydrateTypes(["earnedDischarge"]);

    expect(fetchSpy).toHaveBeenCalledOnce();
    expect(
      person.opportunityManager.hydrationStateFor(["earnedDischarge"]),
    ).toEqual({ status: "hydrated" });
  });

  test("the person's full hydration state waits for the other types", async () => {
    await person.opportunityManager.hydrateTypes(["earnedDischarge"]);

    expect(isHydrated(person.opportunityManager)).toBeFalse();
    expect(person.opportunityManager.hydrationStateFor(["pastFTRD"])).toEqual({
      status: "needs hydration",
    });
  });

  test("a loaded type shows before the others load", async () => {
    await person.opportunityManager.hydrateTypes(["earnedDischarge"]);

    expect(Object.keys(person.opportunities)).toEqual(["earnedDischarge"]);
  });

  test("a later hydrate requests only the types not yet loaded", async () => {
    await person.opportunityManager.hydrateTypes(["earnedDischarge"]);
    await person.opportunityManager.hydrate();

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(isHydrated(person.opportunityManager)).toBeTrue();
    expect(Object.keys(person.opportunities).sort()).toEqual([
      "earnedDischarge",
      "pastFTRD",
    ]);
  });

  test("eligibility for a loaded type can be checked before the others load", async () => {
    await person.opportunityManager.hydrateTypes(["earnedDischarge"]);

    expect(isEligibleOrAlmostEligible(person, "earnedDischarge")).toBeTrue();
  });

  test("eligibility for a type that has not loaded still throws", async () => {
    await person.opportunityManager.hydrateTypes(["earnedDischarge"]);

    expect(() => isEligibleOrAlmostEligible(person, "pastFTRD")).toThrow(
      "unhydrated person",
    );
  });

  test("a type that is not enabled for the person is ignored", async () => {
    await person.opportunityManager.hydrateTypes(["LSU"]);

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(person.opportunityManager.hydrationStateFor(["LSU"])).toEqual({
      status: "hydrated",
    });
  });
});
