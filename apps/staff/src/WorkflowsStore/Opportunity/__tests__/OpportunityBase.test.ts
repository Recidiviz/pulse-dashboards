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

import { add, format, parseISO, sub } from "date-fns";
import { DocumentData, Timestamp, writeBatch } from "firebase/firestore";
import { configure, runInAction } from "mobx";
import timekeeper from "timekeeper";
import { MockInstance } from "vitest";

import {
  getStableStaffExternalId,
  OpportunityRecordBase,
  OpportunityType,
} from "~datatypes";
import { HydrationState } from "~hydration-utils";

import {
  mockOpportunity,
  mockOpportunityConfigs,
} from "../../../core/__tests__/testUtils";
import {
  CombinedUserRecord,
  OfficerDenialRequest,
  OfficerRequest,
  OpportunityUpdate,
  SupervisorResponse,
  UserRecord,
} from "../../../FirestoreStore";
import { RootStore } from "../../../RootStore";
import AnalyticsStore from "../../../RootStore/AnalyticsStore";
import { formatDateToISO } from "../../../utils";
import { mockSupervisionOfficers } from "../../__fixtures__";
import { Client } from "../../Client";
import { SearchStore } from "../../SearchStore";
import { DocumentSubscription, UpdateFunction } from "../../subscriptions";
import { dateToTimestamp, OTHER_KEY } from "../../utils";
import { ineligibleClientRecord } from "../__fixtures__";
import { FormBase } from "../Forms/FormBase";
import {
  OpportunityBase,
  updateOpportunityEligibility,
} from "../OpportunityBase";
import { OpportunityConfiguration } from "../OpportunityConfigurations";
import {
  COMPLETED_UPDATE,
  DENIED_UPDATE,
  GRANT_APPROVAL_UPDATE,
  GRANT_REQUEST_UPDATE,
  INCOMPLETE_FORM_UPDATE,
  REVISIONS_REQUEST_UPDATE,
  SNOOZE_REQUEST_UPDATE,
  SUBMITTED_UPDATE,
  VIEWED_UPDATE,
} from "../testUtils";
import { Opportunity, OpportunityNotification } from "../types";
import { createNotificationId } from "../utils/notificationUtils";

vi.mock("../../subscriptions");
vi.mock("firebase/firestore");

let opp: OpportunityBase<Client, Record<string, any>>;
let client: Client;
let root: RootStore;
let updatesSub: DocumentSubscription<any>;
let mockUser: CombinedUserRecord;
let mockUserStateCode: MockInstance;
let oppRecord: OpportunityRecordBase;

const statuses = {
  needsHydration: { status: "needs hydration" },
  loading: { status: "loading" },
  failed: { status: "failed", error: new Error("test") },
  hydrated: { status: "hydrated" },
} satisfies Record<string, HydrationState>;

class TestOpportunity extends OpportunityBase<Client, Record<string, any>> {
  form: FormBase<any>;

  constructor(oppClient: Client, type: OpportunityType, record: DocumentData) {
    super(oppClient, type, root, record);
    this.form = new FormBase<any>(this, root);
  }

  get config() {
    return {} as OpportunityConfiguration;
  }
}

function createTestUnit() {
  mockUser = {
    info: {
      stateCode: ineligibleClientRecord.stateCode,
      email: "test@email.gov",
      givenNames: "",
      staffExternalId: "abc123",
      surname: "",
      recordType: "supervisionStaff",
      pseudonymizedId: "p123",
    },
  };
  root = new RootStore();
  mockUserStateCode = vi.spyOn(root.userStore, "stateCode", "get");
  vi.spyOn(root.userStore, "userEmail", "get").mockReturnValue(
    mockUser.info.email,
  );

  vi.spyOn(root.userStore, "userPseudoId", "get").mockReturnValue(
    mockUser.info.pseudonymizedId,
  );

  oppRecord = {
    stateCode: "US_OZ",
    externalId: "123",
    eligibleCriteria: {},
    ineligibleCriteria: {},
    caseNotes: {},
    isEligible: true,
    isAlmostEligible: false,
    metadata: {},
  };

  // using an ineligible to avoid wasted work creating opportunities we don't need
  client = new Client(
    {
      ...ineligibleClientRecord,
      officerId: mockSupervisionOfficers[0].staffExternalId,
      district: "DISTRICT1",
      // Clients don't have crcFacilities, but adding them here to test analytics logic for array searchFields
      // @ts-ignore
      metadata: { crcFacilities: ["CRC LRC", "CRC PRC", "LRC CRC"] },
    },
    root,
  );
  return new TestOpportunity(client, "TEST" as OpportunityType, oppRecord);
}

function mockHydration({
  updateData,
}: {
  updateData?: OpportunityUpdate;
} = {}) {
  runInAction(() => {
    updatesSub.hydrationState = statuses.hydrated;

    vi.spyOn(
      (opp as TestOpportunity).form,
      "hydrationState",
      "get",
    ).mockReturnValue(statuses.hydrated);

    if (updateData) {
      updatesSub.data = updateData;
    }
  });
}

function mockDenied() {
  mockHydration({
    updateData: {
      denial: {
        reasons: ["boo"],
        updated: { by: "foo", date: vi.fn() as any },
      },
      stateCode: opp.person.stateCode,
    },
  });
}

function mockCompleted() {
  mockHydration({
    updateData: {
      completed: { update: { by: "foo", date: vi.fn() as any } },
    },
  });
}

function mockSubmitted() {
  mockHydration({
    updateData: {
      ...updatesSub.data,
      submitted: { by: "foo", date: vi.fn() as any },
    },
  });
}

const originalEnv = process.env;

beforeEach(() => {
  vi.resetModules();
  process.env = {
    ...originalEnv,
  };
  // this lets us spy on observables, e.g. computed getters
  configure({ safeDescriptors: false });
  opp = createTestUnit();

  updatesSub = opp.updatesSubscription;

  // configure a mock user who is viewing this opportunity
  vi.spyOn(root.workflowsStore, "user", "get").mockReturnValue(mockUser);
  vi.spyOn(AnalyticsStore.prototype, "trackSetOpportunityStatus");
  vi.spyOn(AnalyticsStore.prototype, "trackOpportunitySnoozed");

  mockUserStateCode.mockReturnValue(mockUser.info.stateCode);

  vi.mocked(writeBatch).mockImplementation(() => ({
    set: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    commit: vi.fn(),
  }));
});

afterEach(() => {
  process.env = originalEnv;
  vi.resetAllMocks();
  configure({ safeDescriptors: true });
});

test("review status", () => {
  expect(opp.reviewStatus).toBe("PENDING");

  updatesSub.data = VIEWED_UPDATE;
  expect(opp.reviewStatus).toBe("IN_PROGRESS");

  updatesSub.data = INCOMPLETE_FORM_UPDATE;
  expect(opp.reviewStatus).toBe("IN_PROGRESS");

  updatesSub.data = DENIED_UPDATE;
  expect(opp.reviewStatus).toBe("DENIED");

  updatesSub.data = COMPLETED_UPDATE;
  expect(opp.reviewStatus).toBe("COMPLETED");

  vi.spyOn(opp, "config", "get").mockReturnValue({
    supportsSubmitted: true,
  } as OpportunityConfiguration);

  updatesSub.data = SUBMITTED_UPDATE;
  expect(opp.reviewStatus).toBe("SUBMITTED");

  updatesSub.data = SNOOZE_REQUEST_UPDATE;
  expect(opp.reviewStatus).toBe("SNOOZE_REVIEW");

  updatesSub.data = GRANT_REQUEST_UPDATE;
  expect(opp.reviewStatus).toBe("GRANT_REVIEW");

  updatesSub.data = REVISIONS_REQUEST_UPDATE;
  expect(opp.reviewStatus).toBe("REVISIONS_REQUESTED");

  updatesSub.data = GRANT_APPROVAL_UPDATE;
  expect(opp.reviewStatus).toBe("GRANT_APPROVED");
});

describe("isSnoozed", () => {
  test("isSnoozed is false if there is no snooze", () => {
    expect(opp.isSnoozed).toBe(false);
  });

  test("isSnoozed is true if there is a snoozeUntil value", () => {
    mockHydration({
      updateData: {
        autoSnooze: {
          snoozeUntil: format(add(new Date(), { days: 1 }), "yyyy-MM-dd"),
          snoozedBy: "foo",
          snoozedOn: "2023-01-01",
        },
      },
    });
    expect(opp.isSnoozed).toBe(true);
  });

  test("isSnoozed is true if there is a snoozeForDays value", () => {
    mockHydration({
      updateData: {
        manualSnooze: {
          snoozeForDays: 20,
          snoozedBy: "foo",
          snoozedOn: format(new Date(), "yyyy-MM-dd"),
        },
      },
    });
    expect(opp.isSnoozed).toBe(true);
  });
});

describe("snoozedOnDate", () => {
  test("with manual snooze set", () => {
    mockHydration({
      updateData: {
        manualSnooze: {
          snoozeForDays: 5,
          snoozedBy: "foo",
          snoozedOn: "2023-01-01",
        },
      },
    });
    expect(opp.snoozedOnDate).toEqual(parseISO("2023-01-01"));
  });

  test("with auto snooze set", () => {
    mockHydration({
      updateData: {
        autoSnooze: {
          snoozeUntil: "2023-01-10",
          snoozedBy: "foo",
          snoozedOn: "2023-01-10",
        },
      },
    });
    expect(opp.snoozedOnDate).toEqual(parseISO("2023-01-10"));
  });

  test("with no snooze set", () => {
    expect(opp.snoozedOnDate).toBeUndefined();
  });
});

describe("setLastViewed", () => {
  beforeEach(() => {
    vi.spyOn(root.firestoreStore, "updateOpportunityLastViewed");

    vi.spyOn(
      (opp as TestOpportunity).form,
      "hydrationState",
      "get",
    ).mockReturnValue(statuses.hydrated);
  });
  test("waits for hydration", () => {
    opp.setLastViewed();
    expect(
      root.firestoreStore.updateOpportunityLastViewed,
    ).not.toHaveBeenCalled();

    mockHydration();

    expect(root.firestoreStore.updateOpportunityLastViewed).toHaveBeenCalled();
  });

  test("updates Firestore when there are no updates", () => {
    mockHydration();

    opp.setLastViewed();

    expect(
      root.firestoreStore.updateOpportunityLastViewed,
    ).toHaveBeenCalledWith("test@email.gov", opp);
  });

  test("updates Firestore with latest viewed", () => {
    mockHydration({
      updateData: { lastViewed: { by: "foo", date: vi.fn() as any } },
    });

    opp.setLastViewed();

    expect(root.firestoreStore.updateOpportunityLastViewed).toHaveBeenCalled();
  });

  test("does not ignore Recidiviz users", () => {
    mockHydration();

    mockUserStateCode.mockReturnValue("RECIDIVIZ");

    opp.setLastViewed();

    expect(root.firestoreStore.updateOpportunityLastViewed).toHaveBeenCalled();
  });

  test("ignores Recidiviz users in prod", () => {
    vi.stubEnv("VITE_DEPLOY_ENV", "production");

    mockHydration();

    mockUserStateCode.mockReturnValue("RECIDIVIZ");

    opp.setLastViewed();

    expect(
      root.firestoreStore.updateOpportunityLastViewed,
    ).not.toHaveBeenCalled();
  });

  test("Uses impersonated user info when making the setLastViewed call", () => {
    mockHydration();

    // When a user is impersonating, their user info matches the impersonation target.
    vi.spyOn(root, "isImpersonating", "get").mockReturnValue(true);
    mockUserStateCode.mockReturnValue(mockUser.info.stateCode);
    // Email is already mocked in `createTestUnit()`

    opp.setLastViewed();

    expect(
      root.firestoreStore.updateOpportunityLastViewed,
    ).toHaveBeenCalledWith("test@email.gov", opp);
  });
});

describe("setCompletedIfEligible", () => {
  beforeEach(() => {
    // configure a mock user who is viewing this opportunity
    vi.spyOn(root.workflowsStore, "user", "get").mockReturnValue(mockUser);
    vi.spyOn(root.firestoreStore, "updateOpportunityCompleted");
    mockUserStateCode.mockReturnValue(mockUser.info.stateCode);
  });

  test("waits for hydration", () => {
    opp.setCompletedIfEligible();
    expect(
      root.firestoreStore.updateOpportunityCompleted,
    ).not.toHaveBeenCalled();

    mockHydration();

    expect(root.firestoreStore.updateOpportunityCompleted).toHaveBeenCalled();
  });

  test("updates Firestore", () => {
    mockHydration();

    opp.setCompletedIfEligible();

    expect(root.firestoreStore.updateOpportunityCompleted).toHaveBeenCalledWith(
      "test@email.gov",
      opp,
    );
  });

  test("tracks event", () => {
    mockHydration();

    opp.setCompletedIfEligible();

    expect(root.analyticsStore.trackSetOpportunityStatus).toHaveBeenCalledWith({
      justiceInvolvedPersonId: ineligibleClientRecord.pseudonymizedId,
      opportunityType: "TEST",
      status: "COMPLETED",
      opportunityId: opp.sentryTrackingId,
    });
  });

  test("does not update Firestore if client is ineligible", () => {
    mockDenied();

    opp.setCompletedIfEligible();

    expect(
      root.firestoreStore.updateOpportunityCompleted,
    ).not.toHaveBeenCalled();
  });

  test("does not update Firestore if workflow is already completed", () => {
    mockCompleted();

    opp.setCompletedIfEligible();

    expect(
      root.firestoreStore.updateOpportunityCompleted,
    ).not.toHaveBeenCalled();
  });

  test("does not track event if client is ineligible", () => {
    mockDenied();

    opp.setCompletedIfEligible();

    expect(
      root.analyticsStore.trackSetOpportunityStatus,
    ).not.toHaveBeenCalled();
  });

  test("does not track event if workflow is already completed", () => {
    mockCompleted();

    opp.setCompletedIfEligible();

    expect(
      root.analyticsStore.trackSetOpportunityStatus,
    ).not.toHaveBeenCalled();
  });
});

describe("setCompletedClearingDenial", () => {
  beforeEach(() => {
    vi.spyOn(root.workflowsStore, "user", "get").mockReturnValue(mockUser);
    vi.spyOn(root.firestoreStore, "updateOpportunityCompleted");
    vi.spyOn(root.firestoreStore, "deleteOpportunityDenialAndSnooze");
    mockUserStateCode.mockReturnValue(mockUser.info.stateCode);
  });

  test("waits for hydration", () => {
    opp.setCompletedClearingDenial();
    expect(
      root.firestoreStore.updateOpportunityCompleted,
    ).not.toHaveBeenCalled();

    mockHydration();

    expect(root.firestoreStore.updateOpportunityCompleted).toHaveBeenCalled();
  });

  test("completes an eligible opportunity without touching denial", () => {
    mockHydration();

    opp.setCompletedClearingDenial();

    expect(root.firestoreStore.updateOpportunityCompleted).toHaveBeenCalledWith(
      "test@email.gov",
      opp,
    );
    expect(
      root.firestoreStore.deleteOpportunityDenialAndSnooze,
    ).not.toHaveBeenCalled();
  });

  test("clears the denial and completes an ineligible opportunity", () => {
    mockDenied();

    opp.setCompletedClearingDenial();

    expect(
      root.firestoreStore.deleteOpportunityDenialAndSnooze,
    ).toHaveBeenCalledWith(opp);
    expect(root.firestoreStore.updateOpportunityCompleted).toHaveBeenCalledWith(
      "test@email.gov",
      opp,
    );
    expect(root.analyticsStore.trackSetOpportunityStatus).toHaveBeenCalledWith({
      justiceInvolvedPersonId: ineligibleClientRecord.pseudonymizedId,
      opportunityType: "TEST",
      status: "COMPLETED",
      opportunityId: opp.sentryTrackingId,
    });
  });

  test("does nothing if the opportunity is already completed", () => {
    mockCompleted();

    opp.setCompletedClearingDenial();

    expect(
      root.firestoreStore.updateOpportunityCompleted,
    ).not.toHaveBeenCalled();
    expect(
      root.analyticsStore.trackSetOpportunityStatus,
    ).not.toHaveBeenCalled();
  });
});

describe("setDenialReasons", () => {
  beforeEach(() => {
    vi.spyOn(root.firestoreStore, "updateOpportunityDenial");
    vi.spyOn(root.firestoreStore, "updateOpportunityCompleted");
  });

  test("updates reasons", async () => {
    const reasons = ["test1", "test2"];

    await opp.setDenialReasons(reasons);

    expect(root.firestoreStore.updateOpportunityDenial).toHaveBeenCalledWith(
      mockUser.info.email,
      opp,
      opp.person.stateCode,
      { reasons },
      { otherReason: true, userInput: true },
    );
  });

  test("reverts completion", async () => {
    const reasons = ["test1", "test2"];

    await opp.setDenialReasons(reasons);
    expect(root.firestoreStore.updateOpportunityCompleted).toHaveBeenCalledWith(
      mockUser.info.email,
      opp,
      true,
    );
  });

  test("doesn't delete otherReason when OTHER is included", async () => {
    const reasons = ["test1", OTHER_KEY];

    await opp.setDenialReasons(reasons);

    expect(root.firestoreStore.updateOpportunityDenial).toHaveBeenCalledWith(
      mockUser.info.email,
      opp,
      opp.person.stateCode,
      { reasons },
      { otherReason: false, userInput: true },
    );
  });

  test("doesn't delete userInput when input isn't empty", async () => {
    const reasons = ["test1"];
    const userInput = { test1: "test 1 user input" };

    await opp.setDenialReasons(reasons, userInput);

    expect(root.firestoreStore.updateOpportunityDenial).toHaveBeenCalledWith(
      mockUser.info.email,
      opp,
      opp.person.stateCode,
      { reasons, userInput },
      { otherReason: true, userInput: false },
    );
  });

  test("deletes userInput when input is empty", async () => {
    const reasons = ["test1"];
    const userInput = {};

    await opp.setDenialReasons(reasons, userInput);

    expect(root.firestoreStore.updateOpportunityDenial).toHaveBeenCalledWith(
      mockUser.info.email,
      opp,
      opp.person.stateCode,
      { reasons, userInput },
      { otherReason: true, userInput: true },
    );
  });

  test("setOtherReasonText", async () => {
    mockHydration();

    const otherReason = "some other reason";
    await opp.setOtherReasonText(otherReason);

    expect(root.firestoreStore.updateOpportunityDenial).toHaveBeenCalledWith(
      mockUser.info.email,
      opp,
      opp.person.stateCode,
      { otherReason },
    );
  });
});

describe("markSubmittedAndGenerateToast", () => {
  beforeEach(() => {
    vi.spyOn(root.firestoreStore, "updateOpportunitySubmitted");
  });
  test("marks submitted when opportunity supports submitted", async () => {
    vi.spyOn(opp, "config", "get").mockReturnValue({
      supportsSubmitted: true,
    } as OpportunityConfiguration);
    const message = await opp.markSubmittedAndGenerateToast();

    expect(root.firestoreStore.updateOpportunitySubmitted).toHaveBeenCalled();
    expect(message).not.toBeUndefined();
  });

  test("doesn't mark submitted when opportunity doesn't support submitted", async () => {
    const message = await opp.markSubmittedAndGenerateToast();

    expect(
      root.firestoreStore.updateOpportunitySubmitted,
    ).not.toHaveBeenCalled();
    expect(message).toBeUndefined();
  });
});

describe("tracking", () => {
  test("setting no reasons undoes a denial", async () => {
    const reasons: string[] = [];

    await opp.setDenialReasons(reasons);

    expect(root.analyticsStore.trackSetOpportunityStatus).toHaveBeenCalledWith({
      justiceInvolvedPersonId: client.pseudonymizedId,
      status: "PENDING",
      opportunityType: opp.type,
      opportunityId: opp.sentryTrackingId,
    });
  });

  test("tracks denial status", async () => {
    const reasons = ["test1", "test2"];

    await opp.setDenialReasons(reasons);

    expect(root.analyticsStore.trackSetOpportunityStatus).toHaveBeenCalledWith({
      justiceInvolvedPersonId: client.pseudonymizedId,
      status: "DENIED",
      opportunityType: opp.type,
      deniedReasons: reasons,
      opportunityId: opp.sentryTrackingId,
    });
  });

  test("list view tracking for single search type", () => {
    root.workflowsStore.supervisionStaffSubscription.data =
      mockSupervisionOfficers;
    root.workflowsStore.updateActiveSystem("SUPERVISION");
    root.workflowsStore.searchStore = {
      selectedSearchIds: [mockSupervisionOfficers[0].staffExternalId],
    } as unknown as SearchStore;
    vi.spyOn(root.workflowsStore, "systemConfigFor").mockReturnValue({
      search: [
        { searchType: "OFFICER", searchField: ["officerId"], searchTitle: "" },
      ],
    });
    vi.spyOn(AnalyticsStore.prototype, "trackSurfacedInList");
    opp.trackListViewed();

    expect(root.analyticsStore.trackSurfacedInList).toHaveBeenCalledWith({
      justiceInvolvedPersonId: client.pseudonymizedId,
      opportunityType: opp.type,
      searchField: "officerId",
      // this is the pseudonymized version of the selected id
      searchIdValue: mockSupervisionOfficers[0].pseudonymizedId,
      tabTitle: opp.tabTitle(),
      opportunityId: opp.sentryTrackingId,
    });
  });

  test("list view tracking for multiple search types with only one active", () => {
    root.workflowsStore.supervisionStaffSubscription.data =
      mockSupervisionOfficers;
    root.workflowsStore.updateActiveSystem("SUPERVISION");
    // only location search is actively being used
    root.workflowsStore.searchStore = {
      selectedSearchIds: ["DISTRICT1"],
    } as unknown as SearchStore;
    vi.spyOn(root.workflowsStore, "systemConfigFor").mockReturnValue({
      search: [
        { searchType: "DISTRICT", searchField: ["district"], searchTitle: "" },
        { searchType: "OFFICER", searchField: ["officerId"], searchTitle: "" },
      ],
    });
    vi.spyOn(AnalyticsStore.prototype, "trackSurfacedInList");
    opp.trackListViewed();

    expect(root.analyticsStore.trackSurfacedInList).toHaveBeenCalledWith({
      justiceInvolvedPersonId: client.pseudonymizedId,
      opportunityType: opp.type,
      searchField: "district",
      searchIdValue: "DISTRICT1",
      tabTitle: opp.tabTitle(),
      opportunityId: opp.sentryTrackingId,
    });
    expect(root.analyticsStore.trackSurfacedInList).toHaveBeenCalledTimes(1);
  });

  test("list view tracking for multiple search types with both active", () => {
    root.workflowsStore.supervisionStaffSubscription.data =
      mockSupervisionOfficers;
    root.workflowsStore.updateActiveSystem("SUPERVISION");
    // Both location and officer search are used
    root.workflowsStore.searchStore = {
      selectedSearchIds: [
        "DISTRICT1",
        mockSupervisionOfficers[0].staffExternalId,
      ],
    } as unknown as SearchStore;
    vi.spyOn(root.workflowsStore, "systemConfigFor").mockReturnValue({
      search: [
        { searchType: "DISTRICT", searchField: ["district"], searchTitle: "" },
        { searchType: "OFFICER", searchField: ["officerId"], searchTitle: "" },
      ],
    });
    vi.spyOn(AnalyticsStore.prototype, "trackSurfacedInList");
    opp.trackListViewed();

    expect(root.analyticsStore.trackSurfacedInList).toHaveBeenCalledWith({
      justiceInvolvedPersonId: client.pseudonymizedId,
      opportunityType: opp.type,
      searchField: "officerId",
      // this is the pseudonymized version of the selected id
      searchIdValue: mockSupervisionOfficers[0].pseudonymizedId,
      tabTitle: opp.tabTitle(),
      opportunityId: opp.sentryTrackingId,
    });
    expect(root.analyticsStore.trackSurfacedInList).toHaveBeenCalledWith({
      justiceInvolvedPersonId: client.pseudonymizedId,
      opportunityType: opp.type,
      searchField: "district",
      searchIdValue: "DISTRICT1",
      tabTitle: opp.tabTitle(),
      opportunityId: opp.sentryTrackingId,
    });
    expect(root.analyticsStore.trackSurfacedInList).toHaveBeenCalledTimes(2);
  });

  test("list view tracking for multiple search types, one of which is CRC facility", () => {
    vi.spyOn(root, "currentTenantId", "get").mockReturnValue("US_ID");
    root.workflowsStore.supervisionStaffSubscription.data =
      mockSupervisionOfficers;
    root.workflowsStore.updateActiveSystem("SUPERVISION");
    // Both location and officer search are used
    root.workflowsStore.searchStore = {
      selectedSearchIds: [
        "CRC LRC",
        mockSupervisionOfficers[0].staffExternalId,
      ],
    } as unknown as SearchStore;
    vi.spyOn(root.workflowsStore, "systemConfigFor").mockReturnValue({
      search: [
        {
          searchType: "US_ID_CRC_FACILITY",
          searchField: ["metadata", "crcFacilities"],
          searchTitle: "",
        },
        { searchType: "OFFICER", searchField: ["officerId"], searchTitle: "" },
      ],
    });
    vi.spyOn(AnalyticsStore.prototype, "trackSurfacedInList");
    opp.trackListViewed();

    expect(root.analyticsStore.trackSurfacedInList).toHaveBeenCalledWith({
      justiceInvolvedPersonId: client.pseudonymizedId,
      opportunityType: opp.type,
      searchField: "officerId",
      // this is the pseudonymized version of the selected id
      searchIdValue: mockSupervisionOfficers[0].pseudonymizedId,
      tabTitle: opp.tabTitle(),
      opportunityId: opp.sentryTrackingId,
    });
    expect(root.analyticsStore.trackSurfacedInList).toHaveBeenCalledWith({
      justiceInvolvedPersonId: client.pseudonymizedId,
      opportunityType: opp.type,
      searchField: "metadata.crcFacilities",
      searchIdValue: "LRC",
      tabTitle: opp.tabTitle(),
      opportunityId: opp.sentryTrackingId,
    });

    expect(root.analyticsStore.trackSurfacedInList).toHaveBeenCalledTimes(2);
  });

  test("list view tracking for multiple search types, one of which has CRC in middle of id", () => {
    vi.spyOn(root, "currentTenantId", "get").mockReturnValue("US_ID");
    root.workflowsStore.supervisionStaffSubscription.data =
      mockSupervisionOfficers;
    root.workflowsStore.updateActiveSystem("SUPERVISION");
    // Both location and officer search are used
    root.workflowsStore.searchStore = {
      selectedSearchIds: [
        "LRC CRC",
        mockSupervisionOfficers[0].staffExternalId,
      ],
    } as unknown as SearchStore;
    vi.spyOn(root.workflowsStore, "systemConfigFor").mockReturnValue({
      search: [
        {
          searchType: "US_ID_CRC_FACILITY",
          searchField: ["metadata", "crcFacilities"],
          searchTitle: "",
        },
        { searchType: "OFFICER", searchField: ["officerId"], searchTitle: "" },
      ],
    });
    vi.spyOn(AnalyticsStore.prototype, "trackSurfacedInList");
    opp.trackListViewed();

    expect(root.analyticsStore.trackSurfacedInList).toHaveBeenCalledWith({
      justiceInvolvedPersonId: client.pseudonymizedId,
      opportunityType: opp.type,
      searchField: "officerId",
      // this is the pseudonymized version of the selected id
      searchIdValue: mockSupervisionOfficers[0].pseudonymizedId,
      tabTitle: opp.tabTitle(),
      opportunityId: opp.sentryTrackingId,
    });
    expect(root.analyticsStore.trackSurfacedInList).toHaveBeenCalledWith({
      justiceInvolvedPersonId: client.pseudonymizedId,
      opportunityType: opp.type,
      searchField: "metadata.crcFacilities",
      searchIdValue: "LRC CRC",
      tabTitle: opp.tabTitle(),
      opportunityId: opp.sentryTrackingId,
    });

    expect(root.analyticsStore.trackSurfacedInList).toHaveBeenCalledTimes(2);
  });

  test("preview tracking", async () => {
    vi.spyOn(AnalyticsStore.prototype, "trackOpportunityPreviewed");
    opp.trackPreviewed();

    expect(root.analyticsStore.trackOpportunityPreviewed).toHaveBeenCalledWith({
      justiceInvolvedPersonId: client.pseudonymizedId,
      opportunityType: opp.type,
      opportunityId: opp.sentryTrackingId,
      tabTitle: opp.tabTitle(),
    });
  });

  test("denying a submitted event tracks both changes", async () => {
    vi.spyOn(opp, "config", "get").mockReturnValue({
      supportsSubmitted: true,
    } as OpportunityConfiguration);
    vi.spyOn(AnalyticsStore.prototype, "trackOpportunityUnsubmitted");
    mockSubmitted();
    const reasons = ["test1", "test2"];
    await opp.setDenialReasons(reasons);

    expect(
      root.analyticsStore.trackOpportunityUnsubmitted,
    ).toHaveBeenCalledWith({
      justiceInvolvedPersonId: client.pseudonymizedId,
      opportunityType: opp.type,
      opportunityId: opp.sentryTrackingId,
    });

    expect(root.analyticsStore.trackSetOpportunityStatus).toHaveBeenCalledWith({
      justiceInvolvedPersonId: client.pseudonymizedId,
      status: "DENIED",
      opportunityType: opp.type,
      deniedReasons: reasons,
      opportunityId: opp.sentryTrackingId,
    });
  });

  test("submitting a denied event tracks both changes", async () => {
    vi.spyOn(AnalyticsStore.prototype, "trackOpportunityMarkedSubmitted");
    vi.spyOn(
      root.firestoreStore,
      "updateOpportunitySubmitted",
    ).mockImplementation(async () => {
      mockSubmitted();
    });
    vi.spyOn(
      root.firestoreStore,
      "deleteOpportunityDenialAndSnooze",
    ).mockImplementation(async () => {
      // delete the denial from the record
      const { denial, ...rest } = updatesSub.data;
      mockHydration({ updateData: rest });
    });

    mockDenied();
    await opp.markSubmitted(opp.person.stateCode);

    expect(
      root.analyticsStore.trackOpportunityMarkedSubmitted,
    ).toHaveBeenCalledWith({
      justiceInvolvedPersonId: client.pseudonymizedId,
      opportunityType: opp.type,
      opportunityId: opp.sentryTrackingId,
    });

    expect(
      root.analyticsStore.trackSetOpportunityStatus,
    ).toHaveBeenLastCalledWith({
      justiceInvolvedPersonId: client.pseudonymizedId,
      status: "PENDING",
      opportunityType: opp.type,
      opportunityId: opp.sentryTrackingId,
    });
  });
});

describe("setAutoSnooze", () => {
  const autoSnoozeParams = (date: Date, o?: Opportunity) =>
    add(date, { days: 5 });

  beforeEach(() => {
    timekeeper.freeze(new Date(2023, 9, 25));
    vi.spyOn(root.firestoreStore, "updateOpportunityAutoSnooze");
  });

  test("when denial reasons are deleted", async () => {
    await opp.setAutoSnooze(autoSnoozeParams, []);
    expect(
      root.firestoreStore.updateOpportunityAutoSnooze,
    ).toHaveBeenCalledWith(
      opp,
      {
        snoozeUntil: "2023-10-30",
        snoozedBy: "test@email.gov",
        snoozedOn: "2023-10-25",
      },
      true, // deleteSnoozeField
    );
  });

  test("when there are denial reasons", async () => {
    await opp.setAutoSnooze(autoSnoozeParams, ["REASON"]);
    expect(
      root.firestoreStore.updateOpportunityAutoSnooze,
    ).toHaveBeenCalledWith(
      opp,
      {
        snoozeUntil: "2023-10-30",
        snoozedBy: "test@email.gov",
        snoozedOn: "2023-10-25",
      },
      false, // deleteSnoozeField
    );
  });

  test("tracks event", async () => {
    await opp.setAutoSnooze(autoSnoozeParams, ["REASON"]);
    expect(root.analyticsStore.trackOpportunitySnoozed).toHaveBeenCalledWith({
      justiceInvolvedPersonId: client.pseudonymizedId,
      opportunityStatus: "PENDING",
      opportunityType: opp.type,
      snoozeUntil: "2023-10-30",
      reasons: ["REASON"],
      opportunityId: opp.sentryTrackingId,
    });
  });
});

describe("setManualSnooze", () => {
  beforeEach(() => {
    timekeeper.freeze(new Date(2023, 9, 25));
    vi.spyOn(root.firestoreStore, "updateOpportunityManualSnooze");
  });

  test("when denial reasons are deleted", async () => {
    await opp.setManualSnooze(5, []);
    expect(
      root.firestoreStore.updateOpportunityManualSnooze,
    ).toHaveBeenCalledWith(
      opp,
      {
        snoozeForDays: 5,
        snoozedBy: "test@email.gov",
        snoozedOn: "2023-10-25",
      },
      true, // deleteSnoozeField
    );
  });

  test("when there are denial reasons", async () => {
    await opp.setManualSnooze(5, ["REASON"]);
    expect(
      root.firestoreStore.updateOpportunityManualSnooze,
    ).toHaveBeenCalledWith(
      opp,
      {
        snoozeForDays: 5,
        snoozedBy: "test@email.gov",
        snoozedOn: "2023-10-25",
      },
      false, // deleteSnoozeField
    );
  });

  test("tracks event", async () => {
    await opp.setManualSnooze(5, ["REASON"]);
    expect(root.analyticsStore.trackOpportunitySnoozed).toHaveBeenCalledWith({
      justiceInvolvedPersonId: client.pseudonymizedId,
      opportunityStatus: "PENDING",
      opportunityType: opp.type,
      snoozeForDays: 5,
      reasons: ["REASON"],
      opportunityId: opp.sentryTrackingId,
    });
  });
});

describe("updateOpportunityEligibility", () => {
  let record: DocumentData;
  const mockRecordId = "us_id_123";
  const snoozedOnDate = new Date(2023, 9, 25);
  let testUpdateFn: UpdateFunction<DocumentData>;

  beforeEach(() => {
    timekeeper.freeze(snoozedOnDate);
    vi.spyOn(root.firestoreStore, "deleteOpportunityDenialAndSnooze");
    testUpdateFn = updateOpportunityEligibility(opp, root);
  });

  test("when there's no denial reasons", async () => {
    record = { recordId: mockRecordId };
    await testUpdateFn(record);
    expect(
      root.firestoreStore.deleteOpportunityDenialAndSnooze,
    ).not.toHaveBeenCalled();
  });

  test("when there's no snooze config", async () => {
    record = { denial: { reasons: ["test"] } };
    await testUpdateFn(record);
    expect(
      root.firestoreStore.deleteOpportunityDenialAndSnooze,
    ).not.toHaveBeenCalled();
  });

  test("when there's manual snooze config and it is still valid", async () => {
    record = {
      denial: { reasons: ["test"] },
      manualSnooze: {
        snoozeForDays: 9,
        snoozedOn: formatDateToISO(snoozedOnDate),
      },
    };
    await testUpdateFn(record);
    expect(
      root.firestoreStore.deleteOpportunityDenialAndSnooze,
    ).not.toHaveBeenCalled();
  });

  test("when there's auto snooze config and it is still valid", async () => {
    record = {
      denial: { reasons: ["test"] },
      autoSnooze: {
        snoozeUntil: formatDateToISO(add(snoozedOnDate, { days: 5 })),
        snoozedOn: snoozedOnDate,
      },
    };
    await testUpdateFn(record);
    expect(
      root.firestoreStore.deleteOpportunityDenialAndSnooze,
    ).not.toHaveBeenCalled();
  });

  test("when there's auto snooze config and it is expired", async () => {
    record = {
      denial: { reasons: ["test"] },
      autoSnooze: {
        snoozeUntil: formatDateToISO(sub(snoozedOnDate, { days: 5 })),
        snoozedOn: snoozedOnDate,
      },
    };
    await testUpdateFn(record);
    expect(
      root.firestoreStore.deleteOpportunityDenialAndSnooze,
    ).toHaveBeenCalledWith(opp);
  });

  test("when there's manual snooze config and it is expired", async () => {
    record = {
      denial: { reasons: ["test"] },
      autoSnooze: {
        snoozeForDays: 5,
        snoozedOn: snoozedOnDate,
      },
    };
    await testUpdateFn(record);
    expect(
      root.firestoreStore.deleteOpportunityDenialAndSnooze,
    ).toHaveBeenCalledWith(opp);
  });
});

describe("snoozeCompanionOpportunities", () => {
  test("Should return an empty array when snoozeCompanions feature is disabled", () => {
    vi.spyOn(root.userStore, "activeFeatureVariants", "get").mockReturnValue({
      snoozeCompanions: {},
    });
    expect(opp.snoozeCompanionOpportunities).toEqual([]);
  });

  test("Should return companion opportunities that match the types defined in the config", () => {
    vi.spyOn(root.userStore, "activeFeatureVariants", "get").mockReturnValue({
      snoozeCompanions: {},
    });
    vi.spyOn(opp, "config", "get").mockReturnValue({
      snoozeCompanionOpportunityTypes: ["opp1", "opp2"],
    } as any);

    const opportunities = [
      { type: "opp1" },
      { type: "opp2" },
      { type: "opp3" },
    ] as unknown as Opportunity[];

    vi.spyOn(client, "flattenedOpportunities", "get").mockReturnValue(
      opportunities,
    );

    expect(opp.snoozeCompanionOpportunities).toEqual([
      { type: "opp1" },
      { type: "opp2" },
    ]);

    expect(opp.snoozeCompanionOpportunities).not.toContainEqual({
      type: "opp3",
    });
  });

  test("Should return an empty array when no matching companion opportunities exist", () => {
    vi.spyOn(root.userStore, "activeFeatureVariants", "get").mockReturnValue({
      snoozeCompanions: {},
    });
    vi.spyOn(opp, "config", "get").mockReturnValue({
      snoozeCompanionOpportunityTypes: ["opp1", "opp2"],
    } as any);

    const opportunities = [
      { type: "opp3" },
      { type: "opp4" },
    ] as unknown as Opportunity[];

    vi.spyOn(client, "flattenedOpportunities", "get").mockReturnValue(
      opportunities,
    );

    expect(opp.snoozeCompanionOpportunities).toEqual([]);
  });
});

describe("isPendingOverdue", () => {
  test("returns false when not submitted", () => {
    vi.spyOn(opp, "config", "get").mockReturnValue({
      supportsSubmitted: true,
      pendingOverdueDaysThreshold: 14,
    } as any);
    mockHydration();
    expect(opp.isPendingOverdue).toBe(false);
  });

  function mockSubmittedTimestamp(daysAgo: number) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const date = sub(today, { days: daysAgo });
    return { toDate: () => date } as unknown as Timestamp;
  }

  test("returns false when threshold is not configured", () => {
    vi.spyOn(opp, "config", "get").mockReturnValue({
      supportsSubmitted: true,
      pendingOverdueDaysThreshold: undefined,
    } as any);
    mockHydration({
      updateData: {
        submitted: { date: mockSubmittedTimestamp(20), by: "test@test.gov" },
      },
    });
    expect(opp.isPendingOverdue).toBe(false);
  });

  test("returns false when submitted recently (under threshold)", () => {
    vi.spyOn(opp, "config", "get").mockReturnValue({
      supportsSubmitted: true,
      pendingOverdueDaysThreshold: 14,
    } as any);
    mockHydration({
      updateData: {
        submitted: { date: mockSubmittedTimestamp(5), by: "test@test.gov" },
      },
    });
    expect(opp.isPendingOverdue).toBe(false);
  });

  test("returns true when submitted over threshold days ago", () => {
    vi.spyOn(opp, "config", "get").mockReturnValue({
      supportsSubmitted: true,
      pendingOverdueDaysThreshold: 14,
    } as any);
    mockHydration({
      updateData: {
        submitted: { date: mockSubmittedTimestamp(20), by: "test@test.gov" },
      },
    });
    expect(opp.isPendingOverdue).toBe(true);
  });

  test("returns true when submitted exactly at threshold", () => {
    vi.spyOn(opp, "config", "get").mockReturnValue({
      supportsSubmitted: true,
      pendingOverdueDaysThreshold: 14,
    } as any);
    mockHydration({
      updateData: {
        submitted: { date: mockSubmittedTimestamp(14), by: "test@test.gov" },
      },
    });
    expect(opp.isPendingOverdue).toBe(true);
  });
});

describe("isEligibleStaleViewed", () => {
  function mockTimestamp(daysAgo: number) {
    const date = sub(new Date(), { days: daysAgo });
    return { toDate: () => date } as unknown as Timestamp;
  }

  beforeEach(() => {
    vi.spyOn(opp, "config", "get").mockReturnValue({
      eligibleNotViewedDaysThreshold: 14,
    } as any);
  });

  test("returns false when threshold is not configured", () => {
    vi.spyOn(opp, "config", "get").mockReturnValue({
      eligibleNotViewedDaysThreshold: undefined,
    } as any);
    mockHydration({
      updateData: {
        lastViewed: { date: mockTimestamp(30), by: "test@test.gov" },
      },
    });
    expect(opp.isEligibleStaleViewed).toBe(false);
  });

  test("returns false when opportunity is not on the Eligible Now tab", () => {
    mockHydration({
      updateData: {
        denial: {
          reasons: ["foo"],
          updated: { by: "x", date: vi.fn() as any },
        },
        lastViewed: { date: mockTimestamp(30), by: "test@test.gov" },
      },
    });
    expect(opp.tabTitle()).not.toBe("Eligible Now");
    expect(opp.isEligibleStaleViewed).toBe(false);
  });

  test("returns false when last viewed within threshold", () => {
    mockHydration({
      updateData: {
        lastViewed: { date: mockTimestamp(5), by: "test@test.gov" },
      },
    });
    expect(opp.isEligibleStaleViewed).toBe(false);
  });

  test("returns true when last viewed past threshold", () => {
    mockHydration({
      updateData: {
        lastViewed: { date: mockTimestamp(20), by: "test@test.gov" },
      },
    });
    expect(opp.isEligibleStaleViewed).toBe(true);
  });

  test("returns true when last viewed exactly at threshold", () => {
    mockHydration({
      updateData: {
        lastViewed: { date: mockTimestamp(14), by: "test@test.gov" },
      },
    });
    expect(opp.isEligibleStaleViewed).toBe(true);
  });

  test("falls back to eligibilityDate when never viewed", () => {
    vi.spyOn(opp, "eligibilityDate", "get").mockReturnValue(
      sub(new Date(), { days: 30 }),
    );
    mockHydration();
    expect(opp.isEligibleStaleViewed).toBe(true);
  });

  test("returns false when never viewed and no eligibilityDate", () => {
    vi.spyOn(opp, "eligibilityDate", "get").mockReturnValue(undefined);
    mockHydration();
    expect(opp.isEligibleStaleViewed).toBe(false);
  });
});

describe("tabTitle", () => {
  test("Under review for snooze", () => {
    const opportunity: Opportunity = {
      ...mockOpportunity,
      isInSupervisorReview: true,
    };
    expect(opportunity.tabTitle()).toBe("Supervisor Review");
  });

  test("inferred eligible", () => {
    expect(mockOpportunity.tabTitle()).toBe("Eligible Now");
  });

  test("custom tabTitle function", () => {
    const opportunity: Opportunity = {
      ...mockOpportunity,
      tabTitle: () => "Other",
    };
    expect(opportunity.tabTitle()).toBe("Other");
  });

  test("ineligible", () => {
    const denied = {
      ...mockOpportunity,
      denied: true,
    };
    expect(denied.tabTitle()).toBe("Marked Ineligible");
  });

  test("almost eligible", () => {
    const almost = {
      ...mockOpportunity,
      almostEligible: true,
    };

    expect(almost.tabTitle()).toBe("Almost Eligible");
  });

  test("submitted", () => {
    const submitted = {
      ...mockOpportunity,
      isSubmitted: true,
    };

    expect(submitted.tabTitle()).toBe("Submitted");
  });
});

describe("eligibilityStatusLabel", () => {
  test("eligibilityStatusLabel returns null until hydrated", () => {
    const opportunity = {
      ...mockOpportunity,
      hydrationState: { status: "loading" },
    };

    expect(opportunity.eligibilityStatusLabel()).toBeNull();

    runInAction(() => {
      opportunity.hydrationState = { status: "hydrated" };
    });

    expect(opportunity.eligibilityStatusLabel()).not.toBeNull();
  });

  test("Under review for snooze", () => {
    const opportunity: Opportunity = {
      ...mockOpportunity,
      isInSnoozeReview: true,
    };
    expect(opportunity.eligibilityStatusLabel()).toBe("Snooze review");
  });

  test("Under review for grant", () => {
    const opportunity: Opportunity = {
      ...mockOpportunity,
      isInGrantReview: true,
    };
    expect(opportunity.eligibilityStatusLabel()).toBe("Grant review");
  });

  test("inferred eligible", () => {
    expect(mockOpportunity.eligibilityStatusLabel()).toBe("Eligible");
  });

  test("eligible with custom eligibility test", () => {
    const opportunity: Opportunity = {
      ...mockOpportunity,
      eligibleStatusMessage: "custom status",
    };
    expect(opportunity.eligibilityStatusLabel()).toBe("custom status");
  });

  test("inferred maybe eligible", () => {
    const maybeOpportunity = {
      ...mockOpportunity,
      defaultEligibility: "MAYBE",
    };
    expect(maybeOpportunity.eligibilityStatusLabel()).toBe("May be eligible");
  });

  describe("ineligible", () => {
    const denied = {
      ...mockOpportunity,
      denial: {
        reasons: ["foo", "bar"],
        updated: { by: "test@test.gov", date: dateToTimestamp("2022-03-15") },
      },
    };

    test("without reasons", () => {
      expect(denied.eligibilityStatusLabel()).toBe("Currently ineligible");
    });

    test("with reasons", () => {
      expect(denied.eligibilityStatusLabel(true)).toBe(
        "Currently ineligible (foo, bar)",
      );
    });
  });

  test("ignore reverted denial", () => {
    const revertedDenialOpportunity = {
      ...mockOpportunity,
      denial: {
        reasons: [],
        updated: { by: "test@test.gov", date: dateToTimestamp("2022-03-15") },
      },
    };
    expect(revertedDenialOpportunity.eligibilityStatusLabel()).not.toBe(
      "Currently ineligible",
    );
    expect(revertedDenialOpportunity.eligibilityStatusLabel()).toBe("Eligible");
  });

  describe("almost eligible", () => {
    const almost = {
      ...mockOpportunity,
      almostEligible: true,
      almostEligibleStatusMessage: "test message",
    };

    test("without reasons", () => {
      expect(almost.eligibilityStatusLabel()).toBe("Almost eligible");
    });

    test("with reasons", () => {
      expect(almost.eligibilityStatusLabel(true)).toBe("test message");
    });
  });

  test("submitted", () => {
    const submitted = {
      ...mockOpportunity,
      isSubmitted: true,
    };

    expect(submitted.eligibilityStatusLabel()).toBe("Submitted");
  });

  test("submitted and pending overdue", () => {
    const submitted = {
      ...mockOpportunity,
      isSubmitted: true,
      isPendingOverdue: true,
    };

    expect(submitted.eligibilityStatusLabel()).toBe("Pending: Overdue");
  });

  test("submitted but not overdue", () => {
    const submitted = {
      ...mockOpportunity,
      isSubmitted: true,
      isPendingOverdue: false,
    };

    expect(submitted.eligibilityStatusLabel()).toBe("Submitted");
  });

  describe("maxManualSnoozeDays", () => {
    beforeEach(() => {
      vi.spyOn(opp, "config", "get").mockReturnValue({
        snooze: {
          maxSnoozeDays: 90,
        },
        maxSnoozeDaysByDenialReason: {
          "TEMPORARY REASON": 90,
          "INDEFINITE REASON": undefined,
          "EXTENDED REASON": 365,
        },
      } as any);
    });
    test("Should use configuration maxSnoozeDays when no reason is selected", () => {
      expect(opp.maxManualSnoozeDays([])).toEqual(90);
    });

    test("Returns undefined when there is no manual snooze config", () => {
      vi.spyOn(opp, "config", "get").mockReturnValue({
        snooze: {
          autoSnoozeParams: {},
        },
      } as any);

      expect(opp.maxManualSnoozeDays([])).toBeUndefined();
    });

    test("Returns undefined if indefinite snooze reason is selected", () => {
      expect(opp.maxManualSnoozeDays(["INDEFINITE REASON"])).toBeUndefined();
    });

    test("Returns maximum configured max snooze when multiple reasons are selected", () => {
      expect(
        opp.maxManualSnoozeDays(["EXTENDED REASON", "TEMPORARY REASON"]),
      ).toEqual(365);
    });

    test("Caps the maxManualSnoozeDays at the person's release date", () => {
      timekeeper.freeze(new Date("2024-12-30")); // client expiration date is 12-31

      expect(opp.maxManualSnoozeDays([])).toEqual(1);
    });

    test("Caps the maxManualSnoozeDays at the person's release date with selected reasons", () => {
      timekeeper.freeze(new Date("2024-12-30")); // client expiration date is 12-31

      expect(
        opp.maxManualSnoozeDays(["TEMPORARY REASON", "EXTENDED REASON"]),
      ).toEqual(1);
    });

    test("Doesn't cap when release date isn't in the future", () => {
      timekeeper.freeze(new Date("2025-1-15")); // client expiration date is 12-31
      vi.spyOn(opp, "config", "get").mockReturnValue({
        snooze: {
          maxSnoozeDays: 90,
        },
      } as any);

      expect(opp.maxManualSnoozeDays([])).toEqual(90);
    });
  });
});

describe("getPseudIdFromReviewerId", () => {
  beforeEach(() => {
    root.workflowsStore.supervisionStaffSubscription.data =
      mockSupervisionOfficers;
    root.workflowsStore.supervisionStaffWithOrWithoutCaseloadSubscription.data =
      mockSupervisionOfficers;
    root.workflowsStore.updateActiveSystem("SUPERVISION");
  });

  test("returns the pseudonymized ID for a known officer stable external ID", () => {
    expect(
      opp.getPseudoIdFromReviewerId(
        getStableStaffExternalId(mockSupervisionOfficers[0]),
      ),
    ).toBe(mockSupervisionOfficers[0].pseudonymizedId);
  });
});

describe("current user IDs", () => {
  const officer = mockSupervisionOfficers[0];

  beforeEach(() => {
    vi.spyOn(root.workflowsStore, "user", "get").mockReturnValue({
      info: officer as UserRecord,
    });
    vi.spyOn(root.userStore, "externalId", "get").mockReturnValue(
      officer.staffExternalId,
    );
  });

  test("userId is the current user's external ID without useStableExternalId", () => {
    vi.spyOn(root.userStore, "activeFeatureVariants", "get").mockReturnValue(
      {},
    );

    expect(opp.userId).toBe(officer.staffExternalId);
  });

  describe("with useStableExternalId", () => {
    beforeEach(() => {
      vi.spyOn(root.userStore, "activeFeatureVariants", "get").mockReturnValue({
        useStableExternalId: {},
      });
    });

    test("userId is the current user's stable staff external ID", () => {
      expect(opp.userId).toBe(officer.stableStaffExternalId);
    });

    test("userId is undefined when the current user has no staff record", () => {
      vi.spyOn(root.workflowsStore, "user", "get").mockReturnValue(undefined);

      expect(opp.userId).toBeUndefined();
    });
  });
});

describe("setOfficerAction", () => {
  beforeEach(() => {
    vi.spyOn(root.firestoreStore, "updateOpportunityActionHistory");
    vi.spyOn(opp, "actionHistory", "get").mockReturnValue([] as any);
    timekeeper.freeze(new Date("2025-01-15"));
    vi.spyOn(root.userStore, "userFullName", "get").mockReturnValue(
      "Test Officer",
    );
    vi.spyOn(opp, "userId", "get").mockReturnValue("test-external-id");
    vi.spyOn(root.firestoreStore, "currentUserUid", "get").mockReturnValue(
      "user@recidiviz.org",
    );
  });
  test("sets approval action", async () => {
    await opp.setOfficerAction({ type: "APPROVAL" });

    const expectedAction = {
      date: Timestamp.fromDate(new Date()),
      by: "Test Officer",
      updateById: "test-external-id",
      byUid: "user@recidiviz.org",
      isStale: false,
      type: "APPROVAL",
    };
    expect(
      root.firestoreStore.updateOpportunityActionHistory,
    ).toHaveBeenCalledWith({
      opportunity: opp,
      actionHistory: [expectedAction],
      currentReviewerId: undefined,
      currentUserId: undefined,
      stateCode: "US_XX",
    });
  });
  test("omits byUid before Firebase sign-in", async () => {
    vi.spyOn(root.firestoreStore, "currentUserUid", "get").mockReturnValue(
      undefined,
    );
    await opp.setOfficerAction({ type: "APPROVAL" });

    const [{ actionHistory }] = vi.mocked(
      root.firestoreStore.updateOpportunityActionHistory,
    ).mock.calls[0];
    expect(actionHistory[0]).not.toHaveProperty("byUid");
  });
  test("sets indefinite snooze denial action", async () => {
    const testAction = {
      type: "DENIAL",
      denialReasons: ["INDEFINITE REASON"],
      requestedSnoozeLength: undefined,
    };
    await opp.setOfficerAction(testAction as OfficerDenialRequest);

    const expectedAction = {
      date: Timestamp.fromDate(new Date()),
      by: "Test Officer",
      updateById: "test-external-id",
      byUid: "user@recidiviz.org",
      isStale: false,
      ...testAction,
    };
    expect(
      root.firestoreStore.updateOpportunityActionHistory,
    ).toHaveBeenCalledWith({
      opportunity: opp,
      actionHistory: [expectedAction],
      currentReviewerId: undefined,
      currentUserId: undefined,
      stateCode: "US_XX",
    });
  });

  test("sets denial action with action plan", async () => {
    const testAction = {
      type: "DENIAL",
      denialReasons: ["REASON", "REASON2"],
      requestedSnoozeLength: 30,
      actionPlan: "Test action plan",
    };
    await opp.setOfficerAction(testAction as OfficerDenialRequest);

    const expectedAction = {
      date: Timestamp.fromDate(new Date()),
      by: "Test Officer",
      updateById: "test-external-id",
      byUid: "user@recidiviz.org",
      isStale: false,
      ...testAction,
    };
    expect(
      root.firestoreStore.updateOpportunityActionHistory,
    ).toHaveBeenCalledWith({
      opportunity: opp,
      actionHistory: [expectedAction],
      currentReviewerId: undefined,
      currentUserId: undefined,
      stateCode: "US_XX",
    });
  });

  test("Appends action to end of current actionHistory", async () => {
    const existingAction = {
      date: Timestamp.fromDate(new Date()),
      by: "test@email.gov",
      isStale: false,
      type: "APPROVAL",
    };
    vi.spyOn(opp, "actionHistory", "get").mockReturnValue([
      existingAction,
    ] as any);

    const testAction = {
      type: "DENIAL",
      denialReasons: ["REASON", "REASON2"],
      requestedSnoozeLength: 30,
      actionPlan: "Test action plan",
    };
    await opp.setOfficerAction(testAction as OfficerDenialRequest);

    const expectedAction = {
      date: Timestamp.fromDate(new Date()),
      by: "Test Officer",
      updateById: "test-external-id",
      byUid: "user@recidiviz.org",
      isStale: false,
      ...testAction,
    };
    expect(
      root.firestoreStore.updateOpportunityActionHistory,
    ).toHaveBeenCalledWith({
      opportunity: opp,
      actionHistory: [existingAction, expectedAction],
      currentReviewerId: undefined,
      currentUserId: undefined,
      stateCode: "US_XX",
    });
  });

  test("passes currentReviewerId when APPROVAL action has a reviewerId", async () => {
    const testAction = {
      type: "APPROVAL" as const,
      reviewerId: "reviewer-123",
    };
    await opp.setOfficerAction(testAction);

    const expectedAction = {
      date: Timestamp.fromDate(new Date()),
      by: "Test Officer",
      updateById: "test-external-id",
      byUid: "user@recidiviz.org",
      isStale: false,
      ...testAction,
    };
    expect(
      root.firestoreStore.updateOpportunityActionHistory,
    ).toHaveBeenCalledWith({
      opportunity: opp,
      actionHistory: [expectedAction],
      currentReviewerId: "reviewer-123",
      currentUserId: "test-external-id",
      stateCode: "US_XX",
    });
  });

  test("No previously assigned reviewer when current reviewer is the first", async () => {
    root.workflowsStore.supervisionStaffWithOrWithoutCaseloadSubscription.data =
      mockSupervisionOfficers;
    root.workflowsStore.updateActiveSystem("SUPERVISION");
    vi.spyOn(AnalyticsStore.prototype, "trackOpportunityApprovalActions");

    // Current user is Officer #1
    const officer = mockSupervisionOfficers[0];
    vi.spyOn(opp, "userId", "get").mockReturnValue(
      getStableStaffExternalId(officer),
    );
    vi.spyOn(root.userStore, "userPseudoId", "get").mockReturnValue(
      officer.pseudonymizedId,
    );

    vi.spyOn(
      root.firestoreStore,
      "updateOpportunityActionHistory",
    ).mockImplementation(async ({ actionHistory, currentReviewerId }) => {
      const {
        actionHistory: previousActionHistory,
        currentReviewerId: previousCurrentReviewerId,
        ...rest
      } = updatesSub.data ?? {};
      mockHydration({
        updateData: {
          ...rest,
          actionHistory,
          currentReviewerId,
        },
      });
    });

    await opp.setOfficerAction({
      type: "APPROVAL",
      // Assigned to Officer #2 next
      reviewerId: getStableStaffExternalId(mockSupervisionOfficers[1]),
    });

    expect(
      root.analyticsStore.trackOpportunityApprovalActions,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        staffId: officer.pseudonymizedId,
        assignedReviewerPseudoId: undefined,
        nextReviewerPseudoId: mockSupervisionOfficers[1].pseudonymizedId,
      }),
    );
  });

  test("previous assigned reviewer matches active reviewer in straightforward review chain 001 assigns to 002 assigns to 003", async () => {
    root.workflowsStore.supervisionStaffWithOrWithoutCaseloadSubscription.data =
      mockSupervisionOfficers;
    root.workflowsStore.updateActiveSystem("SUPERVISION");
    vi.spyOn(AnalyticsStore.prototype, "trackOpportunityApprovalActions");

    // First user is Officer #1
    let officer = mockSupervisionOfficers[0];
    vi.spyOn(opp, "userId", "get").mockReturnValue(
      getStableStaffExternalId(officer),
    );
    vi.spyOn(root.userStore, "userPseudoId", "get").mockReturnValue(
      officer.pseudonymizedId,
    );

    vi.spyOn(
      root.firestoreStore,
      "updateOpportunityActionHistory",
    ).mockImplementation(async ({ actionHistory, currentReviewerId }) => {
      const {
        actionHistory: previousActionHistory,
        currentReviewerId: previousCurrentReviewerId,
        ...rest
      } = updatesSub.data ?? {};
      mockHydration({
        updateData: {
          ...rest,
          actionHistory,
          currentReviewerId,
        },
      });
    });

    // First approval
    await opp.setOfficerAction({
      type: "APPROVAL",
      // Assigned to Officer #2 next
      reviewerId: getStableStaffExternalId(mockSupervisionOfficers[1]),
    });

    // Second user is Officer #2
    officer = mockSupervisionOfficers[1];
    vi.spyOn(opp, "userId", "get").mockReturnValue(
      getStableStaffExternalId(officer),
    );
    vi.spyOn(root.userStore, "userPseudoId", "get").mockReturnValue(
      officer.pseudonymizedId,
    );

    // Second approval
    await opp.setOfficerAction({
      type: "APPROVAL",
      // Assigned to Officer #3 next
      reviewerId: getStableStaffExternalId(mockSupervisionOfficers[2]),
    });

    expect(
      root.analyticsStore.trackOpportunityApprovalActions,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        staffId: officer.pseudonymizedId,
        assignedReviewerPseudoId: mockSupervisionOfficers[1].pseudonymizedId,
        nextReviewerPseudoId: mockSupervisionOfficers[2].pseudonymizedId,
      }),
    );
  });

  test("previous assigned reviewer differs from active reviewer in review chain 001 assigns to 002, 003 actually reviews and assigns to 004", async () => {
    root.workflowsStore.supervisionStaffWithOrWithoutCaseloadSubscription.data =
      mockSupervisionOfficers;
    root.workflowsStore.updateActiveSystem("SUPERVISION");
    vi.spyOn(AnalyticsStore.prototype, "trackOpportunityApprovalActions");

    // First user is Officer #1
    let officer = mockSupervisionOfficers[0];
    vi.spyOn(opp, "userId", "get").mockReturnValue(
      getStableStaffExternalId(officer),
    );
    vi.spyOn(root.userStore, "userPseudoId", "get").mockReturnValue(
      officer.pseudonymizedId,
    );

    vi.spyOn(
      root.firestoreStore,
      "updateOpportunityActionHistory",
    ).mockImplementation(async ({ actionHistory, currentReviewerId }) => {
      const {
        actionHistory: previousActionHistory,
        currentReviewerId: previousCurrentReviewerId,
        ...rest
      } = updatesSub.data ?? {};
      mockHydration({
        updateData: {
          ...rest,
          actionHistory,
          currentReviewerId,
        },
      });
    });

    // First approval
    await opp.setOfficerAction({
      type: "APPROVAL",
      // Assigned to Officer #2 next
      reviewerId: getStableStaffExternalId(mockSupervisionOfficers[1]),
    });

    // Second approval comes from Officer #3
    officer = mockSupervisionOfficers[2];
    vi.spyOn(opp, "userId", "get").mockReturnValue(
      getStableStaffExternalId(officer),
    );
    vi.spyOn(root.userStore, "userPseudoId", "get").mockReturnValue(
      officer.pseudonymizedId,
    );

    await opp.setOfficerAction({
      type: "APPROVAL",
      // Assigned to Officer #4 next
      reviewerId: getStableStaffExternalId(mockSupervisionOfficers[3]),
    });

    expect(
      root.analyticsStore.trackOpportunityApprovalActions,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        staffId: officer.pseudonymizedId,
        assignedReviewerPseudoId: mockSupervisionOfficers[1].pseudonymizedId,
        nextReviewerPseudoId: mockSupervisionOfficers[3].pseudonymizedId,
      }),
    );
  });
});

describe("setSupervisorResponse", () => {
  beforeEach(() => {
    vi.spyOn(root.firestoreStore, "updateOpportunityActionHistory");
    timekeeper.freeze(new Date(2025, 1, 15));
    vi.spyOn(root.userStore, "userFullName", "get").mockReturnValue(
      "Test Supervisor",
    );
    vi.spyOn(opp, "userId", "get").mockReturnValue("test-external-id");
    vi.spyOn(root.firestoreStore, "currentUserUid", "get").mockReturnValue(
      "user@recidiviz.org",
    );
  });

  test("throws error if actionHistory is empty", async () => {
    vi.spyOn(opp, "actionHistory", "get").mockReturnValue(
      [] as OfficerRequest[],
    );
    await expect(
      opp.setSupervisorResponse({ type: "APPROVAL" }),
    ).rejects.toThrow(
      "Supervisor with id [p123] cannot respond when there is no existing Action History for client with id [p001]",
    );
  });

  test("approval of snooze request", async () => {
    const testAction = {
      date: Timestamp.fromDate(new Date()),
      by: "officer@email.gov",
      isStale: false,
      type: "DENIAL",
      denialReasons: ["INDEFINITE REASON"],
      requestedSnoozeLength: undefined,
    };
    vi.spyOn(opp, "actionHistory", "get").mockReturnValue([
      testAction,
      testAction,
    ] as OfficerRequest[]);

    await opp.setSupervisorResponse({ type: "APPROVAL" });

    const expectedUpdatedAction = {
      ...testAction,
      supervisorResponse: {
        date: Timestamp.fromDate(new Date()),
        by: "Test Supervisor",
        updateById: "test-external-id",
        byUid: "user@recidiviz.org",
        type: "APPROVAL",
      },
    };

    expect(
      root.firestoreStore.updateOpportunityActionHistory,
    ).toHaveBeenCalledWith({
      opportunity: opp,
      actionHistory: [testAction, expectedUpdatedAction],
      currentReviewerId: undefined,
      currentUserId: undefined,
      stateCode: "US_XX",
    });
  });

  test("denial of snooze request", async () => {
    const testAction = {
      date: Timestamp.fromDate(new Date()),
      by: "officer@email.gov",
      isStale: false,
      type: "DENIAL",
      denialReasons: ["INDEFINITE REASON"],
      requestedSnoozeLength: undefined,
    };
    vi.spyOn(opp, "actionHistory", "get").mockReturnValue([
      testAction,
      testAction,
    ] as OfficerRequest[]);

    await opp.setSupervisorResponse({ type: "DENIAL" });

    const expectedUpdatedAction = {
      ...testAction,
      supervisorResponse: {
        date: Timestamp.fromDate(new Date()),
        by: "Test Supervisor",
        updateById: "test-external-id",
        byUid: "user@recidiviz.org",
        type: "DENIAL",
      },
    };

    expect(
      root.firestoreStore.updateOpportunityActionHistory,
    ).toHaveBeenCalledWith({
      opportunity: opp,
      actionHistory: [testAction, expectedUpdatedAction],
      currentReviewerId: undefined,
      currentUserId: undefined,
      stateCode: "US_XX",
    });
  });

  test("approval of grant request", async () => {
    const testAction = {
      date: Timestamp.fromDate(new Date()),
      by: "officer@email.gov",
      isStale: false,
      type: "APPROVAL",
    };
    vi.spyOn(opp, "actionHistory", "get").mockReturnValue([
      testAction,
      testAction,
    ] as OfficerRequest[]);

    await opp.setSupervisorResponse({ type: "APPROVAL" });

    const expectedUpdatedAction = {
      ...testAction,
      supervisorResponse: {
        date: Timestamp.fromDate(new Date()),
        by: "Test Supervisor",
        updateById: "test-external-id",
        byUid: "user@recidiviz.org",
        type: "APPROVAL",
      },
    };

    expect(
      root.firestoreStore.updateOpportunityActionHistory,
    ).toHaveBeenCalledWith({
      opportunity: opp,
      actionHistory: [testAction, expectedUpdatedAction],
      currentReviewerId: undefined,
      currentUserId: undefined,
      stateCode: "US_XX",
    });
  });

  test("denial of grant request", async () => {
    const testAction = {
      date: Timestamp.fromDate(new Date()),
      by: "officer@email.gov",
      isStale: false,
      type: "APPROVAL",
    };
    vi.spyOn(opp, "actionHistory", "get").mockReturnValue([
      testAction,
      testAction,
    ] as OfficerRequest[]);

    await opp.setSupervisorResponse({ type: "DENIAL" });

    const expectedUpdatedAction = {
      ...testAction,
      supervisorResponse: {
        date: Timestamp.fromDate(new Date()),
        by: "Test Supervisor",
        updateById: "test-external-id",
        byUid: "user@recidiviz.org",
        type: "DENIAL",
      },
    };

    expect(
      root.firestoreStore.updateOpportunityActionHistory,
    ).toHaveBeenCalledWith({
      opportunity: opp,
      actionHistory: [testAction, expectedUpdatedAction],
      currentReviewerId: undefined,
      currentUserId: undefined,
      stateCode: "US_XX",
    });
  });

  test("passes currentReviewerId when REVISION response has a reviewerId", async () => {
    const testAction = {
      date: Timestamp.fromDate(new Date()),
      by: "officer@email.gov",
      isStale: false,
      type: "APPROVAL",
    };
    vi.spyOn(opp, "actionHistory", "get").mockReturnValue([
      testAction,
      testAction,
    ] as OfficerRequest[]);

    await opp.setSupervisorResponse({
      type: "REVISION",
      reviewerId: "reviewer-123",
    } as Omit<SupervisorResponse, "date" | "by">);

    const expectedUpdatedAction = {
      ...testAction,
      supervisorResponse: {
        date: Timestamp.fromDate(new Date()),
        by: "Test Supervisor",
        updateById: "test-external-id",
        byUid: "user@recidiviz.org",
        type: "REVISION",
        reviewerId: "reviewer-123",
      },
    };

    expect(
      root.firestoreStore.updateOpportunityActionHistory,
    ).toHaveBeenCalledWith({
      opportunity: opp,
      actionHistory: [testAction, expectedUpdatedAction],
      currentReviewerId: "reviewer-123",
      currentUserId: "test-external-id",
      stateCode: "US_XX",
    });
  });

  test("Previous assigned reviewer is the same as the current reviewer when current reviewer is sending back for revisions: 001 approves to 002, 002 sends back to 001 for revisions", async () => {
    root.workflowsStore.supervisionStaffWithOrWithoutCaseloadSubscription.data =
      mockSupervisionOfficers;
    root.workflowsStore.updateActiveSystem("SUPERVISION");
    vi.spyOn(AnalyticsStore.prototype, "trackOpportunityApprovalActions");

    // First user is Officer #1
    let officer = mockSupervisionOfficers[0];
    vi.spyOn(opp, "userId", "get").mockReturnValue(
      getStableStaffExternalId(officer),
    );
    vi.spyOn(root.userStore, "userPseudoId", "get").mockReturnValue(
      officer.pseudonymizedId,
    );

    vi.spyOn(
      root.firestoreStore,
      "updateOpportunityActionHistory",
    ).mockImplementation(async ({ actionHistory, currentReviewerId }) => {
      const {
        actionHistory: previousActionHistory,
        currentReviewerId: previousCurrentReviewerId,
        ...rest
      } = updatesSub.data ?? {};
      mockHydration({
        updateData: {
          ...rest,
          actionHistory,
          currentReviewerId,
        },
      });
    });

    // First approval
    await opp.setOfficerAction({
      type: "APPROVAL",
      // Assigned to Officer #2 next
      reviewerId: getStableStaffExternalId(mockSupervisionOfficers[1]),
    });

    // Second user is Officer #2
    officer = mockSupervisionOfficers[1];
    vi.spyOn(opp, "userId", "get").mockReturnValue(
      getStableStaffExternalId(officer),
    );
    vi.spyOn(root.userStore, "userPseudoId", "get").mockReturnValue(
      officer.pseudonymizedId,
    );

    // Send back for revisions
    await opp.setSupervisorResponse({
      type: "REVISION",
      notes: "Check in with stakeholder before moving forward.",
      // Back to Officer #1 next
      reviewerId: getStableStaffExternalId(mockSupervisionOfficers[0]),
    } as Omit<SupervisorResponse, "date" | "by">);

    expect(
      root.analyticsStore.trackOpportunityApprovalActions,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        staffId: officer.pseudonymizedId,
        assignedReviewerPseudoId: officer.pseudonymizedId,
        nextReviewerPseudoId: mockSupervisionOfficers[0].pseudonymizedId,
      }),
    );
  });

  test("Previous assigned reviewer differs from current reviewer when current reviewer is sending back for revisions and wasn't assigned: 001 approves to 002, 003 sends back to 001 for revisions", async () => {
    root.workflowsStore.supervisionStaffWithOrWithoutCaseloadSubscription.data =
      mockSupervisionOfficers;
    root.workflowsStore.updateActiveSystem("SUPERVISION");
    vi.spyOn(AnalyticsStore.prototype, "trackOpportunityApprovalActions");

    // First user is Officer #1
    let officer = mockSupervisionOfficers[0];
    vi.spyOn(opp, "userId", "get").mockReturnValue(
      getStableStaffExternalId(officer),
    );
    vi.spyOn(root.userStore, "userPseudoId", "get").mockReturnValue(
      officer.pseudonymizedId,
    );

    vi.spyOn(
      root.firestoreStore,
      "updateOpportunityActionHistory",
    ).mockImplementation(async ({ actionHistory, currentReviewerId }) => {
      const {
        actionHistory: previousActionHistory,
        currentReviewerId: previousCurrentReviewerId,
        ...rest
      } = updatesSub.data ?? {};
      mockHydration({
        updateData: {
          ...rest,
          actionHistory,
          currentReviewerId,
        },
      });
    });

    // First approval
    await opp.setOfficerAction({
      type: "APPROVAL",
      // Assigned to Officer #2 next
      reviewerId: getStableStaffExternalId(mockSupervisionOfficers[1]),
    });

    // Second user is Officer #3
    officer = mockSupervisionOfficers[2];
    vi.spyOn(opp, "userId", "get").mockReturnValue(
      getStableStaffExternalId(officer),
    );
    vi.spyOn(root.userStore, "userPseudoId", "get").mockReturnValue(
      officer.pseudonymizedId,
    );

    // Send back for revisions
    await opp.setSupervisorResponse({
      type: "REVISION",
      notes: "Check in with stakeholder before moving forward.",
      // Back to Officer #1 next
      reviewerId: getStableStaffExternalId(mockSupervisionOfficers[0]),
    } as Omit<SupervisorResponse, "date" | "by">);

    expect(
      root.analyticsStore.trackOpportunityApprovalActions,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        staffId: officer.pseudonymizedId,
        assignedReviewerPseudoId: mockSupervisionOfficers[1].pseudonymizedId,
        nextReviewerPseudoId: mockSupervisionOfficers[0].pseudonymizedId,
      }),
    );
  });
});

describe("markActionHistoryStale", () => {
  beforeEach(() => {
    vi.spyOn(root.firestoreStore, "updateOpportunityActionHistory");
    const existingAction = {
      date: Timestamp.fromDate(new Date()),
      by: "test@email.gov",
      isStale: false, // stale flag initially set to false
      type: "APPROVAL",
    };
    vi.spyOn(opp, "actionHistory", "get").mockReturnValue([
      existingAction,
    ] as any);
  });

  test("sets isStale on latest action", async () => {
    await opp.markActionHistoryStale();

    const expectedAction = {
      date: Timestamp.fromDate(new Date()),
      by: "test@email.gov",
      isStale: true, // expect stale flag to have been set
      type: "APPROVAL",
    };
    expect(
      root.firestoreStore.updateOpportunityActionHistory,
    ).toHaveBeenCalledWith({
      opportunity: opp,
      actionHistory: [expectedAction],
      stateCode: "US_XX",
    });
  });
});

describe("OpportunityBase notifications", () => {
  afterEach(() => {
    vi.resetModules();
    vi.resetAllMocks();
  });

  it("should return undefined when there are no notifications", () => {
    vi.spyOn(opp, "config", "get").mockReturnValue({
      ...(mockOpportunityConfigs["LSU"] as OpportunityConfiguration),
      notifications: [],
    } as OpportunityConfiguration);

    expect(opp.notificationsByPage).toBeUndefined();
  });

  it("should return notifications for the opportunity type", () => {
    vi.spyOn(opp, "config", "get").mockReturnValue(
      mockOpportunityConfigs["LSU"] as OpportunityConfiguration,
    );

    const baseAlert = {
      body: "BETTY RUBBLE may be eligible for the Limited Supervision Unit",
      cta: undefined,
      link: "/workflows/clients/p001",
      pages: ["profile", "supervisionSupervisor"],
      title: "Eligible for LSU",
      type: "alert",
    };

    expect(opp.notificationsByPage).toStrictEqual({
      profile: [
        { ...baseAlert, id: createNotificationId("1", opp, "profile") },
      ],
      supervisionSupervisor: [
        {
          ...baseAlert,
          id: createNotificationId("1", opp, "supervisionSupervisor"),
        },
      ],
    });
  });

  it("should NOT return any notifications for the caseload page", () => {
    vi.spyOn(opp, "config", "get").mockReturnValue(
      mockOpportunityConfigs["LSU"] as OpportunityConfiguration,
    );

    const notificationsByPage = opp.notificationsByPage ?? {};

    expect(notificationsByPage).not.toBeEmptyObject();
    const pages = Object.keys(notificationsByPage);
    // Expect the pages to be "profile" and "supervisionSupervisor"
    expect(pages).toStrictEqual(["profile", "supervisionSupervisor"]);
  });

  it("should not return dismissed notifications", () => {
    vi.spyOn(opp, "config", "get").mockReturnValue(
      mockOpportunityConfigs["LSU"] as OpportunityConfiguration,
    );
    vi.spyOn(
      opp.rootStore.workflowsStore,
      "dismissedOpportunityNotificationIds",
      "get",
    ).mockReturnValue([createNotificationId("1", opp, "profile")]);

    // Flatten the notifications by page into a single array
    const notifications: OpportunityNotification[] = Object.values(
      opp.notificationsByPage ?? {},
    ).flat();

    // Expect the list of notifications to not be empty
    expect(notifications).not.toHaveLength(0);
    // Check if the dismissed notification is in the list of notifications
    const hasDismissedNotification = notifications.some(
      ({ id }) => id === createNotificationId("1", opp, "profile"),
    );
    // Expect the dismissed notification to not be in the list of notifications
    expect(hasDismissedNotification).toBeFalse();
  });
});
