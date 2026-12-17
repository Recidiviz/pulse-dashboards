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

import { captureException, captureMessage } from "@sentry/react";
import { AxiosError, AxiosResponse } from "axios";
import { Timestamp } from "firebase/firestore";
import { configure, getObserverTree } from "mobx";
import timekeeper from "timekeeper";
import { Mock } from "vitest";

import { OPPORTUNITY_STATUS_COLORS } from "../../../../../core/utils/workflowsUtils";
import { RootStore } from "../../../../../RootStore";
import UserStore from "../../../../../RootStore/UserStore";
import { Client } from "../../../../Client";
import { narrativeKey } from "../../../Forms/UsIaEarlyDischargeForm";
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
    opportunity.record = {
      ...usIaEarlyDischargeRecordFixture,
      formInformation: {
        ...usIaEarlyDischargeRecordFixture.formInformation,
        charges: [
          {
            ...usIaEarlyDischargeRecordFixture.formInformation.charges![0],
            chargeExternalId: "C1",
          },
        ],
      },
    } as UsIaEarlyDischargeOpportunity["record"];
    // set up a mock configuration for this opportunity
    // @ts-ignore setting a read-only property that is undefined
    opportunity.type = "usIaEarlyDischarge";
    opportunity.rootStore = {
      userStore: { activeFeatureVariants: {} },
      workflowsRootStore: {
        opportunityConfigurationStore: {
          opportunities: {
            [opportunity.type]: {
              supportsSubmitted: true,
              submittedTabTitle: "Forms Submitted",
            },
          },
        },
      },
    } as unknown as RootStore;
  });

  afterEach(() => {
    vi.resetAllMocks();
    configure({ safeDescriptors: true });
  });

  function useV2Form() {
    opportunity.rootStore = {
      ...opportunity.rootStore,
      userStore: { activeFeatureVariants: { usIaEarlyDischargeV2: {} } },
    } as unknown as RootStore;
  }

  describe("from charge statuses", () => {
    const snoozeRequest = {
      type: "DENIAL",
      ...updateLog,
      isStale: false,
      actionPlan: "",
      denialReasons: ["reason"],
      requestedSnoozeLength: 30,
    } as const;
    // V1 officer actions, as the latest entry in the action history.
    const officerActions = {
      snoozeRequest,
      staleSnoozeRequest: { ...snoozeRequest, isStale: true },
      actionPlanSentBack: {
        ...snoozeRequest,
        actionPlan: "Action Plan",
        denialReasons: [PUBLIC_SAFETY_KEY],
        supervisorResponse: { type: "DENIAL", ...updateLog },
      },
      dischargeRequest: { type: "APPROVAL", ...updateLog, isStale: false },
    } as const;

    // ELIGIBLE gives a record charge with no Firestore entry.
    it.each([
      {
        name: "in review and sent back",
        charges: ["SUPERVISOR_REVIEW", "REVISIONS_REQUESTED"],
        expected: "DISCHARGE_FORM_REVIEW",
      },
      {
        name: "sent back, charges left out",
        charges: ["REVISIONS_REQUESTED", "ELIGIBLE"],
        expected: "DISCHARGE_FORM_REVISION",
      },
      {
        name: "in review, charges left out",
        charges: ["SUPERVISOR_REVIEW", "ELIGIBLE"],
        expected: "DISCHARGE_FORM_REVIEW",
      },
      {
        name: "all sent, one failed",
        charges: ["SUCCESS", "FAILURE"],
        expected: "SUBMITTED",
      },
      {
        name: "one sent, one eligible",
        charges: ["SUCCESS", "ELIGIBLE"],
        expected: "ELIGIBLE_NOW",
      },
      {
        name: "only unknown",
        charges: ["UNKNOWN"],
        expected: "SUBMITTED",
      },
      {
        name: "unknown and eligible",
        charges: ["UNKNOWN", "ELIGIBLE"],
        expected: "ELIGIBLE_NOW",
      },
      {
        name: "a snooze request, charges eligible",
        charges: ["ELIGIBLE"],
        action: "snoozeRequest",
        expected: "SNOOZE_REVIEW",
      },
      {
        name: "a snooze request after a send-back",
        charges: ["REVISIONS_REQUESTED"],
        action: "snoozeRequest",
        expected: "SNOOZE_REVIEW",
      },
      {
        name: "a snooze request after every charge was sent",
        charges: ["SUCCESS"],
        action: "snoozeRequest",
        expected: "SNOOZE_REVIEW",
      },
      {
        name: "a stale snooze request after a send-back",
        charges: ["REVISIONS_REQUESTED"],
        action: "staleSnoozeRequest",
        expected: "DISCHARGE_FORM_REVISION",
      },
      {
        name: "an action plan sent back after every charge was sent",
        charges: ["SUCCESS"],
        action: "actionPlanSentBack",
        expected: "ACTION_PLAN_REVIEW_REVISION",
      },
      {
        name: "a V1 discharge request in review, charges eligible",
        charges: ["ELIGIBLE"],
        action: "dischargeRequest",
        expected: "DISCHARGE_FORM_REVIEW",
      },
      {
        name: "a charge in review, for a V1 user",
        charges: ["SUPERVISOR_REVIEW"],
        v2: false,
        expected: "ELIGIBLE_NOW",
      },
    ] as const)(
      "puts a client with $name in $expected",
      ({ charges, action, v2 = true, expected }) => {
        if (v2) useV2Form();
        Object.defineProperty(opportunity, "sentryTrackingId", {
          value: "pseudo-123",
        });
        const baseCharge =
          usIaEarlyDischargeRecordFixture.formInformation.charges![0];
        opportunity.record = {
          ...usIaEarlyDischargeRecordFixture,
          formInformation: {
            ...usIaEarlyDischargeRecordFixture.formInformation,
            charges: charges.map((_, i) => ({
              ...baseCharge,
              chargeExternalId: `C${i}`,
            })),
          },
        } as UsIaEarlyDischargeOpportunity["record"];
        opportunity.updatesSubscription.data = {
          charges: Object.fromEntries(
            charges
              .map((status, i) => [`C${i}`, status] as const)
              .filter(([, status]) => status !== "ELIGIBLE")
              .map(([id, status]) => [
                id,
                {
                  iconSubmissionStatus: (status === "UNKNOWN"
                    ? "ON_HOLD"
                    : status) as UsIaEarlyDischargeChargeStatus,
                },
              ]),
          ),
          ...(action && { actionHistory: [officerActions[action]] }),
        } as typeof opportunity.updatesSubscription.data;

        expect(opportunity.clientStatus).toBe(expected);
        if (expected === "DISCHARGE_FORM_REVISION") {
          expect(opportunity.tabTitle()).toBe("Revisions Requests");
        }
      },
    );

    describe("with an action plan and a report both sent back", () => {
      const planSentBack = new Date(2026, 11, 2);

      it.each([
        {
          name: "the plan was sent back later",
          reportSentBack: new Date(2026, 11, 1),
          expected: "ACTION_PLAN_REVIEW_REVISION",
        },
        {
          name: "the report was sent back later",
          reportSentBack: new Date(2026, 11, 3),
          expected: "DISCHARGE_FORM_REVISION",
        },
        {
          name: "both were sent back at the same time",
          reportSentBack: planSentBack,
          expected: "DISCHARGE_FORM_REVISION",
        },
        {
          name: "the report's send-back date hasn't loaded",
          reportSentBack: undefined,
          expected: "DISCHARGE_FORM_REVISION",
        },
      ])("gives $expected when $name", ({ reportSentBack, expected }) => {
        useV2Form();
        opportunity.updatesSubscription.data = {
          charges: {
            C1: {
              iconSubmissionStatus: "REVISIONS_REQUESTED",
              ...(reportSentBack && {
                revisionsRequested: {
                  by: "Supervisor",
                  date: Timestamp.fromDate(reportSentBack),
                },
              }),
            },
          },
          actionHistory: [
            {
              ...officerActions.actionPlanSentBack,
              denialReasons: [PUBLIC_SAFETY_KEY],
              supervisorResponse: {
                type: "DENIAL",
                by: "Supervisor",
                date: Timestamp.fromDate(planSentBack),
              },
            },
          ],
        } as typeof opportunity.updatesSubscription.data;

        expect(opportunity.clientStatus).toBe(expected);
      });
    });

    describe("with a report in review and a request", () => {
      it.each([
        {
          viewer: "an approver",
          approver: true,
          request: "a snooze request",
          action: "snoozeRequest",
          expected: "DISCHARGE_FORM_REVIEW",
        },
        {
          viewer: "an approver",
          approver: true,
          request: "a sent-back action plan",
          action: "actionPlanSentBack",
          expected: "DISCHARGE_FORM_REVIEW",
        },
        {
          viewer: "an officer",
          approver: false,
          request: "a snooze request",
          action: "snoozeRequest",
          expected: "SNOOZE_REVIEW",
        },
        {
          viewer: "an officer",
          approver: false,
          request: "a sent-back action plan",
          action: "actionPlanSentBack",
          expected: "ACTION_PLAN_REVIEW_REVISION",
        },
      ] as const)(
        "gives $viewer $expected for $request",
        ({ approver, action, expected }) => {
          opportunity.rootStore = {
            ...opportunity.rootStore,
            userStore: {
              externalId: "STAFF-1",
              activeFeatureVariants: {
                usIaEarlyDischargeV2: {},
                ...(approver && { usIaEarlyDischargeApproval: {} }),
              },
            },
          } as unknown as RootStore;
          const officerAction = officerActions[action];
          opportunity.updatesSubscription.data = {
            charges: { C1: { iconSubmissionStatus: "SUPERVISOR_REVIEW" } },
            actionHistory: [
              {
                ...officerAction,
                denialReasons: [...officerAction.denialReasons],
              },
            ],
          } as typeof opportunity.updatesSubscription.data;

          expect(opportunity.clientStatus).toBe(expected);
        },
      );

      it.each([
        { request: "a snooze request", denialReasons: ["reason"] },
        { request: "an action plan", denialReasons: [PUBLIC_SAFETY_KEY] },
      ])(
        "labels the report for an approver beside $request",
        ({ denialReasons }) => {
          opportunity.rootStore = {
            ...opportunity.rootStore,
            userStore: {
              externalId: "STAFF-1",
              activeFeatureVariants: {
                usIaEarlyDischargeV2: {},
                usIaEarlyDischargeApproval: {},
              },
            },
          } as unknown as RootStore;
          opportunity.updatesSubscription.data = {
            charges: { C1: { iconSubmissionStatus: "SUPERVISOR_REVIEW" } },
            actionHistory: [{ ...snoozeRequest, denialReasons }],
          } as typeof opportunity.updatesSubscription.data;

          expect(opportunity.eligibilityStatusLabel()).toBe(
            "Discharge Form Review",
          );
        },
      );
    });
  });

  it.each([
    {
      name: "a sent-back client",
      chargeStatus: "REVISIONS_REQUESTED",
      label: "Discharge Form Review",
      palette: OPPORTUNITY_STATUS_COLORS.almostEligible,
    },
    {
      name: "a V2 client whose charges all went to ICON",
      chargeStatus: "SUCCESS",
      label: "Forms Submitted",
      palette: OPPORTUNITY_STATUS_COLORS.submitted,
    },
  ] as const)("labels $name $label", ({ chargeStatus, label, palette }) => {
    useV2Form();
    opportunity.updatesSubscription.data = {
      charges: { C1: { iconSubmissionStatus: chargeStatus } },
    } as typeof opportunity.updatesSubscription.data;

    expect(opportunity.eligibleStatusMessage).toBe(label);
    expect(opportunity.customStatusPalette).toBe(palette);
  });

  it("leaves a client marked submitted to the base palette, which shows an overdue submission", () => {
    opportunity.updatesSubscription.data!.submitted = updateLog;

    expect(opportunity.customStatusPalette).toBeUndefined();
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

  it("shows a client marked ineligible as denied, even with charges in review", () => {
    useV2Form();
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

  it("returns ELIGIBLE_NOW for an approval the supervisor denied", () => {
    opportunity.updatesSubscription.data!.actionHistory = [
      {
        type: "APPROVAL",
        supervisorResponse: { type: "DENIAL", ...updateLog },
        isStale: false,
        ...updateLog,
      },
    ];
    expect(opportunity.clientStatus).toBe("ELIGIBLE_NOW");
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

  // Gives the record one POLK charge per entry.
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
    const baseCharge =
      usIaEarlyDischargeRecordFixture.formInformation.charges![0];
    opportunity.record = {
      ...usIaEarlyDischargeRecordFixture,
      formInformation: {
        ...usIaEarlyDischargeRecordFixture.formInformation,
        charges: Object.keys(charges ?? {}).map((chargeExternalId) => ({
          ...baseCharge,
          jurisdiction: "POLK",
          chargeExternalId,
        })),
      },
    } as UsIaEarlyDischargeOpportunity["record"];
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

  const SENT_BACK_DATE = new Date(2026, 11, 14);
  const sentBackLog = {
    by: "supervisor@example.com",
    date: Timestamp.fromDate(SENT_BACK_DATE),
    supervisorDetails: { externalId: "S1", name: "Jo Supervisor" },
    note: "Add restitution.",
  };

  it("chargeStatusDetails gives a sent-back charge its sender's name and note", () => {
    withCharges({
      C1: {
        iconSubmissionStatus: "REVISIONS_REQUESTED",
        revisionsRequested: sentBackLog,
      },
    });

    expect(opportunity.chargeStatusDetails("C1")).toEqual({
      status: "REVISIONS_REQUESTED",
      date: SENT_BACK_DATE,
      revisionsRequestedBy: "Jo Supervisor",
      revisionsRequestedNote: "Add restitution.",
    });
  });

  it("leaves out the sender and note for other statuses", () => {
    const SUBMITTED_DATE = new Date(2026, 11, 15);
    withCharges({
      C1: {
        iconSubmissionStatus: "SUPERVISOR_REVIEW",
        submittedForApproval: {
          by: "officer@example.com",
          date: Timestamp.fromDate(SUBMITTED_DATE),
          officerDetails: {},
        },
        revisionsRequested: sentBackLog,
      },
    });

    expect(opportunity.chargeStatusDetails("C1")).toEqual({
      status: "SUPERVISOR_REVIEW",
      date: SUBMITTED_DATE,
    });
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
      ["SUPERVISOR_REVIEW", "REVISIONS_REQUESTED"],
      ["REVISIONS_REQUESTED", "ELIGIBLE"],
      ["ELIGIBLE", "UNKNOWN"],
      ["UNKNOWN", "FAILURE"],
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
            revisionsRequested: {
              ...log(SEP_1),
              supervisorDetails: { name: "Jo Supervisor" },
              note: "Add restitution.",
            },
          },
        },
        { withEligible: true },
      );

      expect(opportunity.jurisdictionStatus("POLK")).toEqual({
        status: "REVISIONS_REQUESTED",
        date: SEP_1,
        revisionsRequestedBy: "Jo Supervisor",
        revisionsRequestedNote: "Add restitution.",
      });
    });

    it("a sent-back jurisdiction takes the sender and note of its latest sent-back charge", () => {
      const sentBack = (date: Date, name: string, note: string) => ({
        iconSubmissionStatus: "REVISIONS_REQUESTED" as const,
        revisionsRequested: {
          ...log(date),
          supervisorDetails: { name },
          note,
        },
      });
      inPolk({
        C1: sentBack(AUG_31, "Old Supervisor", "Old note."),
        C2: sentBack(SEP_1, "Jo Supervisor", "Add restitution."),
      });

      expect(opportunity.jurisdictionStatus("POLK")).toEqual({
        status: "REVISIONS_REQUESTED",
        date: SEP_1,
        revisionsRequestedBy: "Jo Supervisor",
        revisionsRequestedNote: "Add restitution.",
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

  describe("supervisor review", () => {
    const IN_REVIEW = {
      iconSubmissionStatus: "SUPERVISOR_REVIEW",
    } as const;

    function withRecordCharges(
      charges: NonNullable<UsIaEarlyDischargeOpportunityUpdate["charges"]>,
      recordCharges: Array<[string, string]>,
    ) {
      withCharges(charges);
      const baseCharge =
        usIaEarlyDischargeRecordFixture.formInformation.charges![0];
      opportunity.record = {
        ...usIaEarlyDischargeRecordFixture,
        formInformation: {
          ...usIaEarlyDischargeRecordFixture.formInformation,
          charges: recordCharges.map(([chargeExternalId, jurisdiction]) => ({
            ...baseCharge,
            chargeExternalId,
            jurisdiction,
          })),
        },
      } as UsIaEarlyDischargeOpportunity["record"];
    }

    function asUser({
      canApprove = true,
      externalId = "SUPERVISOR1",
      isImpersonating = false,
    }: {
      canApprove?: boolean;
      externalId?: string;
      isImpersonating?: boolean;
    } = {}) {
      opportunity.rootStore = {
        isImpersonating,
        userStore: {
          externalId,
          activeFeatureVariants: canApprove
            ? { usIaEarlyDischargeApproval: {} }
            : {},
        },
        apiStore: { postExternalRequest: vi.fn() },
        firestoreStore: {
          updateUsIaEarlyDischargeChargesApproved: vi.fn(),
          updateUsIaEarlyDischargeChargesRevisionsRequested: vi.fn(),
        },
      } as unknown as RootStore;
    }

    afterEach(() => {
      vi.unstubAllEnvs();
    });

    describe("chargesInReviewByJurisdiction", () => {
      it("groups the record's charges in review by jurisdiction", () => {
        withRecordCharges(
          {
            C1: IN_REVIEW,
            C2: IN_REVIEW,
            C3: { iconSubmissionStatus: "SUCCESS" },
          },
          [
            ["C1", "POLK"],
            ["C2", "MONROE"],
            ["C3", "POLK"],
            ["C4", "POLK"],
          ],
        );

        const inReview = opportunity.chargesInReviewByJurisdiction;
        expect(
          [...inReview].map(([jurisdiction, charges]) => [
            jurisdiction,
            charges.map((c) => c.chargeExternalId),
          ]),
        ).toEqual([
          ["POLK", ["C1"]],
          ["MONROE", ["C2"]],
        ]);
      });
    });

    describe("reportStatus", () => {
      it("picks by precedence across all the record's charges, eligible when a charge has no entry", () => {
        withRecordCharges(
          {
            C1: { iconSubmissionStatus: "SUCCESS" },
            C2: { iconSubmissionStatus: "REVISIONS_REQUESTED" },
          },
          [
            ["C1", "POLK"],
            ["C2", "POLK"],
            ["C3", "MONROE"],
          ],
        );

        expect(opportunity.reportStatus).toBe("REVISIONS_REQUESTED");
      });

      it("reads the Firestore entries when there are no record charges", () => {
        withCharges({
          C1: { iconSubmissionStatus: "SUCCESS" },
          C2: { iconSubmissionStatus: "FAILURE" },
        });
        opportunity.record = {
          ...usIaEarlyDischargeRecordFixture,
          formInformation: undefined,
        } as unknown as UsIaEarlyDischargeOpportunity["record"];

        expect(opportunity.reportStatus).toBe("FAILURE");
      });

      it("is ELIGIBLE for a record with an empty charge list, even with an in-review entry", () => {
        withRecordCharges({ GONE: IN_REVIEW }, []);

        expect(opportunity.reportStatus).toBe("ELIGIBLE");
      });
    });

    describe("hasChargesInSupervisorReview", () => {
      it("is true when a record charge is in review", () => {
        withRecordCharges(
          { C1: { iconSubmissionStatus: "SUCCESS" }, C2: IN_REVIEW },
          [
            ["C1", "POLK"],
            ["C2", "POLK"],
          ],
        );

        expect(opportunity.hasChargesInSupervisorReview).toBe(true);
      });

      it("doesn't count an in-review entry whose charge left the record", () => {
        withRecordCharges({ C2: IN_REVIEW }, [["C1", "POLK"]]);

        expect(opportunity.hasChargesInSupervisorReview).toBe(false);
      });
    });

    describe("canApproveReport", () => {
      it("is true for an approver while record charges are in review", () => {
        withRecordCharges({ C1: IN_REVIEW }, [["C1", "POLK"]]);
        asUser();

        expect(opportunity.canApproveReport).toBe(true);
      });

      it("is false without the approver permission", () => {
        withRecordCharges({ C1: IN_REVIEW }, [["C1", "POLK"]]);
        asUser({ canApprove: false });

        expect(opportunity.canApproveReport).toBe(false);
      });

      it("is false when only a charge missing from the record is in review", () => {
        withRecordCharges({ GONE: IN_REVIEW }, [["C1", "POLK"]]);
        asUser();

        expect(opportunity.canApproveReport).toBe(false);
      });
    });

    describe("userCanApprove", () => {
      it("is true for a user with the approver permission", () => {
        asUser();

        expect(opportunity.userCanApprove).toBe(true);
      });

      it("is false without the approver permission", () => {
        asUser({ canApprove: false });

        expect(opportunity.userCanApprove).toBe(false);
      });

      it("is false for a Recidiviz user", () => {
        asUser({ externalId: "RECIDIVIZ" });

        expect(opportunity.userCanApprove).toBe(false);
      });

      it("is false when impersonating in production", () => {
        vi.stubEnv("VITE_DEPLOY_ENV", "production");
        asUser({ isImpersonating: true });

        expect(opportunity.userCanApprove).toBe(false);
      });

      it("is true when impersonating outside production", () => {
        vi.stubEnv("VITE_DEPLOY_ENV", "staging");
        asUser({ isImpersonating: true });

        expect(opportunity.userCanApprove).toBe(true);
      });

      it("is false without a supervisor ID", () => {
        asUser({ externalId: "" });

        expect(opportunity.userCanApprove).toBe(false);
      });
    });

    describe("approveAndSubmitToIcon", () => {
      const PERSON_ID = "P1";
      const OFFICER_ID = "OFFICER1";
      const POLK_NARRATIVE = "POLK narrative";
      const MONROE_NARRATIVE = "MONROE narrative";
      const APPROVER = { externalId: "SUPERVISOR1", name: "Jo Smith" };
      function withForm(
        formData: Record<string, string>,
        officerExternalId?: string,
      ) {
        Object.defineProperty(opportunity, "form", {
          value: {
            formData,
            sentSubmission: () => ({
              officerDetails: { externalId: officerExternalId },
            }),
            currentApproverDetails: APPROVER,
          },
        });
      }
      function withPerson() {
        Object.defineProperty(opportunity, "person", {
          value: { externalId: PERSON_ID, stateCode: "US_IA" },
        });
      }

      function requestBodyFor(chargeIds: string[], narrative: string) {
        return {
          personExternalId: PERSON_ID,
          officerExternalId: OFFICER_ID,
          supervisorExternalId: "SUPERVISOR1",
          chargeIds,
          narrative,
        };
      }

      it("sends one request per jurisdiction in review", async () => {
        withRecordCharges(
          {
            C1: IN_REVIEW,
            C2: IN_REVIEW,
            C3: { iconSubmissionStatus: "SUCCESS" },
          },
          [
            ["C1", "POLK"],
            ["C2", "MONROE"],
            ["C3", "POLK"],
            ["C4", "POLK"],
          ],
        );
        asUser();
        withForm(
          {
            [narrativeKey("POLK")]: POLK_NARRATIVE,
            [narrativeKey("MONROE")]: MONROE_NARRATIVE,
          },
          OFFICER_ID,
        );
        withPerson();

        const failedJurisdictions: string[] =
          await opportunity.approveAndSubmitToIcon();

        expect(failedJurisdictions).toBeEmpty();

        const postExternalRequest =
          opportunity.rootStore.apiStore.postExternalRequest;
        expect(postExternalRequest).toHaveBeenCalledTimes(2);
        expect(postExternalRequest).toHaveBeenCalledWith(
          "US_IA",
          "submit_early_discharge_form",
          requestBodyFor(["C1"], POLK_NARRATIVE),
        );
        expect(postExternalRequest).toHaveBeenCalledWith(
          "US_IA",
          "submit_early_discharge_form",
          requestBodyFor(["C2"], MONROE_NARRATIVE),
        );
      });
      it("leaves out jurisdictions with no charges in review", async () => {
        withRecordCharges(
          {
            C1: IN_REVIEW,
            C2: { iconSubmissionStatus: "SUCCESS" },
          },
          [
            ["C1", "POLK"],
            ["C2", "MONROE"],
          ],
        );
        asUser();
        withForm(
          {
            [narrativeKey("POLK")]: POLK_NARRATIVE,
            [narrativeKey("MONROE")]: MONROE_NARRATIVE,
          },
          OFFICER_ID,
        );
        withPerson();

        const failedJurisdictions: string[] =
          await opportunity.approveAndSubmitToIcon();

        expect(failedJurisdictions).toBeEmpty();

        const postExternalRequest =
          opportunity.rootStore.apiStore.postExternalRequest;
        expect(postExternalRequest).toHaveBeenCalledTimes(1);
        expect(postExternalRequest).toHaveBeenCalledWith(
          "US_IA",
          "submit_early_discharge_form",
          requestBodyFor(["C1"], POLK_NARRATIVE),
        );
      });
      it("continues submitting remaining jurisdictions after a failure", async () => {
        withRecordCharges(
          {
            C1: IN_REVIEW,
            C2: IN_REVIEW,
          },
          [
            ["C1", "POLK"],
            ["C2", "MONROE"],
          ],
        );
        asUser();
        withForm(
          {
            [narrativeKey("POLK")]: POLK_NARRATIVE,
            [narrativeKey("MONROE")]: MONROE_NARRATIVE,
          },
          OFFICER_ID,
        );
        withPerson();

        const postExternalRequest: Mock = opportunity.rootStore.apiStore
          .postExternalRequest as Mock;
        postExternalRequest.mockImplementation(
          async (
            _stateCode: string,
            _methodName: string,
            requestBody: Record<string, string>,
          ) => {
            if (requestBody["narrative"] === POLK_NARRATIVE) throw new Error();
          },
        );

        const failedJurisdictions: string[] =
          await opportunity.approveAndSubmitToIcon();

        expect(failedJurisdictions).toEqual(["POLK"]);

        expect(postExternalRequest).toHaveBeenCalledTimes(2);
        expect(postExternalRequest).toHaveBeenCalledWith(
          "US_IA",
          "submit_early_discharge_form",
          requestBodyFor(["C1"], POLK_NARRATIVE),
        );
        expect(postExternalRequest).toHaveBeenCalledWith(
          "US_IA",
          "submit_early_discharge_form",
          requestBodyFor(["C2"], MONROE_NARRATIVE),
        );
      });
      it("doesn't send a jurisdiction with an empty narrative, and reports it as failed", async () => {
        withRecordCharges({ C1: IN_REVIEW, C2: IN_REVIEW }, [
          ["C1", "POLK"],
          ["C2", "MONROE"],
        ]);
        asUser();
        withForm(
          {
            [narrativeKey("POLK")]: "",
            [narrativeKey("MONROE")]: MONROE_NARRATIVE,
          },
          OFFICER_ID,
        );
        withPerson();

        const failedJurisdictions = await opportunity.approveAndSubmitToIcon();

        expect(failedJurisdictions).toEqual(["POLK"]);
        const { postExternalRequest } = opportunity.rootStore.apiStore;
        expect(postExternalRequest).toHaveBeenCalledTimes(1);
        expect(postExternalRequest).toHaveBeenCalledWith(
          "US_IA",
          "submit_early_discharge_form",
          requestBodyFor(["C2"], MONROE_NARRATIVE),
        );
      });

      it("doesn't send a jurisdiction with no officer ID, and reports it as failed", async () => {
        withRecordCharges({ C1: IN_REVIEW }, [["C1", "POLK"]]);
        asUser();
        withForm({ [narrativeKey("POLK")]: POLK_NARRATIVE });
        withPerson();

        const failedJurisdictions = await opportunity.approveAndSubmitToIcon();

        expect(failedJurisdictions).toEqual(["POLK"]);
        expect(
          opportunity.rootStore.apiStore.postExternalRequest,
        ).not.toHaveBeenCalled();
      });

      it("throws without sending when impersonating in production", async () => {
        vi.stubEnv("VITE_DEPLOY_ENV", "production");
        withRecordCharges({ C1: IN_REVIEW }, [["C1", "POLK"]]);
        asUser({ isImpersonating: true });
        withForm({ [narrativeKey("POLK")]: POLK_NARRATIVE }, OFFICER_ID);
        withPerson();

        await expect(opportunity.approveAndSubmitToIcon()).rejects.toThrow();
        expect(
          opportunity.rootStore.apiStore.postExternalRequest,
        ).not.toHaveBeenCalled();
      });

      it("returns no failures when nothing is left in review", async () => {
        withRecordCharges({ C1: { iconSubmissionStatus: "IN_PROGRESS" } }, [
          ["C1", "POLK"],
        ]);
        asUser();
        withForm({ [narrativeKey("POLK")]: POLK_NARRATIVE }, OFFICER_ID);
        withPerson();

        const failedJurisdictions = await opportunity.approveAndSubmitToIcon();

        expect(failedJurisdictions).toBeEmpty();
        expect(
          opportunity.rootStore.apiStore.postExternalRequest,
        ).not.toHaveBeenCalled();
      });

      it("treats a whitespace-only narrative as empty", async () => {
        withRecordCharges({ C1: IN_REVIEW }, [["C1", "POLK"]]);
        asUser();
        withForm({ [narrativeKey("POLK")]: "   " }, OFFICER_ID);
        withPerson();

        const failedJurisdictions = await opportunity.approveAndSubmitToIcon();

        expect(failedJurisdictions).toEqual(["POLK"]);
        expect(
          opportunity.rootStore.apiStore.postExternalRequest,
        ).not.toHaveBeenCalled();
      });

      it("records the approver on a jurisdiction's charges after posting it", async () => {
        withRecordCharges({ C1: IN_REVIEW, C2: IN_REVIEW }, [
          ["C1", "POLK"],
          ["C2", "POLK"],
        ]);
        asUser();
        withForm({ [narrativeKey("POLK")]: POLK_NARRATIVE }, OFFICER_ID);
        withPerson();

        await opportunity.approveAndSubmitToIcon();

        const { updateUsIaEarlyDischargeChargesApproved } =
          opportunity.rootStore.firestoreStore;
        const { postExternalRequest } = opportunity.rootStore.apiStore;
        expect(updateUsIaEarlyDischargeChargesApproved).toHaveBeenCalledWith(
          "user",
          opportunity,
          ["C1", "C2"],
          APPROVER,
        );
        expect(
          vi.mocked(postExternalRequest).mock.invocationCallOrder[0],
        ).toBeLessThan(
          vi.mocked(updateUsIaEarlyDischargeChargesApproved).mock
            .invocationCallOrder[0],
        );
      });

      it("records no approver for a jurisdiction whose post fails", async () => {
        withRecordCharges({ C1: IN_REVIEW }, [["C1", "POLK"]]);
        asUser();
        withForm({ [narrativeKey("POLK")]: POLK_NARRATIVE }, OFFICER_ID);
        withPerson();
        vi.mocked(
          opportunity.rootStore.apiStore.postExternalRequest,
        ).mockRejectedValue(new Error("offline"));

        await opportunity.approveAndSubmitToIcon();

        expect(
          opportunity.rootStore.firestoreStore
            .updateUsIaEarlyDischargeChargesApproved,
        ).not.toHaveBeenCalled();
      });

      it("records no approver for a jurisdiction the backend says was already sent", async () => {
        withRecordCharges({ C1: IN_REVIEW }, [["C1", "POLK"]]);
        asUser();
        withForm({ [narrativeKey("POLK")]: POLK_NARRATIVE }, OFFICER_ID);
        withPerson();
        vi.mocked(
          opportunity.rootStore.apiStore.postExternalRequest,
        ).mockRejectedValue(
          new AxiosError("Conflict", "ERR_BAD_REQUEST", undefined, undefined, {
            status: 409,
          } as AxiosResponse),
        );

        await opportunity.approveAndSubmitToIcon();

        expect(
          opportunity.rootStore.firestoreStore
            .updateUsIaEarlyDischargeChargesApproved,
        ).not.toHaveBeenCalled();
      });

      it("counts a jurisdiction as sent when its approver record fails to save, and reports the failure to Sentry", async () => {
        withRecordCharges({ C1: IN_REVIEW }, [["C1", "POLK"]]);
        asUser();
        withForm({ [narrativeKey("POLK")]: POLK_NARRATIVE }, OFFICER_ID);
        withPerson();
        const error = new Error("write failed");
        vi.mocked(
          opportunity.rootStore.firestoreStore
            .updateUsIaEarlyDischargeChargesApproved,
        ).mockRejectedValue(error);

        const failedJurisdictions = await opportunity.approveAndSubmitToIcon();

        expect(failedJurisdictions).toBeEmpty();
        expect(captureException).toHaveBeenCalledWith(error, {
          extra: expect.objectContaining({ jurisdiction: "POLK" }),
        });
      });

      it("records no approver for a jurisdiction with an empty narrative", async () => {
        withRecordCharges({ C1: IN_REVIEW }, [["C1", "POLK"]]);
        asUser();
        withForm({ [narrativeKey("POLK")]: "" }, OFFICER_ID);
        withPerson();

        await opportunity.approveAndSubmitToIcon();

        expect(
          opportunity.rootStore.firestoreStore
            .updateUsIaEarlyDischargeChargesApproved,
        ).not.toHaveBeenCalled();
      });

      it("reports each failed jurisdiction to Sentry", async () => {
        withRecordCharges({ C1: IN_REVIEW }, [["C1", "POLK"]]);
        asUser();
        withForm({ [narrativeKey("POLK")]: POLK_NARRATIVE }, OFFICER_ID);
        withPerson();
        const error = new Error("offline");
        vi.mocked(
          opportunity.rootStore.apiStore.postExternalRequest,
        ).mockRejectedValue(error);

        await opportunity.approveAndSubmitToIcon();

        expect(captureException).toHaveBeenCalledWith(error, {
          extra: expect.objectContaining({ jurisdiction: "POLK" }),
        });
      });

      it("treats a jurisdiction the backend says was already sent as sent", async () => {
        withRecordCharges({ C1: IN_REVIEW }, [["C1", "POLK"]]);
        asUser();
        withForm({ [narrativeKey("POLK")]: POLK_NARRATIVE }, OFFICER_ID);
        withPerson();
        vi.mocked(
          opportunity.rootStore.apiStore.postExternalRequest,
        ).mockRejectedValue(
          new AxiosError("Conflict", "ERR_BAD_REQUEST", undefined, undefined, {
            status: 409,
          } as AxiosResponse),
        );

        const failedJurisdictions = await opportunity.approveAndSubmitToIcon();

        expect(failedJurisdictions).toBeEmpty();
        expect(captureException).not.toHaveBeenCalled();
      });
    });

    describe("requestRevisions", () => {
      const APPROVER = { externalId: "SUPERVISOR1", name: "Jo Smith" };

      function withForm() {
        Object.defineProperty(opportunity, "form", {
          value: { currentApproverDetails: APPROVER },
        });
      }

      function revisionsWriter() {
        return opportunity.rootStore.firestoreStore
          .updateUsIaEarlyDischargeChargesRevisionsRequested;
      }

      it("sends every record charge in review back with the trimmed note and the approver's details", async () => {
        withRecordCharges({ C1: IN_REVIEW, C2: IN_REVIEW, C3: IN_REVIEW }, [
          ["C1", "POLK"],
          ["C2", "MONROE"],
          ["C3", "POLK"],
          ["C4", "POLK"],
        ]);
        asUser();
        withForm();

        await opportunity.requestRevisions("  Add restitution.  ");

        expect(revisionsWriter()).toHaveBeenCalledOnce();
        expect(revisionsWriter()).toHaveBeenCalledWith(
          opportunity.currentUserEmail,
          opportunity,
          ["C1", "C3", "C2"],
          APPROVER,
          "Add restitution.",
        );
      });

      it("throws and writes nothing when the user can't approve", async () => {
        withRecordCharges({ C1: IN_REVIEW }, [["C1", "POLK"]]);
        asUser({ canApprove: false });
        withForm();

        await expect(
          opportunity.requestRevisions("Add restitution."),
        ).rejects.toThrow();
        expect(revisionsWriter()).not.toHaveBeenCalled();
      });

      it("throws and writes nothing for a note that is empty after trimming", async () => {
        withRecordCharges({ C1: IN_REVIEW }, [["C1", "POLK"]]);
        asUser();
        withForm();

        await expect(opportunity.requestRevisions("   ")).rejects.toThrow();
        expect(revisionsWriter()).not.toHaveBeenCalled();
      });

      it("writes nothing when no record charge is in review", async () => {
        withRecordCharges({ C1: { iconSubmissionStatus: "SUCCESS" } }, [
          ["C1", "POLK"],
          ["C2", "POLK"],
        ]);
        asUser();
        withForm();

        await opportunity.requestRevisions("Add restitution.");

        expect(revisionsWriter()).not.toHaveBeenCalled();
      });

      it("throws and writes nothing without a form", async () => {
        withRecordCharges({ C1: IN_REVIEW }, [["C1", "POLK"]]);
        asUser();

        await expect(
          opportunity.requestRevisions("Add restitution."),
        ).rejects.toThrow();
        expect(revisionsWriter()).not.toHaveBeenCalled();
      });
    });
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
