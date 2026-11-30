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

import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  ApplicationIntakeStatus,
  ApplicationStage,
  ApplicationStatus,
  HomePlanInvestigationResult,
  ReleaseDecision,
  TimelineActorRole,
  TimelineEventType,
} from "~@idaho-th/prisma/client";
import { APPLICATION_LAST_UPDATED_STATUS } from "~@idaho-th/shared";
import { DEFAULT_HOUSING_APPLICATION_FORM_VALUES } from "~@idaho-th/shared/fixtures/housingApplication";
import {
  listProviderUsersNeedingDigestPage,
  listStaffNeedingDigestPage,
} from "~@idaho-th/trpc/intercom/intercom.helper";
import {
  createDraftIntakeApplication,
  createDraftIntakeApplicationShell,
  submitDraftIntakeApplication,
} from "~@idaho-th/trpc/routes/draftIntake/draftIntake.service";
import {
  acceptProviderAsHomePlan,
  setManualAddressHomePlan,
} from "~@idaho-th/trpc/routes/homePlan/homePlan.service";
import { getHousingApplicationsByStaff } from "~@idaho-th/trpc/routes/listingApplication/listingApplication.service";
import { duplicateHousingApplication } from "~@idaho-th/trpc/routes/staffApplication/duplicateApplication.service";
import {
  createHousingApplication,
  setApprovalDecision,
} from "~@idaho-th/trpc/routes/staffApplication/staffApplication.service";
import { trackStaffOwnTimelineEvents } from "~@idaho-th/trpc/routes/timeline/timeline.helpers";
import {
  createHousingApplication as createHousingApplicationRow,
  createHousingApplicationTimelineEvent,
  createHousingProviderUser,
  createHousingProviderUserAssignment,
  createStaffHousingApplication,
  createStaffTimelineReadState,
  TEST_PROVIDER_PSEUDONYMIZED_ID,
  TEST_STAFF_PSEUDONYMIZED_ID,
  uniqueId,
} from "~@idaho-th/trpc/test/factories";
import { testPrismaClient } from "~@idaho-th/trpc/test/setup";

import {
  CONDITIONALLY_APPROVED_PROVIDER,
  seedApprovalsStageApplication,
  seedHomePlanApplication,
  TEST_HOME_PLAN_ADDRESS,
} from "../../homePlan/__tests__/homePlan.fixtures";
import {
  seedStaffApplication,
  TEST_APPLICATION_FORM_DATA,
} from "../../staffApplication/__tests__/staffApplication.fixtures";

vi.mock("~@idaho-th/trpc/routes/common/logger", () => ({
  getLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }),
}));

vi.mock("~@idaho-th/trpc/storage/gcs", () => ({
  deleteGcsObject: vi.fn().mockResolvedValue(undefined),
  gcsConfig: { skipDocumentScan: false },
}));

const STAFF_ID = TEST_STAFF_PSEUDONYMIZED_ID;

/** Later than anything the services under test write. */
function soon() {
  return new Date(Date.now() + 60_000);
}

beforeEach(async () => {
  // The digest queries join on the staff row; the suite truncates per test.
  await testPrismaClient.housingStaff.create({
    data: { email: "cm@example.com", pseudonymizedId: STAFF_ID },
  });
});

/** The CM has opened the application's timeline: nothing is unread. */
async function markCaughtUp(applicationId: string) {
  return createStaffTimelineReadState(testPrismaClient, {
    applicationId,
    staffPseudonymizedId: STAFF_ID,
    lastOpenedModalAt: new Date(),
  });
}

function readReadState(applicationId: string) {
  return testPrismaClient.staffTimelineReadState.findUnique({
    where: {
      applicationId_staffPseudonymizedId: {
        applicationId,
        staffPseudonymizedId: STAFF_ID,
      },
    },
  });
}

/**
 * New Updates for one application, on the badge and in the digest. The digest
 * is one email per person, so it can only be attributed to this application
 * when no other application of the CM has New Updates; the helper fails the
 * test rather than let another case decide the digest answer.
 */
async function newUpdatesState(applicationId: string) {
  const { items } = await getHousingApplicationsByStaff(
    testPrismaClient,
    STAFF_ID,
    { pagination: { pageSize: 50 } },
  );
  const hasNewUpdates = (item: (typeof items)[number]) =>
    item.lastUpdatedStatus === APPLICATION_LAST_UPDATED_STATUS.NEW_UPDATES;

  const row = items.find((item) => item.id === applicationId);
  if (!row) {
    throw new Error(`Application ${applicationId} not on the staff dashboard`);
  }
  const otherWithNewUpdates = items
    .filter((item) => item.id !== applicationId && hasNewUpdates(item))
    .map((item) => item.id);
  if (otherWithNewUpdates.length > 0) {
    throw new Error(
      `Other applications have New Updates (${otherWithNewUpdates.join(", ")}), so the digest is not attributable to ${applicationId}`,
    );
  }

  const digestRows = await listStaffNeedingDigestPage(
    testPrismaClient,
    50,
    undefined,
    new Date(),
  );
  return {
    badge: hasNewUpdates(row),
    digest: digestRows.some(
      (digestRow) => digestRow.email === "cm@example.com",
    ),
  };
}

const NO_NEW_UPDATES = { badge: false, digest: false };
const HAS_NEW_UPDATES = { badge: true, digest: true };

/** An event authored by another user, as a provider response would be. */
function addProviderEvent(applicationId: string, createdAt: Date) {
  return createHousingApplicationTimelineEvent(testPrismaClient, {
    applicationId,
    eventType: TimelineEventType.APPLICATION_CREATED,
    actorRole: TimelineActorRole.PROVIDER,
    actorPseudonymizedId: TEST_PROVIDER_PSEUDONYMIZED_ID,
    createdAt,
  });
}

describe("a CM's own SYSTEM timeline events", () => {
  describe("acceptProviderAsHomePlan", () => {
    it("leaves a caught-up CM with no New Updates and out of the digest", async () => {
      const { application, providers } = await seedHomePlanApplication(
        testPrismaClient,
        { providers: [CONDITIONALLY_APPROVED_PROVIDER] },
      );
      await markCaughtUp(application.id);

      await acceptProviderAsHomePlan(testPrismaClient, STAFF_ID, {
        applicationId: application.id,
        providerId: providers[0].id,
      });

      expect(await newUpdatesState(application.id)).toEqual(NO_NEW_UPDATES);
    });

    it("still nudges the winning provider's user", async () => {
      const { application, providers } = await seedHomePlanApplication(
        testPrismaClient,
        { providers: [CONDITIONALLY_APPROVED_PROVIDER] },
      );
      await markCaughtUp(application.id);
      const user = await createHousingProviderUser(testPrismaClient, {
        email: `${uniqueId("provider")}@example.com`,
        digestEnabled: true,
      });
      await createHousingProviderUserAssignment(testPrismaClient, {
        providerUserId: user.id,
        providerId: providers[0].id,
      });

      await acceptProviderAsHomePlan(testPrismaClient, STAFF_ID, {
        applicationId: application.id,
        providerId: providers[0].id,
      });

      const rows = await listProviderUsersNeedingDigestPage(
        testPrismaClient,
        50,
        undefined,
        new Date(),
      );
      expect(rows.map((row) => row.id)).toContain(user.id);
    });

    it("keeps New Updates when another user's event was already unread", async () => {
      const { application, providers } = await seedHomePlanApplication(
        testPrismaClient,
        { providers: [CONDITIONALLY_APPROVED_PROVIDER] },
      );
      const readState = await markCaughtUp(application.id);
      await addProviderEvent(
        application.id,
        new Date((readState.lastOpenedModalAt?.getTime() ?? Date.now()) + 1000),
      );

      await acceptProviderAsHomePlan(testPrismaClient, STAFF_ID, {
        applicationId: application.id,
        providerId: providers[0].id,
      });

      expect(await newUpdatesState(application.id)).toEqual(HAS_NEW_UPDATES);
      const after = await readReadState(application.id);
      expect(after?.lastOpenedModalAt).toEqual(readState.lastOpenedModalAt);
    });

    it("shows New Updates again when another user acts afterwards", async () => {
      const { application, providers } = await seedHomePlanApplication(
        testPrismaClient,
        { providers: [CONDITIONALLY_APPROVED_PROVIDER] },
      );
      await markCaughtUp(application.id);

      await acceptProviderAsHomePlan(testPrismaClient, STAFF_ID, {
        applicationId: application.id,
        providerId: providers[0].id,
      });
      expect(await newUpdatesState(application.id)).toEqual(NO_NEW_UPDATES);

      await addProviderEvent(application.id, soon());

      expect(await newUpdatesState(application.id)).toEqual(HAS_NEW_UPDATES);
    });
  });

  describe("setManualAddressHomePlan", () => {
    it("leaves a caught-up CM with no New Updates", async () => {
      const { application } = await seedHomePlanApplication(testPrismaClient, {
        providers: [CONDITIONALLY_APPROVED_PROVIDER],
      });
      await markCaughtUp(application.id);

      await setManualAddressHomePlan(testPrismaClient, STAFF_ID, {
        applicationId: application.id,
        address: TEST_HOME_PLAN_ADDRESS,
      });

      expect(await newUpdatesState(application.id)).toEqual(NO_NEW_UPDATES);
    });
  });

  describe("setApprovalDecision", () => {
    it("leaves a caught-up CM with no New Updates after an approval (ADVANCE)", async () => {
      const { application } = await seedApprovalsStageApplication(
        testPrismaClient,
        { releaseDecision: ReleaseDecision.GRANTED },
      );
      await markCaughtUp(application.id);

      await setApprovalDecision(testPrismaClient, STAFF_ID, {
        type: "HOME_PLAN_INVESTIGATION",
        applicationId: application.id,
        value: HomePlanInvestigationResult.APPROVED,
      });

      expect(await newUpdatesState(application.id)).toEqual(NO_NEW_UPDATES);
    });

    it("leaves a caught-up CM with no New Updates after a rejection (CASE_CLOSED)", async () => {
      const { application } =
        await seedApprovalsStageApplication(testPrismaClient);
      await markCaughtUp(application.id);

      await setApprovalDecision(testPrismaClient, STAFF_ID, {
        type: "HOME_PLAN_INVESTIGATION",
        applicationId: application.id,
        value: HomePlanInvestigationResult.REJECTED,
      });

      expect(await newUpdatesState(application.id)).toEqual(NO_NEW_UPDATES);
    });

    it("leaves a caught-up CM with no New Updates after a partial save (WAIT)", async () => {
      const { application } =
        await seedApprovalsStageApplication(testPrismaClient);
      await markCaughtUp(application.id);

      await setApprovalDecision(testPrismaClient, STAFF_ID, {
        type: "RELEASE_DECISION",
        applicationId: application.id,
        value: ReleaseDecision.GRANTED,
      });

      expect(await newUpdatesState(application.id)).toEqual(NO_NEW_UPDATES);
    });
  });

  describe("submitDraftIntakeApplication", () => {
    it("leaves a caught-up CM with no New Updates", async () => {
      const application = await createHousingApplicationRow(testPrismaClient, {
        clientName: "",
        formData: {},
        sentToProvidersAt: null,
      });
      await createStaffHousingApplication(testPrismaClient, {
        applicationId: application.id,
        staffPseudonymizedId: STAFF_ID,
        intakeStatus: ApplicationIntakeStatus.DRAFT,
        stage: ApplicationStage.DRAFT,
        subStage: null,
        status: ApplicationStatus.ACTION_NEEDED,
      });
      await markCaughtUp(application.id);

      await submitDraftIntakeApplication(testPrismaClient, STAFF_ID, {
        id: application.id,
        formData: {
          ...DEFAULT_HOUSING_APPLICATION_FORM_VALUES,
          clientFullName: "Jane Doe",
          preferredProviders: [],
        },
      });

      expect(await newUpdatesState(application.id)).toEqual(NO_NEW_UPDATES);
    });
  });

  describe("creating an application", () => {
    it("createHousingApplication: the creator has no New Updates", async () => {
      const application = await createHousingApplication(
        testPrismaClient,
        STAFF_ID,
        { formData: TEST_APPLICATION_FORM_DATA },
      );

      expect(await newUpdatesState(application.id)).toEqual(NO_NEW_UPDATES);
    });

    it("createDraftIntakeApplication: the creator has no New Updates", async () => {
      const applicationId = uniqueId("draft");

      await createDraftIntakeApplication(testPrismaClient, {
        applicationId,
        staffPseudonymizedId: STAFF_ID,
        formData: { clientFullName: "Jane Doe" },
      });

      expect(await newUpdatesState(applicationId)).toEqual(NO_NEW_UPDATES);
    });

    it("createDraftIntakeApplicationShell: the creator has no New Updates", async () => {
      const applicationId = uniqueId("shell");

      await createDraftIntakeApplicationShell(testPrismaClient, {
        applicationId,
        staffPseudonymizedId: STAFF_ID,
        document: {
          bucketName: "bucket",
          objectKey: `applications/staff/${STAFF_ID}/HANDWRITTEN_SOURCE/a.pdf`,
          contentType: "application/pdf",
          fileSizeBytes: 1024,
          fileName: "a.pdf",
        },
      });

      expect(await newUpdatesState(applicationId)).toEqual(NO_NEW_UPDATES);
    });

    it("duplicateHousingApplication: the creator has no New Updates on the new application", async () => {
      const { application } = await seedStaffApplication(testPrismaClient, {
        providerApplicationStages: [ApplicationStage.APPLICATION],
      });
      // The source stays on the dashboard; keep it from deciding the digest.
      await markCaughtUp(application.id);

      const { applicationId } = await duplicateHousingApplication(
        testPrismaClient,
        STAFF_ID,
        { applicationId: application.id },
      );

      expect(applicationId).not.toBe(application.id);
      expect(await newUpdatesState(applicationId)).toEqual(NO_NEW_UPDATES);
    });
  });
});

describe("trackStaffOwnTimelineEvents guards", () => {
  const T0 = new Date("2026-09-01T12:00:00.000Z");
  const at = (seconds: number) => new Date(T0.getTime() + seconds * 1000);

  async function seedCaseReadAt(lastOpenedModalAt: Date) {
    const application = await createHousingApplicationRow(testPrismaClient, {
      clientName: "Jane Doe",
      formData: {},
      sentToProvidersAt: null,
    });
    await createStaffHousingApplication(testPrismaClient, {
      applicationId: application.id,
      staffPseudonymizedId: STAFF_ID,
    });
    await createStaffTimelineReadState(testPrismaClient, {
      applicationId: application.id,
      staffPseudonymizedId: STAFF_ID,
      lastOpenedModalAt,
    });
    return application.id;
  }

  function addSystemEvent(applicationId: string, createdAt: Date) {
    return createHousingApplicationTimelineEvent(testPrismaClient, {
      applicationId,
      eventType: TimelineEventType.STAGE_ADVANCED,
      actorRole: TimelineActorRole.SYSTEM,
      actorPseudonymizedId: null,
      createdAt,
    });
  }

  /** The caught-up check runs here, before the action's events are written. */
  function startAction(applicationId: string) {
    return trackStaffOwnTimelineEvents(
      testPrismaClient,
      applicationId,
      STAFF_ID,
    );
  }

  async function readPointer(applicationId: string) {
    return (await readReadState(applicationId))?.lastOpenedModalAt;
  }

  it("never moves the read pointer backward", async () => {
    const applicationId = await seedCaseReadAt(at(10));
    const action = await startAction(applicationId);
    await addSystemEvent(applicationId, at(5));

    await action.readThroughOwnEvents();

    expect(await readPointer(applicationId)).toEqual(at(10));
  });

  it("does not read past another person's event that landed mid-action", async () => {
    const applicationId = await seedCaseReadAt(T0);
    const action = await startAction(applicationId);
    await addProviderEvent(applicationId, at(1));
    await addSystemEvent(applicationId, at(2));

    await action.readThroughOwnEvents();

    expect(await readPointer(applicationId)).toEqual(T0);
  });

  it("reads through the action's own events but not a later event from someone else", async () => {
    const applicationId = await seedCaseReadAt(T0);
    const action = await startAction(applicationId);
    await addSystemEvent(applicationId, at(1));
    await addProviderEvent(applicationId, at(2));

    await action.readThroughOwnEvents();

    expect(await readPointer(applicationId)).toEqual(at(1));
  });

  it("leaves the pointer alone when something was already unread", async () => {
    const applicationId = await seedCaseReadAt(T0);
    await addProviderEvent(applicationId, at(1));
    const action = await startAction(applicationId);
    await addSystemEvent(applicationId, at(2));

    await action.readThroughOwnEvents();

    expect(await readPointer(applicationId)).toEqual(T0);
  });
});
