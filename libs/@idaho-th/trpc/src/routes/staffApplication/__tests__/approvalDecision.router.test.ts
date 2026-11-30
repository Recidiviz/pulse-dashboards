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
  ApplicationStatus,
  ApplicationSubStage,
  ClosedOutcome,
  HomePlanInvestigationResult,
  ReleaseDecision,
  TimelineEventType,
} from "~@idaho-th/prisma/client";
import {
  CONDITIONALLY_APPROVED_PROVIDER,
  seedApprovalsStageApplication,
  seedHomePlanApplication,
  seedReleaseStageApplication,
} from "~@idaho-th/trpc/routes/homePlan/__tests__/homePlan.fixtures";
import { RELEASE_FLOW_BAD_REQUEST } from "~@idaho-th/trpc/routes/staffApplication/staffApplication.constants";
import { staffCaller } from "~@idaho-th/trpc/test/caller";
import {
  readProviderApplication,
  readStaffApplication,
  readTimelineEvents,
} from "~@idaho-th/trpc/test/reads";
import { testPrismaClient } from "~@idaho-th/trpc/test/setup";

function setReleaseDecision(applicationId: string, value: ReleaseDecision) {
  return staffCaller().housingApplication.setApprovalDecision({
    type: "RELEASE_DECISION",
    applicationId,
    value,
  });
}

function setInvestigation(
  applicationId: string,
  value: HomePlanInvestigationResult,
) {
  return staffCaller().housingApplication.setApprovalDecision({
    type: "HOME_PLAN_INVESTIGATION",
    applicationId,
    value,
  });
}

async function readEventTypes(applicationId: string) {
  const events = await readTimelineEvents(testPrismaClient, applicationId);
  return events.map(({ eventType }) => eventType);
}

describe("setApprovalDecision: release decision", () => {
  it("stores the decision in Application without touching the providers' status", async () => {
    const { application } = await seedHomePlanApplication(testPrismaClient, {
      providers: [{}],
    });

    await expect(
      setReleaseDecision(application.id, ReleaseDecision.GRANTED),
    ).resolves.toEqual({
      applicationId: application.id,
      stage: ApplicationStage.APPLICATION,
    });

    await expect(
      readStaffApplication(testPrismaClient, application.id),
    ).resolves.toMatchObject({
      stage: ApplicationStage.APPLICATION,
      status: ApplicationStatus.WAITING,
      releaseDecision: ReleaseDecision.GRANTED,
      approvalsAt: null,
    });

    const events = await readTimelineEvents(testPrismaClient, application.id);
    expect(events).toEqual([
      expect.objectContaining({
        eventType: TimelineEventType.RELEASE_DECISION_RECORDED,
        cmOnly: true,
        metadata: { decision: ReleaseDecision.GRANTED },
        description: "Release decision recorded: Probation/parole granted",
      }),
    ]);
  });

  it("waits on P&P in Approvals until the investigation is in", async () => {
    const { application } =
      await seedApprovalsStageApplication(testPrismaClient);

    await setReleaseDecision(application.id, ReleaseDecision.NOT_APPLICABLE);

    await expect(
      readStaffApplication(testPrismaClient, application.id),
    ).resolves.toMatchObject({
      stage: ApplicationStage.APPROVALS,
      status: ApplicationStatus.WAITING_ON_PP,
    });
  });

  it("closes the case and every open provider when denied before a home plan", async () => {
    const { application, providerApplications } = await seedHomePlanApplication(
      testPrismaClient,
      {
        providers: [
          {},
          CONDITIONALLY_APPROVED_PROVIDER,
          { subStage: ApplicationSubStage.CONDITIONAL_APPROVAL_REVOKED },
        ],
      },
    );

    await setReleaseDecision(application.id, ReleaseDecision.DENIED);

    const staffApplication = await readStaffApplication(
      testPrismaClient,
      application.id,
    );
    expect(staffApplication).toMatchObject({
      stage: ApplicationStage.CLOSED,
      subStage: ApplicationSubStage.PLAN_REJECTED,
      status: ApplicationStatus.DONE,
      closedOutcome: ClosedOutcome.RELEASE_DENIED,
      releaseDecision: ReleaseDecision.DENIED,
    });
    expect(staffApplication.approvalsAt).toBeInstanceOf(Date);

    const providerSubStages = await Promise.all(
      providerApplications.map(async ({ id }) => {
        const row = await readProviderApplication(testPrismaClient, id);
        return [row.stage, row.subStage];
      }),
    );
    expect(providerSubStages).toEqual([
      [ApplicationStage.CLOSED, ApplicationSubStage.CANCELED],
      [ApplicationStage.CLOSED, ApplicationSubStage.CANCELED],
      [
        ApplicationStage.CLOSED,
        ApplicationSubStage.CONDITIONAL_APPROVAL_REVOKED,
      ],
    ]);

    // No home plan, so no provider is told about a rejected plan.
    await expect(readEventTypes(application.id)).resolves.toEqual([
      TimelineEventType.RELEASE_DECISION_RECORDED,
      TimelineEventType.CASE_CLOSED,
    ]);
  });

  it("lets a denial win over an investigation approved earlier", async () => {
    const { application, providerApplications } =
      await seedApprovalsStageApplication(testPrismaClient, {
        homePlanInvestigation: HomePlanInvestigationResult.APPROVED,
      });

    await expect(
      setReleaseDecision(application.id, ReleaseDecision.DENIED),
    ).resolves.toMatchObject({ stage: ApplicationStage.CLOSED });

    await expect(
      readStaffApplication(testPrismaClient, application.id),
    ).resolves.toMatchObject({ closedOutcome: ClosedOutcome.RELEASE_DENIED });
    await expect(
      readProviderApplication(testPrismaClient, providerApplications[0].id),
    ).resolves.toMatchObject({
      stage: ApplicationStage.CLOSED,
      subStage: ApplicationSubStage.CANCELED,
    });

    // The selected provider learns the plan fell through, never why.
    await expect(readEventTypes(application.id)).resolves.toEqual([
      TimelineEventType.RELEASE_DECISION_RECORDED,
      TimelineEventType.APPROVALS_HOUSING_PLAN_REJECTED,
      TimelineEventType.CASE_CLOSED,
    ]);
  });

  it("lets a saved decision change, recording each change", async () => {
    const { application } =
      await seedApprovalsStageApplication(testPrismaClient);

    await setReleaseDecision(application.id, ReleaseDecision.GRANTED);
    await setReleaseDecision(application.id, ReleaseDecision.NOT_APPLICABLE);

    await expect(
      readStaffApplication(testPrismaClient, application.id),
    ).resolves.toMatchObject({
      stage: ApplicationStage.APPROVALS,
      releaseDecision: ReleaseDecision.NOT_APPLICABLE,
    });
    await expect(readEventTypes(application.id)).resolves.toEqual([
      TimelineEventType.RELEASE_DECISION_RECORDED,
      TimelineEventType.RELEASE_DECISION_RECORDED,
    ]);
  });

  it("records nothing new when the same decision is resent", async () => {
    const { application } =
      await seedApprovalsStageApplication(testPrismaClient);

    await setReleaseDecision(application.id, ReleaseDecision.GRANTED);
    await expect(
      setReleaseDecision(application.id, ReleaseDecision.GRANTED),
    ).resolves.toMatchObject({ stage: ApplicationStage.APPROVALS });

    await expect(readEventTypes(application.id)).resolves.toEqual([
      TimelineEventType.RELEASE_DECISION_RECORDED,
    ]);
  });

  it("treats a retry of the save that closed the case as a no-op", async () => {
    const { application } =
      await seedApprovalsStageApplication(testPrismaClient);

    await setReleaseDecision(application.id, ReleaseDecision.DENIED);
    await expect(
      setReleaseDecision(application.id, ReleaseDecision.DENIED),
    ).resolves.toMatchObject({ stage: ApplicationStage.CLOSED });

    await expect(readEventTypes(application.id)).resolves.toEqual([
      TimelineEventType.RELEASE_DECISION_RECORDED,
      TimelineEventType.APPROVALS_HOUSING_PLAN_REJECTED,
      TimelineEventType.CASE_CLOSED,
    ]);
  });

  // The cohort no longer changes the gate.
  it.each(["Rider", "Termer", "Parole Violator"])(
    "advances a %s case to Release once the investigation is in",
    async (legalCurrentStatus) => {
      const { application, providerApplications } =
        await seedApprovalsStageApplication(testPrismaClient, {
          legalCurrentStatus,
          homePlanInvestigation: HomePlanInvestigationResult.NOT_APPLICABLE,
        });

      await expect(
        setReleaseDecision(application.id, ReleaseDecision.NOT_APPLICABLE),
      ).resolves.toMatchObject({ stage: ApplicationStage.RELEASE });

      const staffApplication = await readStaffApplication(
        testPrismaClient,
        application.id,
      );
      expect(staffApplication.stage).toBe(ApplicationStage.RELEASE);
      expect(staffApplication.approvalsAt).toBeInstanceOf(Date);
      await expect(
        readProviderApplication(testPrismaClient, providerApplications[0].id),
      ).resolves.toMatchObject({ stage: ApplicationStage.RELEASE });
      await expect(readEventTypes(application.id)).resolves.toEqual([
        TimelineEventType.RELEASE_DECISION_RECORDED,
        TimelineEventType.APPROVALS_HOUSING_PLAN_APPROVED,
        TimelineEventType.STAGE_ADVANCED,
      ]);
    },
  );

  it.each([
    ApplicationStage.DRAFT,
    ApplicationStage.RELEASE,
    ApplicationStage.CLOSED,
  ])("rejects a case in %s", async (stage) => {
    const { application } =
      stage === ApplicationStage.RELEASE
        ? await seedReleaseStageApplication(testPrismaClient)
        : await seedHomePlanApplication(testPrismaClient, { stage });

    await expect(
      setReleaseDecision(application.id, ReleaseDecision.DENIED),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: RELEASE_FLOW_BAD_REQUEST.RELEASE_DECISION_STAGE,
    });
  });
});

describe("setApprovalDecision: Rider release decision", () => {
  it("rejects a Rider's release decision until a home plan is selected", async () => {
    const { application } = await seedHomePlanApplication(testPrismaClient, {
      legalCurrentStatus: "Rider",
    });

    await expect(
      setReleaseDecision(application.id, ReleaseDecision.GRANTED),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: RELEASE_FLOW_BAD_REQUEST.RIDER_RELEASE_DECISION_HOME_PLAN,
    });
  });

  it("accepts a Rider's release decision in Approvals with a home plan", async () => {
    const { application } = await seedApprovalsStageApplication(
      testPrismaClient,
      { legalCurrentStatus: "Rider" },
    );

    await expect(
      setReleaseDecision(application.id, ReleaseDecision.GRANTED),
    ).resolves.toMatchObject({ stage: ApplicationStage.APPROVALS });
  });
});

describe("setApprovalDecision: home plan investigation", () => {
  it("stores the investigation and keeps waiting on the deciding body", async () => {
    const { application } =
      await seedApprovalsStageApplication(testPrismaClient);

    await expect(
      setInvestigation(application.id, HomePlanInvestigationResult.APPROVED),
    ).resolves.toMatchObject({ stage: ApplicationStage.APPROVALS });

    await expect(
      readStaffApplication(testPrismaClient, application.id),
    ).resolves.toMatchObject({
      stage: ApplicationStage.APPROVALS,
      status: ApplicationStatus.WAITING_ON_PAROLE_BOARD,
      homePlanInvestigation: HomePlanInvestigationResult.APPROVED,
      approvalsAt: null,
    });

    const events = await readTimelineEvents(testPrismaClient, application.id);
    expect(events).toEqual([
      expect.objectContaining({
        eventType: TimelineEventType.HOME_PLAN_INVESTIGATION_RECORDED,
        cmOnly: true,
        metadata: { decision: HomePlanInvestigationResult.APPROVED },
        description: "Home plan investigation recorded: Home plan approved",
      }),
    ]);
  });

  it("closes the case as housing plan rejected", async () => {
    const { application, providerApplications } =
      await seedApprovalsStageApplication(testPrismaClient, {
        releaseDecision: ReleaseDecision.GRANTED,
      });

    await setInvestigation(
      application.id,
      HomePlanInvestigationResult.REJECTED,
    );

    const staffApplication = await readStaffApplication(
      testPrismaClient,
      application.id,
    );
    expect(staffApplication).toMatchObject({
      stage: ApplicationStage.CLOSED,
      subStage: ApplicationSubStage.PLAN_REJECTED,
      status: ApplicationStatus.DONE,
      closedOutcome: ClosedOutcome.HOUSING_PLAN_REJECTED,
    });
    expect(staffApplication.approvalsAt).toBeInstanceOf(Date);
    await expect(
      readProviderApplication(testPrismaClient, providerApplications[0].id),
    ).resolves.toMatchObject({
      stage: ApplicationStage.CLOSED,
      subStage: ApplicationSubStage.CANCELED,
    });
    await expect(readEventTypes(application.id)).resolves.toEqual([
      TimelineEventType.HOME_PLAN_INVESTIGATION_RECORDED,
      TimelineEventType.APPROVALS_HOUSING_PLAN_REJECTED,
      TimelineEventType.CASE_CLOSED,
    ]);
  });

  it("advances to Release when it clears the stored release decision", async () => {
    const { application } = await seedApprovalsStageApplication(
      testPrismaClient,
      { releaseDecision: ReleaseDecision.GRANTED },
    );

    await expect(
      setInvestigation(application.id, HomePlanInvestigationResult.APPROVED),
    ).resolves.toMatchObject({ stage: ApplicationStage.RELEASE });
  });

  it.each([
    {
      name: "in Application",
      seed: () =>
        seedHomePlanApplication(testPrismaClient, { providers: [{}] }),
    },
    {
      name: "in Approvals without a home plan",
      seed: () =>
        seedHomePlanApplication(testPrismaClient, {
          stage: ApplicationStage.APPROVALS,
        }),
    },
    {
      name: "in Release",
      seed: () => seedReleaseStageApplication(testPrismaClient),
    },
    {
      name: "in Closed",
      seed: () =>
        seedHomePlanApplication(testPrismaClient, {
          stage: ApplicationStage.CLOSED,
          homePlan: {},
          providers: [CONDITIONALLY_APPROVED_PROVIDER],
        }),
    },
  ])("rejects an investigation $name", async ({ seed }) => {
    const { application } = await seed();

    await expect(
      setInvestigation(application.id, HomePlanInvestigationResult.REJECTED),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: RELEASE_FLOW_BAD_REQUEST.HOME_PLAN_INVESTIGATION_STAGE,
    });
    await expect(readEventTypes(application.id)).resolves.toEqual([]);
  });
});

describe("setApprovalDecision: access and input", () => {
  it("does not let another staff member record a decision", async () => {
    const { application } = await seedApprovalsStageApplication(
      testPrismaClient,
      {},
    );
    await testPrismaClient.staffHousingApplication.update({
      where: { applicationId: application.id },
      data: { staffPseudonymizedId: "some-other-staff" },
    });

    await expect(
      setReleaseDecision(application.id, ReleaseDecision.GRANTED),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      setInvestigation(application.id, HomePlanInvestigationResult.APPROVED),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    await expect(
      readStaffApplication(testPrismaClient, application.id),
    ).resolves.toMatchObject({
      releaseDecision: null,
      homePlanInvestigation: null,
    });
  });

  it.each([
    {
      name: "an investigation value as a release decision",
      input: { type: "RELEASE_DECISION", value: "APPROVED" },
    },
    {
      name: "a release value as an investigation",
      input: { type: "HOME_PLAN_INVESTIGATION", value: "GRANTED" },
    },
    {
      name: "an unknown decision type",
      input: { type: "PAROLE_COMMISSION_DECISION", value: "GRANTED" },
    },
    {
      name: "unexpected keys",
      input: {
        type: "RELEASE_DECISION",
        value: "GRANTED",
        stage: ApplicationStage.RELEASE,
      },
    },
  ])("rejects $name", async ({ input }) => {
    const { application } =
      await seedApprovalsStageApplication(testPrismaClient);

    await expect(
      staffCaller().housingApplication.setApprovalDecision(
        // @ts-expect-error -- deliberately outside the input schema
        { applicationId: application.id, ...input },
      ),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(readEventTypes(application.id)).resolves.toEqual([]);
  });
});
