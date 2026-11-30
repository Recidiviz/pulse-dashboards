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

import { describe, expect, it } from "vitest";

import {
  ApplicationStage,
  HomePlanInvestigationResult,
  HomePlanType,
  ReleaseDecision,
  ReleaseTaskType,
  TaskCompletedByRole,
} from "~@idaho-th/prisma/client";

import {
  mapProviderHomePlanResult,
  mapStaffHomePlanResult,
} from "../homePlan.mapper";

const RELEASE_STAGE_APPROVALS = {
  stage: ApplicationStage.RELEASE,
  releaseDecision: ReleaseDecision.GRANTED,
  homePlanInvestigation: HomePlanInvestigationResult.APPROVED,
  approvalsAt: new Date("2026-06-12T01:00:00.000Z"),
};

describe("home plan mapper release task badges", () => {
  const baseHomePlan = {
    id: "home-plan-1",
    applicationId: "app-1",
    type: HomePlanType.PROVIDER,
    address: null,
    selectedProviderId: "provider-1",
    createdByStaffPseudonymizedId: "staff-1",
    createdAt: new Date("2026-06-12T00:00:00.000Z"),
    updatedAt: new Date("2026-04-20T00:00:00.000Z"),
    selectedProvider: {
      id: "provider-1",
      name: "Hope Housing",
      userAssignments: [
        {
          user: {
            name: "Jane Doe",
            email: "jane.doe@example.com",
            contactPhone: "208-555-0100",
          },
        },
      ],
    },
    selectedProviderApplication: null,
    releaseTasks: [
      {
        id: "task-1",
        taskType: ReleaseTaskType.FUNDING_SECURED,
        completed: true,
        completedAt: new Date("2026-06-12T01:00:00.000Z"),
        completedByRole: TaskCompletedByRole.PROVIDER,
        completedByPseudonymizedId: "provider-1",
        note: null,
        date: null,
      },
    ],
  };

  const homePlan = baseHomePlan;

  it("exposes home plan updatedAt for the Updated at label", () => {
    const result = mapStaffHomePlanResult(
      "app-1",
      ApplicationStage.RELEASE,
      homePlan,
      new Date("2026-06-01T00:00:00.000Z"),
    );

    expect(result.homePlan?.updatedAt).toEqual(
      new Date("2026-04-20T00:00:00.000Z"),
    );
  });

  it("flags provider-completed tasks for staff", () => {
    const result = mapStaffHomePlanResult(
      "app-1",
      ApplicationStage.RELEASE,
      homePlan,
      new Date("2026-06-01T00:00:00.000Z"),
    );

    const signedTask = result.releaseTasks?.tasks.find(
      (task) => task.taskType === ReleaseTaskType.FUNDING_SECURED,
    );

    expect(signedTask?.updatedByOtherParty).toBe(true);
  });

  it("flags provider-completed tasks for the provider viewer", () => {
    const result = mapProviderHomePlanResult(
      "app-1",
      RELEASE_STAGE_APPROVALS,
      homePlan,
    );

    const signedTask = result.releaseTasks?.tasks.find(
      (task) => task.taskType === ReleaseTaskType.FUNDING_SECURED,
    );

    expect(signedTask?.updatedByOtherParty).toBe(false);
  });

  it("gives staff the selected provider's contact", () => {
    const result = mapStaffHomePlanResult(
      "app-1",
      ApplicationStage.RELEASE,
      homePlan,
      new Date("2026-06-01T00:00:00.000Z"),
    );

    expect(result.homePlan?.provider?.contact).toEqual({
      contactName: "Jane Doe",
      email: "jane.doe@example.com",
      contactPhone: "208-555-0100",
    });
  });

  it("withholds the contact from a provider viewer", () => {
    // The selected organization need not be the viewing provider's own.
    const result = mapProviderHomePlanResult(
      "app-1",
      RELEASE_STAGE_APPROVALS,
      homePlan,
    );

    expect(result.homePlan?.provider?.contact).toBeNull();
  });

  it("prefers the accepted location's own phone over the org contact's", () => {
    const result = mapStaffHomePlanResult(
      "app-1",
      ApplicationStage.RELEASE,
      {
        ...homePlan,
        selectedProviderApplication: {
          providerLocation: { contactPhone: "208-555-9999" },
        },
      },
      new Date("2026-06-01T00:00:00.000Z"),
    );

    expect(result.homePlan?.provider?.contact).toEqual({
      contactName: "Jane Doe",
      email: "jane.doe@example.com",
      contactPhone: "208-555-9999",
    });
  });

  it("falls back to the org contact's phone when the location has none", () => {
    const result = mapStaffHomePlanResult(
      "app-1",
      ApplicationStage.RELEASE,
      {
        ...homePlan,
        selectedProviderApplication: {
          providerLocation: { contactPhone: null },
        },
      },
      new Date("2026-06-01T00:00:00.000Z"),
    );

    expect(result.homePlan?.provider?.contact?.contactPhone).toBe(
      "208-555-0100",
    );
  });

  it("reports no contact for a provider with no users", () => {
    const result = mapStaffHomePlanResult(
      "app-1",
      ApplicationStage.RELEASE,
      {
        ...homePlan,
        selectedProvider: { ...homePlan.selectedProvider, userAssignments: [] },
      },
      new Date("2026-06-01T00:00:00.000Z"),
    );

    expect(result.homePlan?.provider?.contact).toBeNull();
  });
});

describe("home plan mapper approvals badges", () => {
  const baseHomePlan = {
    id: "home-plan-1",
    applicationId: "app-1",
    type: HomePlanType.PROVIDER,
    address: null,
    selectedProviderId: "provider-1",
    createdByStaffPseudonymizedId: "staff-1",
    createdAt: new Date("2026-06-12T00:00:00.000Z"),
    updatedAt: new Date("2026-04-20T00:00:00.000Z"),
    selectedProvider: {
      id: "provider-1",
      name: "Hope Housing",
      userAssignments: [],
    },
    selectedProviderApplication: null,
    releaseTasks: [],
  };
  const APPROVALS_AT = new Date("2026-06-12T01:00:00.000Z");
  const R = ReleaseDecision;
  const HPI = HomePlanInvestigationResult;

  it("gives staff no approvals: they read the decisions from the application", () => {
    const result = mapStaffHomePlanResult(
      "app-1",
      ApplicationStage.APPROVALS,
      baseHomePlan,
      new Date("2026-06-01T00:00:00.000Z"),
    );

    expect(result.approvals).toBeNull();
  });

  it.each([
    [ApplicationStage.APPROVALS, null, null, null, "PENDING"],
    [ApplicationStage.APPROVALS, R.GRANTED, null, null, "PENDING"],
    [
      ApplicationStage.RELEASE,
      R.GRANTED,
      HPI.APPROVED,
      APPROVALS_AT,
      "HOUSING_PLAN_APPROVED",
    ],
    [
      ApplicationStage.RELEASE,
      R.NOT_APPLICABLE,
      HPI.NOT_APPLICABLE,
      APPROVALS_AT,
      "HOUSING_PLAN_APPROVED",
    ],
    [
      ApplicationStage.CLOSED,
      null,
      HPI.REJECTED,
      APPROVALS_AT,
      "HOUSING_PLAN_REJECTED",
    ],
    // A denied release is a private close reason; providers see a rejected plan.
    [
      ApplicationStage.CLOSED,
      R.DENIED,
      HPI.APPROVED,
      APPROVALS_AT,
      "HOUSING_PLAN_REJECTED",
    ],
    // A historical case that left Approvals with a decision missing.
    [ApplicationStage.RELEASE, null, HPI.APPROVED, APPROVALS_AT, "PENDING"],
  ] as const)(
    "%s with release %s and HPI %s -> provider badge %s",
    (stage, releaseDecision, homePlanInvestigation, approvalsAt, badge) => {
      const result = mapProviderHomePlanResult(
        "app-1",
        { stage, releaseDecision, homePlanInvestigation, approvalsAt },
        baseHomePlan,
      );

      // Only the badge: neither decision ever reaches a provider.
      expect(result.approvals).toEqual({ badge });
    },
  );
});
