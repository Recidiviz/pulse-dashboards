// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2025 Recidiviz, Inc.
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

/* eslint-disable @typescript-eslint/no-non-null-assertion */

import { captureMessage } from "@sentry/react";
import { Timestamp } from "firebase/firestore";
import { configure, getObserverTree } from "mobx";
import timekeeper from "timekeeper";

import { RootStore } from "../../../../../RootStore";
import UserStore from "../../../../../RootStore/UserStore";
import { Client } from "../../../../Client";
import { UsIaSupervisionLevelDowngradeOpportunity } from "../../UsIaSupervisionLevelDowngradeOpportunity";
import {
  usIaEarlyDischargeRecordFixture,
  usIaEdAndSldEligibleClientRecord,
  usIaSupervisionLevelDowngradeRecordFixture,
} from "../../UsIaSupervisionLevelDowngradeOpportunity/__fixtures__";
import {
  UsIaEarlyDischargeChargeStatus,
  UsIaEarlyDischargeOpportunityUpdate,
} from "../types";
import {
  PUBLIC_SAFETY_KEY,
  UsIaEarlyDischargeOpportunity,
} from "../UsIaEarlyDischargeOpportunity";

vi.mock("@sentry/react");

let rootStore: RootStore;

describe("UsIaEarlyDischargeOpportunity clientStatus", () => {
  let opportunity: UsIaEarlyDischargeOpportunity;
  const updateLog = { date: Timestamp.fromDate(new Date()), by: "User" };

  beforeEach(() => {
    configure({ safeDescriptors: false });
    opportunity = Object.create(UsIaEarlyDischargeOpportunity.prototype);
    opportunity.updatesSubscription = {
      data: {},
      subscribe: vi.fn(),
      unsubscribe: vi.fn(),
      hydrate: vi.fn(),
      hydrationState: { status: "hydrated" },
    };
    // set up a mock configuration for this opportunity
    // @ts-ignore setting a read-only property that is undefined
    opportunity.type = "usIaEarlyDischarge";
    opportunity.rootStore = {
      workflowsRootStore: {
        opportunityConfigurationStore: {
          opportunities: {
            [opportunity.type]: { supportsSubmitted: true },
          },
        },
      },
    } as unknown as RootStore;
  });

  afterEach(() => {
    vi.resetAllMocks();
    configure({ safeDescriptors: true });
  });

  it("returns ELIGIBLE_NOW status by default", () => {
    expect(opportunity.clientStatus).toBe("ELIGIBLE_NOW");
  });

  it("returns DENIED status when denial reasons is present", () => {
    opportunity.updatesSubscription.data!.denial = {
      reasons: ["reason"],
    };
    expect(opportunity.clientStatus).toBe("DENIED");
  });

  it("returns SUBMITTED status when submitted update is present", () => {
    opportunity.updatesSubscription.data!.submitted = updateLog;
    expect(opportunity.clientStatus).toBe("SUBMITTED");
  });

  it("returns DISCHARGE_FORM_REVIEW status for APPROVAL without supervisor response", () => {
    opportunity.updatesSubscription.data!.actionHistory = [
      { type: "APPROVAL", ...updateLog, isStale: false },
    ];
    expect(opportunity.clientStatus).toBe("DISCHARGE_FORM_REVIEW");
  });

  it("puts a client whose charges are with the supervisor in Supervisor Review", () => {
    opportunity.updatesSubscription.data = {
      charges: { C1: { iconSubmissionStatus: "SUPERVISOR_REVIEW" } },
    } as typeof opportunity.updatesSubscription.data;
    expect(opportunity.clientStatus).toBe("DISCHARGE_FORM_REVIEW");
  });

  it("shows a client marked ineligible as denied, even with charges in review", () => {
    opportunity.updatesSubscription.data = {
      charges: { C1: { iconSubmissionStatus: "SUPERVISOR_REVIEW" } },
      denial: { reasons: ["reason"] },
    } as typeof opportunity.updatesSubscription.data;
    expect(opportunity.clientStatus).toBe("DENIED");
  });

  it("returns ACTION_PLAN_REVIEW status for DENIAL with PUBLIC SAFETY reason without supervisor response", () => {
    opportunity.updatesSubscription.data!.actionHistory = [
      {
        type: "DENIAL",
        ...updateLog,
        isStale: false,
        actionPlan: "Action Plan",
        denialReasons: [PUBLIC_SAFETY_KEY],
        requestedSnoozeLength: 30,
      },
    ];
    expect(opportunity.clientStatus).toBe("ACTION_PLAN_REVIEW");
  });

  it("returns READY_FOR_DISCHARGE status for APPROVAL approved by supervisor", () => {
    opportunity.updatesSubscription.data!.actionHistory = [
      {
        type: "APPROVAL",
        supervisorResponse: { type: "APPROVAL", ...updateLog },
        isStale: false,
        ...updateLog,
      },
    ];
    expect(opportunity.clientStatus).toBe("READY_FOR_DISCHARGE");
  });

  it("returns ACTION_PLAN_REVIEW status for APPROVAL denied by supervisor", () => {
    opportunity.updatesSubscription.data!.actionHistory = [
      {
        type: "APPROVAL",
        supervisorResponse: { type: "DENIAL", ...updateLog },
        isStale: false,
        ...updateLog,
      },
    ];
    expect(() => opportunity.clientStatus).toThrow(
      "Expected to be unreachable state. A discharge request was denied without creating a new denial request or action being marked stale.",
    );
  });

  it("returns ACTION_PLAN_REVIEW_REVISION status for DENIAL with supervisor denial", () => {
    opportunity.updatesSubscription.data!.actionHistory = [
      {
        type: "DENIAL",
        supervisorResponse: { type: "DENIAL", ...updateLog },
        ...updateLog,
        isStale: false,
        actionPlan: "Action Plan",
        denialReasons: ["reason"],
        requestedSnoozeLength: 30,
      },
    ];
    expect(opportunity.clientStatus).toBe("ACTION_PLAN_REVIEW_REVISION");
  });

  it("returns ELIGIBLE_NOW status for stale DENIAL with supervisor denial", () => {
    opportunity.updatesSubscription.data!.actionHistory = [
      {
        type: "DENIAL",
        supervisorResponse: { type: "DENIAL", ...updateLog },
        ...updateLog,
        isStale: true,
        actionPlan: "Action Plan",
        denialReasons: ["reason"],
        requestedSnoozeLength: 30,
      },
    ];
    expect(opportunity.clientStatus).toBe("ELIGIBLE_NOW");
  });

  it("returns ELIGIBLE_NOW status for stale DENIAL without supervisor response", () => {
    opportunity.updatesSubscription.data!.actionHistory = [
      {
        type: "DENIAL",
        ...updateLog,
        isStale: true,
        actionPlan: "Action Plan",
        denialReasons: ["reason"],
        requestedSnoozeLength: 30,
      },
    ];
    expect(opportunity.clientStatus).toBe("ELIGIBLE_NOW");
  });

  it("returns ELIGIBLE_NOW status for stale APPROVAL denied by supervisor", () => {
    opportunity.updatesSubscription.data!.actionHistory = [
      {
        type: "APPROVAL",
        supervisorResponse: { type: "DENIAL", ...updateLog },
        isStale: true,
        ...updateLog,
      },
    ];
    expect(opportunity.clientStatus).toBe("ELIGIBLE_NOW");
  });

  it("returns ELIGIBLE_NOW status for stale APPROVAL without supervisor response", () => {
    opportunity.updatesSubscription.data!.actionHistory = [
      { type: "APPROVAL", ...updateLog, isStale: true },
    ];
    expect(opportunity.clientStatus).toBe("ELIGIBLE_NOW");
  });

  describe("sldRelevantDenialReasons", () => {
    it("sldRelevantDenialReasons returns true for relevant denial reasons", () => {
      opportunity.updatesSubscription.data!.denial = {
        reasons: ["FINES & FEES"],
      };
      expect(opportunity.sldRelevantDenial).toBe(true);
    });

    it("sldRelevantDenialReasons returns true for more than one relevant denial reasons", () => {
      opportunity.updatesSubscription.data!.denial = {
        reasons: ["FINES & FEES", "COURT"],
      };
      expect(opportunity.sldRelevantDenial).toBe(true);
    });

    it("sldRelevantDenialReasons returns false for non-relevant denial reasons", () => {
      opportunity.updatesSubscription.data!.denial = {
        reasons: [PUBLIC_SAFETY_KEY],
      };
      expect(opportunity.sldRelevantDenial).toBe(false);
    });

    it("sldRelevantDenial returns false when there is not a denial", () => {
      opportunity.updatesSubscription.data!.denial = undefined;
      expect(opportunity.sldRelevantDenial).toBe(false);
    });
  });
});

describe("companion opportunity", () => {
  let client: Client;
  let opportunity: UsIaEarlyDischargeOpportunity;
  let sldOpportunity: UsIaSupervisionLevelDowngradeOpportunity;

  beforeEach(() => {
    configure({ safeDescriptors: false });
    rootStore = new RootStore();
    rootStore.workflowsRootStore.opportunityConfigurationStore.mockHydrated();
    vi.spyOn(
      rootStore.workflowsStore,
      "opportunityTypes",
      "get",
    ).mockReturnValue(["usIaEarlyDischarge"]);
    client = new Client(usIaEdAndSldEligibleClientRecord, rootStore);
    opportunity = new UsIaEarlyDischargeOpportunity(
      client,
      usIaEarlyDischargeRecordFixture,
    );
    sldOpportunity = new UsIaSupervisionLevelDowngradeOpportunity(
      client,
      usIaSupervisionLevelDowngradeRecordFixture,
    );
  });

  afterEach(() => {
    vi.resetAllMocks();
    configure({ safeDescriptors: true });
  });

  describe("sldCompanionOpportunity", () => {
    it("returns undefined when no companion opportunity exists", () => {
      vi.spyOn(client, "flattenedOpportunities", "get").mockReturnValue([
        opportunity,
      ]);

      expect(opportunity.sldCompanionOpportunity).toBeUndefined();
    });

    it("returns the sld opportunity when it exists", () => {
      vi.spyOn(client, "flattenedOpportunities", "get").mockReturnValue([
        opportunity,
        sldOpportunity,
      ]);

      expect(opportunity.sldCompanionOpportunity).toBe(sldOpportunity);
    });
  });

  describe("bannerInfo", () => {
    beforeEach(() => {
      rootStore = new RootStore();
      rootStore.workflowsRootStore.opportunityConfigurationStore.mockHydrated();
      vi.spyOn(
        rootStore.workflowsStore,
        "opportunityTypes",
        "get",
      ).mockReturnValue([
        "usIaEarlyDischarge",
        "usIaCompleteSupervisionLevelDowngrade",
      ]);
    });

    it("returns undefined when no companion opportunity exists", () => {
      vi.spyOn(client, "flattenedOpportunities", "get").mockReturnValue([
        opportunity,
      ]);

      expect(opportunity.bannerInfo).toBeUndefined();
    });

    it("returns the correct banner info when there is a companion sld opp", () => {
      client = new Client(usIaEdAndSldEligibleClientRecord, rootStore);
      opportunity.person = client;
      opportunity.updatesSubscription = {
        data: {
          denial: { reasons: ["FINES & FEES", "COURT"] },
          stateCode: opportunity.person.stateCode,
        },
        subscribe: vi.fn(),
        unsubscribe: vi.fn(),
        hydrate: vi.fn(),
        hydrationState: { status: "hydrated" },
      };
      const sldOpportunity = new UsIaSupervisionLevelDowngradeOpportunity(
        client,
        usIaSupervisionLevelDowngradeRecordFixture,
      );

      vi.spyOn(client, "flattenedOpportunities", "get").mockReturnValue([
        opportunity,
        sldOpportunity,
      ]);

      expect(opportunity.bannerInfo).toMatchSnapshot();
    });

    it("returns the correct banner info when there are no reasons (should never be the case, just testing logic)", () => {
      client = new Client(usIaEdAndSldEligibleClientRecord, rootStore);
      opportunity.person = client;
      opportunity.updatesSubscription = {
        data: {
          denial: { reasons: [] },
          stateCode: opportunity.person.stateCode,
        },
        subscribe: vi.fn(),
        unsubscribe: vi.fn(),
        hydrate: vi.fn(),
        hydrationState: { status: "hydrated" },
      };
      const sldOpportunity = new UsIaSupervisionLevelDowngradeOpportunity(
        client,
        usIaSupervisionLevelDowngradeRecordFixture,
      );

      vi.spyOn(client, "flattenedOpportunities", "get").mockReturnValue([
        opportunity,
        sldOpportunity,
      ]);

      expect(opportunity.bannerInfo).toBeUndefined();
    });
  });
});

describe("maxManualSnoozeDays", () => {
  let opportunity: UsIaEarlyDischargeOpportunity;
  let client: Client;

  beforeEach(() => {
    opportunity = Object.create(UsIaEarlyDischargeOpportunity.prototype);
    opportunity.updatesSubscription = {
      data: {},
      subscribe: vi.fn(),
      unsubscribe: vi.fn(),
      hydrate: vi.fn(),
      hydrationState: { status: "hydrated" },
    };
    // set up a mock configuration for this opportunity
    // @ts-ignore setting a read-only property that is undefined
    opportunity.type = "usIaEarlyDischarge";

    opportunity.rootStore = {
      workflowsRootStore: {
        opportunityConfigurationStore: {
          opportunities: {
            [opportunity.type]: { supportsSubmitted: true },
          },
        },
      },
      userStore: {
        activeFeatureVariants: vi.fn() as any,
      } as UserStore,
    } as unknown as RootStore;

    client = Object.create(Client.prototype);
    client.expirationDate = new Date("2024-12-31");

    opportunity.person = client;

    vi.spyOn(
      opportunity.rootStore.userStore,
      "activeFeatureVariants",
      "get",
    ).mockReturnValue({
      indefiniteSnooze: {},
    });

    vi.spyOn(opportunity, "denialReasons", "get").mockReturnValue({
      "TEMPORARY REASON": "Temp reason label",
      COURT: "Court reason triggers indefinite snooze",
      "INTERSTATE (IC-IN)": "IC-IN triggers indefinite snooze",
      "INTERSTATE (IC-OUT)":
        "IC-OUT has a longer max snooze length than normal",
    });

    vi.spyOn(opportunity, "config", "get").mockReturnValue({
      snooze: {
        maxSnoozeDays: 90,
      },
      maxSnoozeDaysByDenialReason: {
        "TEMPORARY REASON": 90,
        COURT: undefined,
        "INTERSTATE (IC-IN)": undefined,
        "INTERSTATE (IC-OUT)": 365,
      },
    } as any);
  });

  test("Returns max from config if indefinite snooze reason is not selected", () => {
    expect(opportunity.maxManualSnoozeDays(["TEMPORARY REASON"])).toEqual(90);
  });

  test("Returns undefined if indefinite snooze reason (COURT) is selected", () => {
    expect(
      opportunity.maxManualSnoozeDays(["COURT", "TEMPORARY REASON"]),
    ).toBeUndefined();
  });

  test("Returns undefined if indefinite snooze reason (IC-IN) is selected", () => {
    expect(
      opportunity.maxManualSnoozeDays([
        "INTERSTATE (IC-IN)",
        "TEMPORARY REASON",
      ]),
    ).toBeUndefined();
  });

  test("Returns 365 if extended snooze reason (IC-OUT) is selected", () => {
    expect(
      opportunity.maxManualSnoozeDays([
        "INTERSTATE (IC-OUT)",
        "TEMPORARY REASON",
      ]),
    ).toEqual(365);
  });

  test("Caps snooze length to release date", () => {
    timekeeper.freeze(new Date("2024-12-30")); // client expiration date is 12-31

    expect(opportunity.maxManualSnoozeDays(["TEMPORARY REASON"])).toEqual(1);
  });

  test("Doesn't cap snooze length when release date is in the past", () => {
    timekeeper.freeze(new Date("2025-1-15")); // client expiration date is 12-31

    expect(opportunity.maxManualSnoozeDays(["TEMPORARY REASON"])).toEqual(90);
  });
});

describe("chargesByJurisdiction", () => {
  let client: Client;
  let opportunity: UsIaEarlyDischargeOpportunity;

  beforeEach(() => {
    configure({ safeDescriptors: false });
    rootStore = new RootStore();
    rootStore.workflowsRootStore.opportunityConfigurationStore.mockHydrated();
    vi.spyOn(
      rootStore.workflowsStore,
      "opportunityTypes",
      "get",
    ).mockReturnValue(["usIaEarlyDischarge"]);
    client = new Client(usIaEdAndSldEligibleClientRecord, rootStore);
  });

  afterEach(() => {
    vi.resetAllMocks();
    configure({ safeDescriptors: true });
  });

  test("Charges are properly mapped to jurisdiction", () => {
    const baseCharge =
      usIaEarlyDischargeRecordFixture.formInformation.charges![0];
    const record = {
      ...usIaEarlyDischargeRecordFixture,
      formInformation: {
        ...usIaEarlyDischargeRecordFixture.formInformation,
        charges: [
          { ...baseCharge, jurisdiction: "POLK", chargeExternalId: "C1" },
          { ...baseCharge, jurisdiction: "MONROE", chargeExternalId: "C2" },
          { ...baseCharge, jurisdiction: "POLK", chargeExternalId: "C3" },
        ],
      },
    };
    opportunity = new UsIaEarlyDischargeOpportunity(client, record);

    const result = opportunity.chargesByJurisdiction;
    expect([...result.keys()]).toEqual(["POLK", "MONROE"]);
    expect(result.get("POLK")?.map((c) => c.chargeExternalId)).toEqual([
      "C1",
      "C3",
    ]);
    expect(result.get("MONROE")?.map((c) => c.chargeExternalId)).toEqual([
      "C2",
    ]);
  });
});

describe("charge statuses", () => {
  let opportunity: UsIaEarlyDischargeOpportunity;

  function withCharges(
    charges: UsIaEarlyDischargeOpportunityUpdate["charges"],
  ) {
    opportunity = Object.create(UsIaEarlyDischargeOpportunity.prototype);
    opportunity.updatesSubscription = {
      data: { charges },
      subscribe: vi.fn(),
      unsubscribe: vi.fn(),
      hydrate: vi.fn(),
      hydrationState: { status: "hydrated" },
    };
    Object.defineProperty(opportunity, "sentryTrackingId", {
      value: "pseudo-123",
    });
  }

  it("reads a charge with no status as eligible", () => {
    withCharges(undefined);

    expect(opportunity.chargeStatus("C1")).toBe("ELIGIBLE");
  });

  it("reads a charge's status from the charges map", () => {
    withCharges({ C1: { iconSubmissionStatus: "SUPERVISOR_REVIEW" } });

    expect(opportunity.chargeStatus("C1")).toBe("SUPERVISOR_REVIEW");
  });

  it("chargeStatus returns UNKNOWN for an unrecognized status", () => {
    withCharges({
      C1: {
        iconSubmissionStatus:
          "QUEUED" as unknown as UsIaEarlyDischargeChargeStatus,
      },
    });

    expect(opportunity.chargeStatus("C1")).toBe("UNKNOWN");
  });

  describe("reporting unrecognized statuses", () => {
    const bad = (value: string) =>
      value as unknown as UsIaEarlyDischargeChargeStatus;

    afterEach(() => {
      vi.mocked(captureMessage).mockClear();
    });

    it("reports an unrecognized status when it's read", () => {
      withCharges({ READ: { iconSubmissionStatus: bad("PENDING_ICON") } });

      opportunity.chargeStatus("READ");

      expect(captureMessage).toHaveBeenCalledOnce();
      expect(captureMessage).toHaveBeenCalledWith(
        "Unrecognized US_IA early discharge charge status",
        { extra: { status: "PENDING_ICON", opportunityId: "pseudo-123" } },
      );
    });

    it("doesn't report known statuses", () => {
      withCharges({ SENT: { iconSubmissionStatus: "SUCCESS" } });

      opportunity.chargeStatus("SENT");

      expect(captureMessage).not.toHaveBeenCalled();
    });

    it("reports each charge and each unrecognized value once, however often it's read", () => {
      withCharges({
        FIRST: { iconSubmissionStatus: bad("ON_HOLD") },
        SECOND: { iconSubmissionStatus: bad("ON_HOLD") },
      });
      opportunity.chargeStatus("FIRST");
      opportunity.chargeStatus("FIRST");
      opportunity.chargeStatus("SECOND");
      expect(captureMessage).toHaveBeenCalledTimes(2);

      withCharges({ FIRST: { iconSubmissionStatus: bad("PAUSED") } });
      opportunity.chargeStatus("FIRST");
      expect(captureMessage).toHaveBeenCalledTimes(3);
    });
  });

  describe("jurisdictionStatus picks by precedence and dates from the winning charges", () => {
    const AUG_31 = new Date(2026, 7, 31);
    const SEP_1 = new Date(2026, 8, 1);
    const SEP_2 = new Date(2026, 8, 2);
    const log = (date: Date) => ({
      by: "officer@example.com",
      date: Timestamp.fromDate(date),
    });

    // Puts each charge in POLK, plus an unsent charge NEW when withEligible.
    function inPolk(
      charges: NonNullable<UsIaEarlyDischargeOpportunityUpdate["charges"]>,
      { withEligible = false } = {},
    ) {
      withCharges(charges);
      const baseCharge =
        usIaEarlyDischargeRecordFixture.formInformation.charges![0];
      opportunity.record = {
        ...usIaEarlyDischargeRecordFixture,
        formInformation: {
          ...usIaEarlyDischargeRecordFixture.formInformation,
          charges: [
            ...Object.keys(charges),
            ...(withEligible ? ["NEW"] : []),
          ].map((id) => ({
            ...baseCharge,
            jurisdiction: "POLK",
            chargeExternalId: id,
          })),
        },
      } as UsIaEarlyDischargeOpportunity["record"];
    }

    it.each([
      ["UNKNOWN", "SUPERVISOR_REVIEW"],
      ["SUPERVISOR_REVIEW", "REVISIONS_REQUESTED"],
      ["REVISIONS_REQUESTED", "ELIGIBLE"],
      ["ELIGIBLE", "FAILURE"],
      ["FAILURE", "IN_PROGRESS"],
      ["IN_PROGRESS", "SUCCESS"],
    ] as const)("puts %s ahead of %s", (higher, lower) => {
      const entries = [higher, lower]
        .filter((status) => status !== "ELIGIBLE")
        .map((status, i) => [
          `C${i}`,
          {
            iconSubmissionStatus: (status === "UNKNOWN"
              ? "ON_HOLD"
              : status) as UsIaEarlyDischargeChargeStatus,
          },
        ]);
      inPolk(Object.fromEntries(entries), {
        withEligible: higher === "ELIGIBLE" || lower === "ELIGIBLE",
      });

      expect(opportunity.jurisdictionStatus("POLK").status).toBe(higher);
    });

    it("shows a lone failed charge with its date and error", () => {
      inPolk({
        C1: {
          iconSubmissionStatus: "FAILURE",
          errorMessage: "ICON timed out",
          __loadedAt: Timestamp.fromDate(SEP_2),
        },
      });

      expect(opportunity.jurisdictionStatus("POLK")).toEqual({
        status: "FAILURE",
        date: SEP_2,
        errorMessage: "ICON timed out",
      });
    });

    it("drops a stale ICON error once a charge is back with the supervisor", () => {
      inPolk({
        C1: {
          iconSubmissionStatus: "SUPERVISOR_REVIEW",
          submittedForApproval: { ...log(AUG_31), officerDetails: {} },
          errorMessage: "ICON timed out",
        },
      });

      expect(opportunity.jurisdictionStatus("POLK")).toEqual({
        status: "SUPERVISOR_REVIEW",
        date: AUG_31,
      });
    });

    it("gives an unknown status no date, even when the charge has one", () => {
      inPolk({
        C1: {
          iconSubmissionStatus:
            "ON_HOLD" as unknown as UsIaEarlyDischargeChargeStatus,
          submittedForApproval: { ...log(AUG_31), officerDetails: {} },
          __loadedAt: Timestamp.fromDate(SEP_2),
        },
      });

      expect(opportunity.jurisdictionStatus("POLK")).toEqual({
        status: "UNKNOWN",
      });
    });

    it("reads a jurisdiction with no sent charges as eligible", () => {
      inPolk({}, { withEligible: true });

      expect(opportunity.jurisdictionStatus("POLK")).toEqual({
        status: "ELIGIBLE",
      });
    });

    it("dates supervisor review from when the charge was submitted", () => {
      inPolk({
        C1: {
          iconSubmissionStatus: "SUPERVISOR_REVIEW",
          submittedForApproval: { ...log(AUG_31), officerDetails: {} },
        },
      });

      expect(opportunity.jurisdictionStatus("POLK")).toEqual({
        status: "SUPERVISOR_REVIEW",
        date: AUG_31,
      });
    });

    it("dates a sent-back jurisdiction from the revisions request, even beside an eligible charge", () => {
      inPolk(
        {
          C1: {
            iconSubmissionStatus: "REVISIONS_REQUESTED",
            submittedForApproval: { ...log(AUG_31), officerDetails: {} },
            revisionsRequested: log(SEP_1),
          },
        },
        { withEligible: true },
      );

      expect(opportunity.jurisdictionStatus("POLK")).toEqual({
        status: "REVISIONS_REQUESTED",
        date: SEP_1,
      });
    });

    it("leaves out the date when a sent-back charge has none", () => {
      inPolk({ C1: { iconSubmissionStatus: "REVISIONS_REQUESTED" } });

      expect(opportunity.jurisdictionStatus("POLK")).toEqual({
        status: "REVISIONS_REQUESTED",
      });
    });

    it.each(["IN_PROGRESS", "SUCCESS"] as const)(
      "dates %s from when the backend loaded it",
      (iconSubmissionStatus) => {
        inPolk({
          C1: { iconSubmissionStatus, __loadedAt: Timestamp.fromDate(SEP_2) },
        });

        expect(opportunity.jurisdictionStatus("POLK")).toEqual({
          status: iconSubmissionStatus,
          date: SEP_2,
        });
      },
    );

    it("dates a failure from the failed charge, even beside a later acceptance", () => {
      inPolk({
        C1: {
          iconSubmissionStatus: "SUCCESS",
          __loadedAt: Timestamp.fromDate(SEP_2),
        },
        C2: {
          iconSubmissionStatus: "FAILURE",
          errorMessage: "Invalid court case number",
          __loadedAt: Timestamp.fromDate(SEP_1),
        },
      });

      expect(opportunity.jurisdictionStatus("POLK")).toEqual({
        status: "FAILURE",
        date: SEP_1,
        errorMessage: "Invalid court case number",
      });
    });

    it("takes the date and error from the latest of two failed charges", () => {
      inPolk({
        C1: {
          iconSubmissionStatus: "FAILURE",
          errorMessage: "Invalid court case number",
          __loadedAt: Timestamp.fromDate(SEP_2),
        },
        C2: {
          iconSubmissionStatus: "FAILURE",
          errorMessage: "ICON timed out",
          __loadedAt: Timestamp.fromDate(SEP_1),
        },
      });

      expect(opportunity.jurisdictionStatus("POLK")).toEqual({
        status: "FAILURE",
        date: SEP_2,
        errorMessage: "Invalid court case number",
      });
    });
  });

  describe("latest ICON submission", () => {
    const OCT_25 = Timestamp.fromDate(new Date(2026, 9, 25));
    const NOV_5 = Timestamp.fromDate(new Date(2026, 10, 5));

    // Puts each charge in SCOTT, plus any extra charges that have no entry.
    function inScott(
      charges: NonNullable<UsIaEarlyDischargeOpportunityUpdate["charges"]>,
      extraChargeIds: string[] = [],
    ) {
      withCharges(charges);
      const baseCharge =
        usIaEarlyDischargeRecordFixture.formInformation.charges![0];
      opportunity.record = {
        ...usIaEarlyDischargeRecordFixture,
        formInformation: {
          ...usIaEarlyDischargeRecordFixture.formInformation,
          charges: [...Object.keys(charges), ...extraChargeIds].map((id) => ({
            ...baseCharge,
            jurisdiction: "SCOTT",
            chargeExternalId: id,
          })),
        },
      } as UsIaEarlyDischargeOpportunity["record"];
    }

    it("latestIconCharge is the charge ICON answered last, ignoring charges ICON hasn't seen", () => {
      inScott(
        {
          OLD_FAILURE: { iconSubmissionStatus: "FAILURE", __loadedAt: OCT_25 },
          IN_ICON: { iconSubmissionStatus: "IN_PROGRESS", __loadedAt: NOV_5 },
          IN_REVIEW: {
            iconSubmissionStatus: "SUPERVISOR_REVIEW",
            submittedForApproval: {
              by: "officer@example.com",
              date: Timestamp.fromDate(new Date(2026, 10, 10)),
              officerDetails: {},
            },
          },
        },
        ["NEW"],
      );

      expect(opportunity.latestIconCharge("SCOTT")?.chargeExternalId).toBe(
        "IN_ICON",
      );
    });

    it("latestIconCharge breaks a tie by record order", () => {
      inScott({
        FIRST: { iconSubmissionStatus: "FAILURE", __loadedAt: NOV_5 },
        SECOND: { iconSubmissionStatus: "SUCCESS", __loadedAt: NOV_5 },
      });

      expect(opportunity.latestIconCharge("SCOTT")?.chargeExternalId).toBe(
        "FIRST",
      );
    });

    it("latestIconCharge is undefined when nothing went to ICON", () => {
      inScott({ IN_REVIEW: { iconSubmissionStatus: "SUPERVISOR_REVIEW" } }, [
        "NEW",
      ]);

      expect(opportunity.latestIconCharge("SCOTT")).toBeUndefined();
    });

    it("lists the charges sharing the latest charge's status and time", () => {
      inScott({
        OLD_FAILURE: { iconSubmissionStatus: "FAILURE", __loadedAt: OCT_25 },
        ACCEPTED_A: { iconSubmissionStatus: "SUCCESS", __loadedAt: NOV_5 },
        ACCEPTED_B: { iconSubmissionStatus: "SUCCESS", __loadedAt: NOV_5 },
        ACCEPTED_EARLIER: {
          iconSubmissionStatus: "SUCCESS",
          __loadedAt: OCT_25,
        },
      });

      expect(opportunity.latestIconSubmissionChargeIds("SCOTT")).toEqual([
        "ACCEPTED_A",
        "ACCEPTED_B",
      ]);
    });

    it("after a failed charge is resent alone, lists only that charge", () => {
      inScott({
        LEFT_FAILED: { iconSubmissionStatus: "FAILURE", __loadedAt: OCT_25 },
        RESENT: { iconSubmissionStatus: "FAILURE", __loadedAt: NOV_5 },
      });

      expect(opportunity.latestIconSubmissionChargeIds("SCOTT")).toEqual([
        "RESENT",
      ]);
    });

    it("lists nothing when nothing went to ICON", () => {
      inScott({}, ["NEW"]);

      expect(opportunity.latestIconSubmissionChargeIds("SCOTT")).toEqual([]);
    });
  });

  it("puts the report in review when any charge is with the supervisor", () => {
    withCharges({
      C1: { iconSubmissionStatus: "SUCCESS" },
      C2: { iconSubmissionStatus: "SUPERVISOR_REVIEW" },
    });

    expect(opportunity.hasChargesInSupervisorReview).toBe(true);
  });

  it("leaves the report out of review when no charge is with the supervisor", () => {
    withCharges({ C1: { iconSubmissionStatus: "SUCCESS" } });

    expect(opportunity.hasChargesInSupervisorReview).toBe(false);
  });

  it("sends each charge to the supervisor as the current user", async () => {
    withCharges(undefined);
    const updateUsIaEarlyDischargeChargesSentToSupervisor = vi.fn();
    opportunity.rootStore = {
      userStore: { userEmail: "officer@example.com" },
      firestoreStore: { updateUsIaEarlyDischargeChargesSentToSupervisor },
    } as unknown as RootStore;

    await opportunity.submitForSupervisorReview(["C1", "C2"], {});

    expect(
      updateUsIaEarlyDischargeChargesSentToSupervisor,
    ).toHaveBeenCalledWith(
      "officer@example.com",
      opportunity,
      ["C1", "C2"],
      {},
    );
  });

  it("submitForSupervisorReview passes the officer details through", async () => {
    withCharges(undefined);
    const updateUsIaEarlyDischargeChargesSentToSupervisor = vi.fn();
    opportunity.rootStore = {
      userStore: { userEmail: "officer@example.com" },
      firestoreStore: { updateUsIaEarlyDischargeChargesSentToSupervisor },
    } as unknown as RootStore;
    const officerDetails = {
      externalId: "OFFICER1",
      name: "Jane Doe",
      title: "Probation/Parole Officer II",
    };

    await opportunity.submitForSupervisorReview(["C1"], officerDetails);

    expect(
      updateUsIaEarlyDischargeChargesSentToSupervisor,
    ).toHaveBeenCalledWith(
      "officer@example.com",
      opportunity,
      ["C1"],
      officerDetails,
    );
  });

  it("only sends charges that aren't already with the supervisor or ICON", async () => {
    withCharges({
      SENT: { iconSubmissionStatus: "IN_PROGRESS" },
      ACCEPTED: { iconSubmissionStatus: "SUCCESS" },
      IN_REVIEW: { iconSubmissionStatus: "SUPERVISOR_REVIEW" },
      SENT_BACK: { iconSubmissionStatus: "REVISIONS_REQUESTED" },
    });
    const updateUsIaEarlyDischargeChargesSentToSupervisor = vi.fn();
    opportunity.rootStore = {
      userStore: { userEmail: "officer@example.com" },
      firestoreStore: { updateUsIaEarlyDischargeChargesSentToSupervisor },
    } as unknown as RootStore;

    await opportunity.submitForSupervisorReview(
      ["SENT", "ACCEPTED", "IN_REVIEW", "SENT_BACK", "NEW"],
      {},
    );

    expect(
      updateUsIaEarlyDischargeChargesSentToSupervisor,
    ).toHaveBeenCalledWith(
      "officer@example.com",
      opportunity,
      ["SENT_BACK", "NEW"],
      {},
    );
  });
});

describe("creating an opportunity", () => {
  beforeEach(() => {
    rootStore = new RootStore();
    rootStore.workflowsRootStore.opportunityConfigurationStore.mockHydrated();
  });

  // The updates subscription keeps its Firestore listener open while its data
  // has an observer, so nothing should observe it until a view does.
  it("leaves its updates subscription unobserved", () => {
    const client = new Client(usIaEdAndSldEligibleClientRecord, rootStore);
    const opportunity = new UsIaEarlyDischargeOpportunity(
      client,
      usIaEarlyDischargeRecordFixture,
    );

    expect(
      getObserverTree(opportunity.updatesSubscription, "data").observers,
    ).toBeUndefined();
  });
});
