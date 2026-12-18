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

import { TRPCError } from "@trpc/server";
import _ from "lodash";
import { beforeEach, describe, expect, test } from "vitest";

import {
  CaseStatus,
  DomainRiskLevel,
  FrequencyOfUse,
  Gender,
  LevelOfEducation,
  MethodOfUse,
  NeedToBeAddressed,
  ProtectiveFactor,
  SAREventActorType,
  SAREventStaffRole,
  SAREventType,
  SARReportType,
  StateCode,
  SubstanceType,
} from "~@sentencing/prisma/client";
import { appRouter } from "~@sentencing/trpc/router";
import {
  sarEventActor,
  saveInsightSnapshot,
} from "~@sentencing/trpc/routes/sar/sar.helpers";
import { testAndGetSentryReports } from "~@sentencing/trpc/test/common/utils";
import { testPrismaClient } from "~@sentencing/trpc/test/setup";
import {
  fakeDispositions,
  fakeInsightPrismaInput,
  fakeLockedSAR,
  fakeLockedSARDrugHistory,
  fakeLockedSAREmploymentHistory,
  fakeLockedSARPriorTreatmentHistory,
  fakeOffense,
  fakeSAR,
  fakeSARClient,
  fakeSARStaff,
  fakeStaff,
  fakeSupervisor,
} from "~@sentencing/trpc/test/setup/seed";

describe("SAR router", () => {
  // Builds a tRPC caller directly (bypassing HTTP/createContext) with a given
  // staffPseudonymizedId, so tests can exercise both the staff-scoped access
  // paths and the undefined (internal user) case per endpoint. Defaults
  // hasSARRouteAccess to true, and treats a caller without a staff id as a
  // Recidiviz user unless isRecidivizUser says otherwise.
  function makeCallerForStaff(
    staffPseudonymizedId: string | undefined,
    {
      hasSARRouteAccess = true,
      isRecidivizUser = staffPseudonymizedId === undefined,
    }: { hasSARRouteAccess?: boolean; isRecidivizUser?: boolean } = {},
  ) {
    return appRouter.createCaller({
      req: {} as never,
      res: {} as never,
      isAuthorized: true,
      prisma: testPrismaClient,
      staffPseudonymizedId,
      isRecidivizUser,
      hasSARRouteAccess,
    });
  }

  // Creates a staff member in the named district. With
  // directReportExternalId, that staff member is made their direct report.
  async function createStaffInDistrict({
    externalId,
    pseudonymizedId,
    fullName,
    districtName,
    supervisesAll = false,
    directReportExternalId,
  }: {
    externalId: string;
    pseudonymizedId: string;
    fullName: string;
    districtName: string;
    supervisesAll?: boolean;
    directReportExternalId?: string;
  }) {
    const district = await testPrismaClient.district.findFirstOrThrow({
      where: { name: districtName },
    });
    await testPrismaClient.staff.create({
      data: {
        externalId,
        pseudonymizedId,
        fullName,
        stateCode: StateCode.US_ID,
        hasLoggedIn: true,
        supervisesAll,
        district: { connect: { id: district.id } },
      },
    });
    if (directReportExternalId) {
      await testPrismaClient.staff.update({
        where: { externalId: directReportExternalId },
        data: { supervisorId: externalId },
      });
    }
  }

  // Marks the SAR Complete and locks it, so any PO can read it.
  function finishSAR(sarId: string) {
    return testPrismaClient.sentencingAssessmentReport.update({
      where: { id: sarId },
      data: { status: CaseStatus.Complete, lockedAt: new Date("2020-01-01") },
    });
  }

  function findEvents(sarId: string, type: SAREventType) {
    return testPrismaClient.sAREvent.findMany({
      where: { sentencingAssessmentReportId: sarId, type },
    });
  }

  function findSignedEvents(sarId: string) {
    return findEvents(sarId, SAREventType.Signed);
  }

  function findUnlockedEvents(sarId: string) {
    return findEvents(sarId, SAREventType.Unlocked);
  }

  function findDownloadedEvents(sarId: string) {
    return findEvents(sarId, SAREventType.Downloaded);
  }

  // The district supervisor that setUpAssigneesDistrictSupervisor creates.
  const districtSupervisor = {
    externalId: "district-supervisor-ext",
    pseudonymizedId: "district-supervisor-pid",
    fullName: "District Supervisor",
  };

  // Puts fakeStaff (fakeSAR's assignee) in District 1 and creates
  // districtSupervisor over that district.
  async function setUpAssigneesDistrictSupervisor() {
    const district = await testPrismaClient.district.findFirstOrThrow({
      where: { name: "District 1" },
    });

    // Give fakeStaff (the SAR's assignee) a district...
    await testPrismaClient.staff.update({
      where: { externalId: fakeStaff.externalId },
      data: { district: { connect: { id: district.id } } },
    });

    // ...and create a supervisor over that same district with at least one
    // direct report, so `buildSARStaffFilter`'s district-scoping branch applies.
    // District supervisors manage every PO in their district, not just direct
    // reports, so the supervisor need not directly manage fakeStaff.
    await createStaffInDistrict({
      ...districtSupervisor,
      districtName: "District 1",
      directReportExternalId: fakeSARStaff.externalId,
    });
  }

  describe("getSAR", () => {
    test("should return SAR if SAR exists", async () => {
      const returnedSAR = await makeCallerForStaff(
        fakeStaff.pseudonymizedId,
      ).sar.getSAR({
        id: fakeSAR.id,
      });

      expect(returnedSAR).toEqual(
        expect.objectContaining({
          id: fakeSAR.id,
          externalId: fakeSAR.externalId,
          status: fakeSAR.status,
          requestingJudgeName: fakeSAR.requestingJudgeName,
          dateRequested: fakeSAR.dateRequested,
          division: fakeSAR.division,
          address: fakeSAR.address,
          defendantDeclinedToParticipate: false,
          needsToBeAddressed: fakeSAR.needsToBeAddressed,
          otherNeedToBeAddressed: fakeSAR.otherNeedToBeAddressed,
          mitigatingFactors: fakeSAR.mitigatingFactors,
          otherMitigatingFactor: fakeSAR.otherMitigatingFactor,
          levelOfEducation: fakeSAR.levelOfEducation,
          assessmentScore: fakeSAR.assessmentScore,
          assessmentType: fakeSAR.assessmentType,
          assessmentDate: fakeSAR.assessmentDate,
          assessmentAdministeredBy: fakeSAR.assessmentAdministeredBy,
          noORASDomainReason: null,
          ORASDomainsAvailable: true,
          involvesSexCrime: false,
          static99RCompleted: false,
          isVictimImpactOnly: null,
          criminalHistoryLevel: fakeSAR.criminalHistoryLevel,
          ageLevel: fakeSAR.ageLevel,
          educationLevelScore: fakeSAR.educationLevelScore,
          neighborhoodLevel: fakeSAR.neighborhoodLevel,
          substanceAbuseLevel: fakeSAR.substanceAbuseLevel,
          familySocialSupportLevel: fakeSAR.familySocialSupportLevel,
          peerAssociatesLevel: fakeSAR.peerAssociatesLevel,
          criminalBehaviorLevel: fakeSAR.criminalBehaviorLevel,
          defendantStatement: fakeSAR.defendantStatement,
          victimImpactStatement: fakeSAR.victimImpactStatement,
          criminalHistorySummary: fakeSAR.criminalHistorySummary,
          employedAtOffense: fakeSAR.employedAtOffense,
          employmentSummary: fakeSAR.employmentSummary,
          familyAndSocialSupportSummary: fakeSAR.familyAndSocialSupportSummary,
          homePlan: fakeSAR.homePlan,
          housingSummary: fakeSAR.housingSummary,
          drugHistorySummary: fakeSAR.drugHistorySummary,
          priorTreatmentHistorySummary: fakeSAR.priorTreatmentHistorySummary,
          peerAssociatesSummary: fakeSAR.peerAssociatesSummary,
          criminalAttitudesSummary: fakeSAR.criminalAttitudesSummary,
          sexualHistorySummary: null,
          responsivityAndBarriersSummary:
            fakeSAR.responsivityAndBarriersSummary,
          communityStrategyRecommendation:
            fakeSAR.communityStrategyRecommendation,
          institutionalStrategyRecommendation:
            fakeSAR.institutionalStrategyRecommendation,
          responsivityLevel: fakeSAR.responsivityLevel,
          metadata: null,
          mostSevereOffenseName: null,
          client: {
            ..._.pick(fakeSARClient, [
              "fullName",
              "gender",
              "raceOrEthnicity",
              "externalId",
              "birthDate",
              "motherName",
              "fatherName",
              "guardianName",
            ]),
            DOCTreatmentHistories:
              fakeSARClient.DOCTreatmentHistories.create.map(
                ({ programCategory, programName, completedOn }) => ({
                  id: expect.any(String),
                  programCategory,
                  programName,
                  completedOn,
                  createdAt: expect.any(Date),
                }),
              ),
          },
          charges: [],
          drugHistories: [],
          priorTreatmentHistories: [],
          employmentHistories: [],
        }),
      );
    });

    test("should throw error if SAR does not exist", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      await expect(() =>
        caller.sar.getSAR({
          id: "not-a-real-id",
        }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "NOT_FOUND",
          message: "Sentencing Assessment Report with that id was not found",
        }),
      );
    });

    test("an internal user (no staffPseudonymizedId) can read any SAR by id, unrestricted", async () => {
      const caller = makeCallerForStaff(undefined);
      const sar = await caller.sar.getSAR({ id: fakeSAR.id });

      expect(sar.id).toEqual(fakeSAR.id);
    });

    test("an unrelated PO cannot read a SAR they aren't assigned to or supervising", async () => {
      const caller = makeCallerForStaff(fakeSARStaff.pseudonymizedId);

      await expect(() =>
        caller.sar.getSAR({ id: fakeSAR.id }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "NOT_FOUND",
          message: "Sentencing Assessment Report with that id was not found",
        }),
      );
    });

    test("an unrelated PO can read a SAR once it's Complete and locked", async () => {
      await finishSAR(fakeSAR.id);
      const caller = makeCallerForStaff(fakeSARStaff.pseudonymizedId);
      const sar = await caller.sar.getSAR({ id: fakeSAR.id });

      expect(sar.id).toEqual(fakeSAR.id);
    });

    test("an unrelated PO cannot read a locked SAR that isn't Complete", async () => {
      const caller = makeCallerForStaff(fakeSARStaff.pseudonymizedId);

      await expect(() =>
        caller.sar.getSAR({ id: fakeLockedSAR.id }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "NOT_FOUND",
          message: "Sentencing Assessment Report with that id was not found",
        }),
      );
    });

    test("an unrelated PO cannot read a Complete SAR the assignee unlocked", async () => {
      await finishSAR(fakeSAR.id);
      await makeCallerForStaff(fakeStaff.pseudonymizedId).sar.unlockSAR({
        id: fakeSAR.id,
      });
      const caller = makeCallerForStaff(fakeSARStaff.pseudonymizedId);

      await expect(() =>
        caller.sar.getSAR({ id: fakeSAR.id }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "NOT_FOUND",
          message: "Sentencing Assessment Report with that id was not found",
        }),
      );
    });
  });

  describe("getSARInsight", () => {
    // fakeSARClient is MALE, and a LOW risk level is bucket 0, so this insight
    // matches fakeSAR once its offense is set. The seeded FEMALE insight
    // doesn't match. Like the MO insights import, it isn't linked to an
    // Offense, so it can only match on offenseName.
    const matchingInsight = {
      ..._.omit(fakeInsightPrismaInput, "offense"),
      gender: Gender.MALE,
      assessmentScoreBucketStart: 0,
      assessmentScoreBucketEnd: 0,
      dispositionNumRecords: 42,
      avgSentenceLengthYears: 3.5,
      avgPctServed: 55,
      timeServedNumRecords: 10,
    };

    beforeEach(async () => {
      await testPrismaClient.sentencingAssessmentReport.update({
        where: { id: fakeSAR.id },
        data: {
          mostSevereOffenseName: fakeOffense.name,
          assessmentRiskLevel: DomainRiskLevel.LOW,
        },
      });
      await testPrismaClient.insight.create({ data: matchingInsight });
    });

    function getSnapshot() {
      return testPrismaClient.sARInsightSnapshot.findUnique({
        where: { sentencingAssessmentReportId: fakeSAR.id },
        include: { dispositionData: true },
      });
    }

    function lockSAR() {
      return testPrismaClient.sentencingAssessmentReport.update({
        where: { id: fakeSAR.id },
        data: { lockedAt: new Date("2026-01-01") },
      });
    }

    // Changes the live Insight so tests can tell it apart from a snapshot.
    function changeLiveInsight() {
      return testPrismaClient.insight.updateMany({
        where: { gender: Gender.MALE, offenseName: fakeOffense.name },
        data: { dispositionNumRecords: 99 },
      });
    }

    const caller = () => makeCallerForStaff(fakeStaff.pseudonymizedId);

    // Loading an unlocked SAR's insight saves it as the snapshot.
    async function snapshotLiveInsight() {
      await caller().sar.getSARInsight({ sarId: fakeSAR.id });
    }

    test("an unlocked SAR returns the live insight, with no dataAsOf, and saves it as the snapshot", async () => {
      const { insight, dataAsOf } = await caller().sar.getSARInsight({
        sarId: fakeSAR.id,
      });

      expect(insight).toEqual(
        expect.objectContaining({
          gender: Gender.MALE,
          assessmentRiskLevel: DomainRiskLevel.LOW,
          offense: fakeOffense.name,
          dispositionNumRecords: 42,
          avgSentenceLengthYears: 3.5,
          avgPctServed: 55,
          timeServedNumRecords: 10,
        }),
      );
      expect(insight?.dispositionData).toHaveLength(fakeDispositions.length);

      const snapshot = await getSnapshot();
      expect(snapshot).toEqual(
        expect.objectContaining({
          gender: Gender.MALE,
          assessmentRiskLevel: DomainRiskLevel.LOW,
          offenseName: fakeOffense.name,
          dispositionNumRecords: 42,
        }),
      );
      expect(snapshot?.dispositionData).toHaveLength(fakeDispositions.length);
      expect(dataAsOf).toBeNull();
    });

    test("an unlocked SAR replaces its snapshot on every load without duplicating dispositions", async () => {
      await snapshotLiveInsight();
      await changeLiveInsight();

      const { insight } = await caller().sar.getSARInsight({
        sarId: fakeSAR.id,
      });

      expect(insight?.dispositionNumRecords).toEqual(99);
      const snapshot = await getSnapshot();
      expect(snapshot?.dispositionNumRecords).toEqual(99);
      expect(snapshot?.dispositionData).toHaveLength(fakeDispositions.length);
    });

    test("a locked SAR with a snapshot returns the snapshot, not the live insight, with no dataAsOf", async () => {
      await snapshotLiveInsight();
      await lockSAR();
      await changeLiveInsight();

      const { insight, dataAsOf } = await caller().sar.getSARInsight({
        sarId: fakeSAR.id,
      });

      expect(insight?.dispositionNumRecords).toEqual(42);
      expect(insight?.dispositionData).toHaveLength(fakeDispositions.length);
      expect(dataAsOf).toBeNull();
    });

    test("a locked SAR returns its snapshot even after the report's offense or risk level changes", async () => {
      await snapshotLiveInsight();
      await lockSAR();
      await testPrismaClient.sentencingAssessmentReport.update({
        where: { id: fakeSAR.id },
        data: {
          mostSevereOffenseName: "A Different Offense",
          assessmentRiskLevel: DomainRiskLevel.HIGH,
        },
      });

      const { insight } = await caller().sar.getSARInsight({
        sarId: fakeSAR.id,
      });

      expect(insight).toEqual(
        expect.objectContaining({
          gender: Gender.MALE,
          assessmentRiskLevel: DomainRiskLevel.LOW,
          offense: fakeOffense.name,
          dispositionNumRecords: 42,
        }),
      );
    });

    test("a locked SAR without a snapshot returns the live insight, as of today, without saving one", async () => {
      await lockSAR();
      const requestedAt = new Date();

      const { insight, dataAsOf } = await caller().sar.getSARInsight({
        sarId: fakeSAR.id,
      });

      expect(insight?.dispositionNumRecords).toEqual(42);
      expect(dataAsOf?.getTime()).toBeGreaterThanOrEqual(requestedAt.getTime());
      expect(await getSnapshot()).toBeNull();
    });

    test("a locked SAR without a snapshot or an insight returns today as dataAsOf", async () => {
      await testPrismaClient.sentencingAssessmentReport.update({
        where: { id: fakeSAR.id },
        data: { assessmentDate: null },
      });
      await lockSAR();
      const requestedAt = new Date();

      const { insight, dataAsOf } = await caller().sar.getSARInsight({
        sarId: fakeSAR.id,
      });

      expect(insight).toBeUndefined();
      expect(dataAsOf?.getTime()).toBeGreaterThanOrEqual(requestedAt.getTime());
    });

    test("a locked SAR whose snapshot recorded no insight returns no insight and no dataAsOf", async () => {
      await saveInsightSnapshot(testPrismaClient, fakeSAR.id, undefined);
      await lockSAR();

      const { insight, dataAsOf } = await caller().sar.getSARInsight({
        sarId: fakeSAR.id,
      });

      expect(insight).toBeUndefined();
      expect(dataAsOf).toBeNull();
    });

    test("returns undefined when the SAR has no assessment date", async () => {
      await testPrismaClient.sentencingAssessmentReport.update({
        where: { id: fakeSAR.id },
        data: { assessmentDate: null },
      });

      expect(
        (await caller().sar.getSARInsight({ sarId: fakeSAR.id })).insight,
      ).toBeUndefined();
    });

    test("returns undefined when the SAR has no assessment risk level", async () => {
      await testPrismaClient.sentencingAssessmentReport.update({
        where: { id: fakeSAR.id },
        data: { assessmentRiskLevel: null },
      });

      expect(
        (await caller().sar.getSARInsight({ sarId: fakeSAR.id })).insight,
      ).toBeUndefined();
    });

    test("an unrelated PO cannot read the insight of a SAR they aren't assigned to or supervising", async () => {
      await expect(() =>
        makeCallerForStaff(fakeSARStaff.pseudonymizedId).sar.getSARInsight({
          sarId: fakeSAR.id,
        }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "NOT_FOUND",
          message: "Sentencing Assessment Report with that id was not found",
        }),
      );
    });

    // Tasks lets a supervising officer download a client's finished SAR from
    // their profile, so a Complete and locked SAR's insight is readable by any PO.
    test("an unrelated PO can read the insight of a Complete and locked SAR, so they can download it from Tasks", async () => {
      await finishSAR(fakeSAR.id);

      const { insight } = await makeCallerForStaff(
        fakeSARStaff.pseudonymizedId,
      ).sar.getSARInsight({ sarId: fakeSAR.id });

      expect(insight?.dispositionNumRecords).toEqual(42);
    });

    test("an internal user (no staffPseudonymizedId) can read any SAR's insight", async () => {
      const { insight } = await makeCallerForStaff(undefined).sar.getSARInsight(
        {
          sarId: fakeSAR.id,
        },
      );

      expect(insight?.dispositionNumRecords).toEqual(42);
    });

    test("throws NOT_FOUND if the SAR does not exist", async () => {
      await expect(() =>
        caller().sar.getSARInsight({ sarId: "not-a-real-id" }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "NOT_FOUND",
          message: "Sentencing Assessment Report with that id was not found",
        }),
      );
    });
  });

  describe("getSARsForStaff", () => {
    test("returns each SAR's lock state, so the dashboards can tell archived and reopened reports apart", async () => {
      await testPrismaClient.sentencingAssessmentReport.update({
        where: { id: fakeSAR.id },
        data: { isManuallyUnlocked: true },
      });

      const sars = await makeCallerForStaff(
        fakeStaff.pseudonymizedId,
      ).sar.getSARsForStaff({
        staffPseudonymizedId: fakeStaff.pseudonymizedId,
      });

      expect(sars.find((s) => s.id === fakeSAR.id)).toEqual(
        expect.objectContaining({ lockedAt: null, isManuallyUnlocked: true }),
      );
      expect(sars.find((s) => s.id === fakeLockedSAR.id)).toEqual(
        expect.objectContaining({
          lockedAt: expect.any(Date),
          isManuallyUnlocked: false,
        }),
      );
    });

    test("resolves via the caller's own staffPseudonymizedId, ignoring the requested id", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      const sars = await caller.sar.getSARsForStaff({
        staffPseudonymizedId: fakeSARStaff.pseudonymizedId, // ignored -- context id wins
      });

      expect(sars.map((s) => s.id).sort()).toEqual(
        [fakeSAR.id, fakeLockedSAR.id].sort(),
      );
    });

    test("falls back to the requested staffPseudonymizedId when the caller has none (impersonation)", async () => {
      const caller = makeCallerForStaff(undefined);
      const sars = await caller.sar.getSARsForStaff({
        staffPseudonymizedId: fakeStaff.pseudonymizedId,
      });

      expect(sars.map((s) => s.id).sort()).toEqual(
        [fakeSAR.id, fakeLockedSAR.id].sort(),
      );
    });

    test("throws FORBIDDEN when neither the caller nor the request resolves a staff identity", async () => {
      const caller = makeCallerForStaff(undefined);
      await expect(() =>
        caller.sar.getSARsForStaff({ staffPseudonymizedId: "" }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "FORBIDDEN",
          message:
            "A staffPseudonymizedId is required to look up SARs for staff",
        }),
      );
    });
  });

  describe("updateSAR", () => {
    test("should update basic SAR fields", async () => {
      await makeCallerForStaff(fakeStaff.pseudonymizedId).sar.updateSAR({
        id: fakeSAR.id,
        attributes: {
          address: "456 Oak Street",
          defendantStatement: "Updated defendant statement",
          status: CaseStatus.Complete,
          defendantDeclinedToParticipate: true,
        },
      });

      const updatedSAR =
        await testPrismaClient.sentencingAssessmentReport.findUnique({
          where: { id: fakeSAR.id },
        });

      expect(updatedSAR).toMatchObject({
        address: "456 Oak Street",
        defendantStatement: "Updated defendant statement",
        status: CaseStatus.Complete,
        defendantDeclinedToParticipate: true,
      });
    });

    test("should update array fields", async () => {
      await makeCallerForStaff(fakeStaff.pseudonymizedId).sar.updateSAR({
        id: fakeSAR.id,
        attributes: {
          needsToBeAddressed: [
            NeedToBeAddressed.AngerManagement,
            NeedToBeAddressed.HousingOpportunities,
          ],
          mitigatingFactors: [ProtectiveFactor.NoPriorCriminalConvictions],
        },
      });

      const updatedSAR =
        await testPrismaClient.sentencingAssessmentReport.findUnique({
          where: { id: fakeSAR.id },
        });

      expect(updatedSAR?.needsToBeAddressed).toEqual([
        NeedToBeAddressed.AngerManagement,
        NeedToBeAddressed.HousingOpportunities,
      ]);
      expect(updatedSAR?.mitigatingFactors).toEqual([
        ProtectiveFactor.NoPriorCriminalConvictions,
      ]);
    });

    test("should clear nullable fields when set to null", async () => {
      await makeCallerForStaff(fakeStaff.pseudonymizedId).sar.updateSAR({
        id: fakeSAR.id,
        attributes: {
          defendantStatement: null,
          address: null,
        },
      });

      const updatedSAR =
        await testPrismaClient.sentencingAssessmentReport.findUnique({
          where: { id: fakeSAR.id },
        });

      expect(updatedSAR?.defendantStatement).toBeNull();
      expect(updatedSAR?.address).toBeNull();
    });

    test("should update client fields", async () => {
      await makeCallerForStaff(fakeStaff.pseudonymizedId).sar.updateSAR({
        id: fakeSAR.id,
        attributes: {
          motherName: "Jane Doe",
          fatherName: "John Doe",
        },
      });

      const updatedClient = await testPrismaClient.client.findUnique({
        where: { externalId: fakeSARClient.externalId },
      });

      expect(updatedClient).toMatchObject({
        motherName: "Jane Doe",
        fatherName: "John Doe",
      });
    });

    test("should update charges by ID without duplicating", async () => {
      // First, create some charges to update (need to connect offense)
      const charge1 = await testPrismaClient.charge.create({
        data: {
          chargeExternalId: "charge-ext-1",
          sentencingAssessmentReport: {
            connect: { id: fakeSAR.id },
          },
          offense: "offense-name",
        },
      });

      const charge2 = await testPrismaClient.charge.create({
        data: {
          chargeExternalId: "charge-ext-2",
          sentencingAssessmentReport: {
            connect: { id: fakeSAR.id },
          },
          offense: "offense-name",
        },
      });

      const pleaDate = new Date("2024-01-15");
      const sentencingDate = new Date("2024-02-20");

      // Now update them with attorney/plea information
      await makeCallerForStaff(fakeStaff.pseudonymizedId).sar.updateSAR({
        id: fakeSAR.id,
        attributes: {
          charges: [
            {
              id: charge1.id,
              prosecutingAttorney: "Prosecutor Smith",
              defenseAttorney: "Defense Jones",
              pleaAgreement: "Guilty",
              pleaDate,
              sentencingDate,
            },
            {
              id: charge2.id,
              prosecutingAttorney: "Prosecutor Brown",
              defenseAttorney: "Defense White",
              pleaAgreement: "Not Guilty",
              pleaDate: null,
              sentencingDate: null,
            },
          ],
        },
      });

      const updatedCharges = await testPrismaClient.charge.findMany({
        where: { sentencingAssessmentReportId: fakeSAR.id },
        orderBy: { id: "asc" },
      });

      // Should still have exactly 2 charges (no duplicates)
      expect(updatedCharges).toHaveLength(2);
      expect(updatedCharges[0]).toMatchObject({
        id: charge1.id,
        prosecutingAttorney: "Prosecutor Smith",
        defenseAttorney: "Defense Jones",
        pleaAgreement: "Guilty",
        pleaDate,
        sentencingDate,
      });
      expect(updatedCharges[1]).toMatchObject({
        id: charge2.id,
        prosecutingAttorney: "Prosecutor Brown",
        defenseAttorney: "Defense White",
        pleaAgreement: "Not Guilty",
        pleaDate: null,
        sentencingDate: null,
      });
    });

    test("should create drug histories via CRUD mutation", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      await caller.sar.createDrugHistory({
        sarId: fakeSAR.id,
        substance: SubstanceType.Alcohol,
        ageOfRegularUse: 18,
        admitsToCurrentUse: true,
        heaviestUse: FrequencyOfUse.Daily,
        method: MethodOfUse.Oral,
      });

      await caller.sar.createDrugHistory({
        sarId: fakeSAR.id,
        substance: SubstanceType.Marijuana,
        ageOfRegularUse: null,
        admitsToCurrentUse: false,
        heaviestUse: FrequencyOfUse.Weekly,
        method: MethodOfUse.Smoking,
      });

      const histories = await testPrismaClient.drugHistory.findMany({
        where: { sentencingAssessmentReportId: fakeSAR.id },
      });

      expect(histories).toHaveLength(2);
      expect(histories[0]).toMatchObject({
        substance: SubstanceType.Alcohol,
        ageOfRegularUse: 18,
        admitsToCurrentUse: true,
        heaviestUse: FrequencyOfUse.Daily,
        method: MethodOfUse.Oral,
      });
      expect(histories[1]).toMatchObject({
        substance: SubstanceType.Marijuana,
        ageOfRegularUse: null,
        admitsToCurrentUse: false,
        heaviestUse: FrequencyOfUse.Weekly,
        method: MethodOfUse.Smoking,
      });
    });

    test("should delete drug histories via CRUD mutation", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      // First add a drug history
      const created = await caller.sar.createDrugHistory({
        sarId: fakeSAR.id,
        substance: SubstanceType.Alcohol,
      });

      // Verify it exists
      let histories = await testPrismaClient.drugHistory.findMany({
        where: { sentencingAssessmentReportId: fakeSAR.id },
      });
      expect(histories).toHaveLength(1);

      // Delete it
      if (!created) throw new Error("Expected drug history to be created");
      await caller.sar.deleteDrugHistory({
        id: created.id,
      });

      histories = await testPrismaClient.drugHistory.findMany({
        where: { sentencingAssessmentReportId: fakeSAR.id },
      });
      expect(histories).toHaveLength(0);
    });

    test("should update metadata field with typed structure", async () => {
      const metadata = {
        sections: {
          keyConsiderations: {
            areasOfNeed: { skipped: false },
            mitigatingFactors: { skipped: true },
          },
          defendantStatement: {
            skipped: false,
          },
          victimImpactStatement: {
            skipped: false,
          },
          recommendation: {
            skipped: false,
          },
        },
        version: "1.0" as const,
      };

      await makeCallerForStaff(fakeStaff.pseudonymizedId).sar.updateSAR({
        id: fakeSAR.id,
        attributes: {
          metadata,
        },
      });

      const updatedSAR =
        await testPrismaClient.sentencingAssessmentReport.findUnique({
          where: { id: fakeSAR.id },
        });

      expect(updatedSAR?.metadata).toEqual(metadata);
    });

    test("should validate metadata structure and reject invalid statuses", async () => {
      try {
        await makeCallerForStaff(fakeStaff.pseudonymizedId).sar.updateSAR({
          id: fakeSAR.id,
          attributes: {
            // Provide completely wrong type - string instead of object
            // @ts-expect-error Testing wrong type / invalid input
            metadata: "this is not valid metadata",
          },
        });
        // If we get here, test should fail
        expect.fail("Expected mutation to throw validation error");
      } catch (error) {
        // Should throw a validation error
        expect(error).toBeDefined();
      }
    });

    test("should allow undefined metadata (no update)", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      // Set metadata first
      await caller.sar.updateSAR({
        id: fakeSAR.id,
        attributes: {
          metadata: {
            sections: {
              keyConsiderations: {
                areasOfNeed: { skipped: false },
                mitigatingFactors: { skipped: false },
              },
              defendantStatement: { skipped: false },
              victimImpactStatement: { skipped: false },
              recommendation: { skipped: false },
            },
          },
        },
      });

      // Now update without metadata field - should not change it
      await caller.sar.updateSAR({
        id: fakeSAR.id,
        attributes: {
          address: "New Address",
        },
      });

      const updatedSAR =
        await testPrismaClient.sentencingAssessmentReport.findUnique({
          where: { id: fakeSAR.id },
        });

      // Metadata should still be present
      expect(updatedSAR?.metadata).toBeDefined();
      expect(updatedSAR?.address).toBe("New Address");
    });

    test("should update multiple field types in one call", async () => {
      // Create a charge first
      const charge = await testPrismaClient.charge.create({
        data: {
          chargeExternalId: "charge-ext-3",
          sentencingAssessmentReport: {
            connect: { id: fakeSAR.id },
          },
          offense: "offense-name",
        },
      });

      await makeCallerForStaff(fakeStaff.pseudonymizedId).sar.updateSAR({
        id: fakeSAR.id,
        attributes: {
          address: "789 Maple Ave",
          levelOfEducation: LevelOfEducation.BachelorsDegree,
          needsToBeAddressed: [NeedToBeAddressed.Education],
          charges: [{ id: charge.id, pleaAgreement: "Not Guilty" }],
          metadata: {
            sections: {
              keyConsiderations: {
                areasOfNeed: { skipped: false },
                mitigatingFactors: { skipped: false },
              },
              defendantStatement: { skipped: false },
              victimImpactStatement: { skipped: false },
              recommendation: { skipped: false },
            },
          },
        },
      });

      const updatedSAR =
        await testPrismaClient.sentencingAssessmentReport.findUnique({
          where: { id: fakeSAR.id },
          include: {
            client: true,
            charges: true,
          },
        });

      expect(updatedSAR).toMatchObject({
        address: "789 Maple Ave",
        levelOfEducation: LevelOfEducation.BachelorsDegree,
        needsToBeAddressed: [NeedToBeAddressed.Education],
      });
      expect(updatedSAR?.metadata).toMatchObject({
        sections: {
          keyConsiderations: {
            areasOfNeed: { skipped: false },
            mitigatingFactors: { skipped: false },
          },
          defendantStatement: { skipped: false },
          victimImpactStatement: { skipped: false },
          recommendation: { skipped: false },
        },
      });
      expect(updatedSAR?.charges).toHaveLength(1);
      expect(updatedSAR?.charges[0].pleaAgreement).toBe("Not Guilty");
    });

    test("should throw error if SAR does not exist", async () => {
      // A nonexistent id never matches the accessibility check's `where`, so
      // this is FORBIDDEN (no accessible SAR under that id) rather than
      // NOT_FOUND -- the same as any real caller hitting a bad id.
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      await expect(() =>
        caller.sar.updateSAR({
          id: "not-a-real-id",
          attributes: {
            address: "123 Test St",
          },
        }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "FORBIDDEN",
          message:
            "You do not have access to edit this Sentencing Assessment Report",
        }),
      );
    });

    test("tags record_exists on a FORBIDDEN SAR edit", async () => {
      await expect(() =>
        makeCallerForStaff(fakeSARStaff.pseudonymizedId).sar.updateSAR({
          id: fakeSAR.id,
          attributes: { address: "123 Test St" },
        }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "FORBIDDEN",
          message:
            "You do not have access to edit this Sentencing Assessment Report",
        }),
      );

      const [report] = await testAndGetSentryReports();
      expect(report.tags).toMatchObject({ record_exists: true });
    });

    test("should throw error when user attempts to update a locked SAR", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      await expect(() =>
        caller.sar.updateSAR({
          id: fakeLockedSAR.id,
          attributes: {
            address: "123 Test St",
          },
        }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "CONFLICT",
          message:
            "This Sentencing Assessment Report is locked and can't be edited",
        }),
      );
    });

    test("an internal user (no staffPseudonymizedId) can update any unlocked SAR", async () => {
      const caller = makeCallerForStaff(undefined);
      await caller.sar.updateSAR({
        id: fakeSAR.id,
        attributes: { address: "123 Test St" },
      });

      const updatedSAR =
        await testPrismaClient.sentencingAssessmentReport.findUnique({
          where: { id: fakeSAR.id },
        });
      expect(updatedSAR?.address).toBe("123 Test St");
    });

    test("an internal user (no staffPseudonymizedId) cannot update a locked SAR", async () => {
      const caller = makeCallerForStaff(undefined);
      await expect(() =>
        caller.sar.updateSAR({
          id: fakeLockedSAR.id,
          attributes: { address: "123 Test St" },
        }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "CONFLICT",
          message:
            "This Sentencing Assessment Report is locked and can't be edited",
        }),
      );
    });

    // TODO(MO-13066): Drop isReportTypeLocked from this setup, and rename the
    // test, when the column is removed.
    test("should update the report type even when the import locked it", async () => {
      await testPrismaClient.sentencingAssessmentReport.update({
        where: { id: fakeSAR.id },
        data: { reportType: SARReportType.SAR, isReportTypeLocked: true },
      });

      await makeCallerForStaff(fakeStaff.pseudonymizedId).sar.updateSAR({
        id: fakeSAR.id,
        attributes: { reportType: SARReportType.PSR, isVictimImpactOnly: true },
      });

      const updatedSAR =
        await testPrismaClient.sentencingAssessmentReport.findUnique({
          where: { id: fakeSAR.id },
        });
      expect(updatedSAR?.reportType).toBe(SARReportType.PSR);
      expect(updatedSAR?.isVictimImpactOnly).toBe(true);
    });
  });

  function findLockState(sarId: string) {
    return testPrismaClient.sentencingAssessmentReport.findUniqueOrThrow({
      where: { id: sarId },
      select: { lockedAt: true, isManuallyUnlocked: true },
    });
  }

  const lockForbiddenError = new TRPCError({
    code: "FORBIDDEN",
    message:
      "You do not have access to lock or unlock this Sentencing Assessment Report",
  });

  describe("lockSAR", () => {
    test("should lock an unlocked SAR and clear isManuallyUnlocked", async () => {
      await testPrismaClient.sentencingAssessmentReport.update({
        where: { id: fakeSAR.id },
        data: { isManuallyUnlocked: true },
      });

      const returned = await makeCallerForStaff(
        fakeStaff.pseudonymizedId,
      ).sar.lockSAR({ id: fakeSAR.id });

      const saved = await findLockState(fakeSAR.id);
      expect(saved).toEqual({
        lockedAt: expect.any(Date),
        isManuallyUnlocked: false,
      });
      expect(returned).toEqual(saved);
    });

    test("logs a Downloaded event with the assignee's name and no role", async () => {
      await makeCallerForStaff(fakeStaff.pseudonymizedId).sar.lockSAR({
        id: fakeSAR.id,
      });

      expect(await findDownloadedEvents(fakeSAR.id)).toEqual([
        expect.objectContaining({
          actorType: SAREventActorType.Staff,
          staffId: fakeStaff.externalId,
          staffName: fakeStaff.fullName,
          staffRole: null,
        }),
      ]);
    });

    test("should keep the original lockedAt of a SAR that's already locked", async () => {
      const returned = await makeCallerForStaff(
        fakeStaff.pseudonymizedId,
      ).sar.lockSAR({ id: fakeLockedSAR.id });

      expect(returned.lockedAt).toEqual(fakeLockedSAR.lockedAt);
      expect((await findLockState(fakeLockedSAR.id)).lockedAt).toEqual(
        fakeLockedSAR.lockedAt,
      );
    });

    test("still logs a Downloaded event for a SAR that's already locked", async () => {
      await makeCallerForStaff(fakeStaff.pseudonymizedId).sar.lockSAR({
        id: fakeLockedSAR.id,
      });

      expect(await findDownloadedEvents(fakeLockedSAR.id)).toHaveLength(1);
    });

    test("a Recidiviz user can lock any SAR", async () => {
      await makeCallerForStaff(undefined).sar.lockSAR({ id: fakeSAR.id });

      expect((await findLockState(fakeSAR.id)).lockedAt).toEqual(
        expect.any(Date),
      );
      expect(await findDownloadedEvents(fakeSAR.id)).toEqual([
        expect.objectContaining({
          actorType: SAREventActorType.Recidiviz,
          staffId: null,
          staffName: null,
          staffRole: null,
        }),
      ]);
    });

    test("an unrelated PO cannot lock a SAR they can't read", async () => {
      const caller = makeCallerForStaff(fakeSARStaff.pseudonymizedId);

      await expect(() =>
        caller.sar.lockSAR({ id: fakeSAR.id }),
      ).rejects.toThrowError(lockForbiddenError);
      expect((await findLockState(fakeSAR.id)).lockedAt).toBeNull();
      expect(await findDownloadedEvents(fakeSAR.id)).toEqual([]);
    });

    // A Complete and locked SAR is the only kind an unrelated PO can read.
    test("an unrelated PO cannot lock a Complete and locked SAR they can read", async () => {
      await finishSAR(fakeSAR.id);
      const caller = makeCallerForStaff(fakeSARStaff.pseudonymizedId);

      await expect(() =>
        caller.sar.lockSAR({ id: fakeSAR.id }),
      ).rejects.toThrowError(lockForbiddenError);
    });

    test("the assignee's district supervisor can lock and unlock a SAR", async () => {
      await setUpAssigneesDistrictSupervisor();
      const caller = makeCallerForStaff(districtSupervisor.pseudonymizedId);

      await caller.sar.lockSAR({ id: fakeSAR.id });
      expect((await findLockState(fakeSAR.id)).lockedAt).toEqual(
        expect.any(Date),
      );
      expect(await findDownloadedEvents(fakeSAR.id)).toEqual([
        expect.objectContaining({ staffId: districtSupervisor.externalId }),
      ]);

      await caller.sar.unlockSAR({ id: fakeSAR.id });
      expect(await findLockState(fakeSAR.id)).toEqual({
        lockedAt: null,
        isManuallyUnlocked: true,
      });
      expect(await findUnlockedEvents(fakeSAR.id)).toEqual([
        expect.objectContaining({
          actorType: SAREventActorType.Staff,
          staffId: districtSupervisor.externalId,
          staffName: districtSupervisor.fullName,
          staffRole: null,
        }),
      ]);
    });

    test("the assignee cannot lock a SAR without SAR access", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId, {
        hasSARRouteAccess: false,
      });

      await expect(() =>
        caller.sar.lockSAR({ id: fakeSAR.id }),
      ).rejects.toThrowError(lockForbiddenError);
      expect((await findLockState(fakeSAR.id)).lockedAt).toBeNull();
      expect(await findDownloadedEvents(fakeSAR.id)).toEqual([]);
    });

    test("a caller without a staff id who isn't a Recidiviz user cannot lock a SAR", async () => {
      const caller = makeCallerForStaff(undefined, { isRecidivizUser: false });

      await expect(() =>
        caller.sar.lockSAR({ id: fakeSAR.id }),
      ).rejects.toThrowError(lockForbiddenError);
      expect((await findLockState(fakeSAR.id)).lockedAt).toBeNull();
      expect(await findDownloadedEvents(fakeSAR.id)).toEqual([]);
    });
  });

  describe("unlockSAR", () => {
    test("should unlock a locked SAR and set isManuallyUnlocked", async () => {
      const returned = await makeCallerForStaff(
        fakeStaff.pseudonymizedId,
      ).sar.unlockSAR({ id: fakeLockedSAR.id });

      const saved = await findLockState(fakeLockedSAR.id);
      expect(saved).toEqual({ lockedAt: null, isManuallyUnlocked: true });
      expect(returned).toEqual(saved);
    });

    test("logs an Unlocked event with the assignee's name and no role", async () => {
      await makeCallerForStaff(fakeStaff.pseudonymizedId).sar.unlockSAR({
        id: fakeLockedSAR.id,
      });

      expect(await findUnlockedEvents(fakeLockedSAR.id)).toEqual([
        expect.objectContaining({
          actorType: SAREventActorType.Staff,
          staffId: fakeStaff.externalId,
          staffName: fakeStaff.fullName,
          staffRole: null,
        }),
      ]);
    });

    test("logs an Unlocked event for each unlock of a SAR locked again in between", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);

      await caller.sar.unlockSAR({ id: fakeLockedSAR.id });
      await caller.sar.lockSAR({ id: fakeLockedSAR.id });
      await caller.sar.unlockSAR({ id: fakeLockedSAR.id });

      expect(await findUnlockedEvents(fakeLockedSAR.id)).toHaveLength(2);
    });

    test("should not set isManuallyUnlocked or log an event on a SAR that isn't locked", async () => {
      const returned = await makeCallerForStaff(
        fakeStaff.pseudonymizedId,
      ).sar.unlockSAR({ id: fakeSAR.id });

      expect(returned).toEqual({ lockedAt: null, isManuallyUnlocked: false });
      expect(await findUnlockedEvents(fakeSAR.id)).toEqual([]);
    });

    test("a Recidiviz user can unlock any SAR", async () => {
      await makeCallerForStaff(undefined).sar.unlockSAR({
        id: fakeLockedSAR.id,
      });

      expect((await findLockState(fakeLockedSAR.id)).lockedAt).toBeNull();
      expect(await findUnlockedEvents(fakeLockedSAR.id)).toEqual([
        expect.objectContaining({
          actorType: SAREventActorType.Recidiviz,
          staffId: null,
          staffName: null,
          staffRole: null,
        }),
      ]);
    });

    // Any PO can read a Complete and locked SAR, so they can download it, but only its
    // assignee and their supervisor can unlock it.
    test.each([
      ["a locked SAR they can't read", CaseStatus.InProgress],
      ["a Complete and locked SAR they can read", CaseStatus.Complete],
    ])("an unrelated PO cannot unlock %s", async (_, status) => {
      await testPrismaClient.sentencingAssessmentReport.update({
        where: { id: fakeLockedSAR.id },
        data: { status },
      });
      const caller = makeCallerForStaff(fakeSARStaff.pseudonymizedId);

      await expect(() =>
        caller.sar.unlockSAR({ id: fakeLockedSAR.id }),
      ).rejects.toThrowError(lockForbiddenError);
      expect((await findLockState(fakeLockedSAR.id)).lockedAt).toEqual(
        fakeLockedSAR.lockedAt,
      );
      expect(await findUnlockedEvents(fakeLockedSAR.id)).toEqual([]);
    });

    test("the assignee cannot unlock a SAR without SAR access", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId, {
        hasSARRouteAccess: false,
      });

      await expect(() =>
        caller.sar.unlockSAR({ id: fakeLockedSAR.id }),
      ).rejects.toThrowError(lockForbiddenError);
      expect((await findLockState(fakeLockedSAR.id)).lockedAt).toEqual(
        fakeLockedSAR.lockedAt,
      );
      expect(await findUnlockedEvents(fakeLockedSAR.id)).toEqual([]);
    });

    test("a caller without a staff id who isn't a Recidiviz user cannot unlock a SAR", async () => {
      const caller = makeCallerForStaff(undefined, { isRecidivizUser: false });

      await expect(() =>
        caller.sar.unlockSAR({ id: fakeLockedSAR.id }),
      ).rejects.toThrowError(lockForbiddenError);
      expect((await findLockState(fakeLockedSAR.id)).lockedAt).toEqual(
        fakeLockedSAR.lockedAt,
      );
      expect(await findUnlockedEvents(fakeLockedSAR.id)).toEqual([]);
    });
  });

  describe("employment history CRUD", () => {
    test("tags record_exists=true when the record exists but the caller can't access it", async () => {
      const record = await testPrismaClient.employmentHistory.create({
        data: {
          sentencingAssessmentReportId: fakeSAR.id,
          employerName: "Acme",
        },
      });

      await expect(() =>
        makeCallerForStaff(
          fakeSARStaff.pseudonymizedId,
        ).sar.deleteEmploymentHistory({ id: record.id }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "FORBIDDEN",
          message:
            "You do not have access to edit this employment history record",
        }),
      );

      const [report] = await testAndGetSentryReports();
      expect(report.tags).toMatchObject({ record_exists: true });
    });

    test("tags record_exists=false when the record doesn't exist", async () => {
      await expect(() =>
        makeCallerForStaff(
          fakeStaff.pseudonymizedId,
        ).sar.deleteEmploymentHistory({ id: "not-a-real-id" }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "FORBIDDEN",
          message:
            "You do not have access to edit this employment history record",
        }),
      );

      const [report] = await testAndGetSentryReports();
      expect(report.tags).toMatchObject({ record_exists: false });
    });

    test("should create an employment history record linked to the SAR", async () => {
      const startDate = new Date("2020-03-01");
      const endDate = new Date("2023-06-30");

      await makeCallerForStaff(
        fakeStaff.pseudonymizedId,
      ).sar.createEmploymentHistory({
        sarId: fakeSAR.id,
        employerName: "Acme Corp",
        startDate,
        endDate,
        verifiedByReportAuthor: true,
      });

      const histories = await testPrismaClient.employmentHistory.findMany({
        where: { sentencingAssessmentReportId: fakeSAR.id },
      });

      expect(histories).toHaveLength(1);
      expect(histories[0]).toMatchObject({
        employerName: "Acme Corp",
        startDate,
        endDate,
        verifiedByReportAuthor: true,
        importedFromDOC: false,
      });
    });

    test("should update an employment history record", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      const created = await caller.sar.createEmploymentHistory({
        sarId: fakeSAR.id,
        employerName: "Old Employer",
      });

      if (!created)
        throw new Error("Expected employment history to be created");

      await caller.sar.updateEmploymentHistory({
        id: created.id,
        employerName: "New Employer",
        verifiedByReportAuthor: false,
      });

      const updated = await testPrismaClient.employmentHistory.findUnique({
        where: { id: created.id },
      });

      expect(updated).toMatchObject({
        employerName: "New Employer",
        verifiedByReportAuthor: false,
      });
    });

    test("should throw when user attempts to create an employment history record on a locked report", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      await expect(() =>
        caller.sar.createEmploymentHistory({
          sarId: fakeLockedSAR.id,
          employerName: "Old Employer",
        }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "CONFLICT",
          message:
            "This Sentencing Assessment Report is locked and can't be edited",
        }),
      );
    });

    test("should throw when user attempts to delete an employment history record on a locked report", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      await expect(() =>
        caller.sar.deleteEmploymentHistory({
          id: fakeLockedSAREmploymentHistory.id,
        }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "CONFLICT",
          message:
            "This Sentencing Assessment Report is locked and can't be edited",
        }),
      );
    });

    test("should throw when user attempts to update an employment history record on a locked report", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      await expect(() =>
        caller.sar.updateEmploymentHistory({
          id: fakeLockedSAREmploymentHistory.id,
          employerName: "foobar",
        }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "CONFLICT",
          message:
            "This Sentencing Assessment Report is locked and can't be edited",
        }),
      );
    });

    test("an internal user (no staffPseudonymizedId) cannot update an employment history record on a locked report", async () => {
      const caller = makeCallerForStaff(undefined);
      await expect(() =>
        caller.sar.updateEmploymentHistory({
          id: fakeLockedSAREmploymentHistory.id,
          employerName: "foobar",
        }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "CONFLICT",
          message:
            "This Sentencing Assessment Report is locked and can't be edited",
        }),
      );
    });

    test("an internal user (no staffPseudonymizedId) cannot create an employment history record on a locked report", async () => {
      const caller = makeCallerForStaff(undefined);
      await expect(() =>
        caller.sar.createEmploymentHistory({
          sarId: fakeLockedSAR.id,
          employerName: "foobar",
        }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "CONFLICT",
          message:
            "This Sentencing Assessment Report is locked and can't be edited",
        }),
      );
    });

    test("an internal user (no staffPseudonymizedId) cannot delete an employment history record on a locked report", async () => {
      const caller = makeCallerForStaff(undefined);
      await expect(() =>
        caller.sar.deleteEmploymentHistory({
          id: fakeLockedSAREmploymentHistory.id,
        }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "CONFLICT",
          message:
            "This Sentencing Assessment Report is locked and can't be edited",
        }),
      );
    });

    test("an internal user (no staffPseudonymizedId) can create an employment history record on an unlocked report", async () => {
      await makeCallerForStaff(undefined).sar.createEmploymentHistory({
        sarId: fakeSAR.id,
        employerName: "Acme Corp",
      });

      const histories = await testPrismaClient.employmentHistory.findMany({
        where: { sentencingAssessmentReportId: fakeSAR.id },
      });
      expect(histories).toHaveLength(1);
    });

    test("should delete an employment history record", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      const created = await caller.sar.createEmploymentHistory({
        sarId: fakeSAR.id,
        employerName: "Temp Employer",
      });

      if (!created)
        throw new Error("Expected employment history to be created");

      let histories = await testPrismaClient.employmentHistory.findMany({
        where: { sentencingAssessmentReportId: fakeSAR.id },
      });
      expect(histories).toHaveLength(1);

      await caller.sar.deleteEmploymentHistory({
        id: created.id,
      });

      histories = await testPrismaClient.employmentHistory.findMany({
        where: { sentencingAssessmentReportId: fakeSAR.id },
      });
      expect(histories).toHaveLength(0);
    });

    test("creating an employment history record marks the SAR as manually updated", async () => {
      await makeCallerForStaff(
        fakeStaff.pseudonymizedId,
      ).sar.createEmploymentHistory({
        sarId: fakeSAR.id,
        employerName: "Acme Corp",
      });

      const sar = await testPrismaClient.sentencingAssessmentReport.findUnique({
        where: { id: fakeSAR.id },
      });
      expect(sar?.hasManuallyUpdatedEmploymentHistory).toBe(true);
    });

    test("updating an employment history record marks the SAR as manually updated", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      const created = await caller.sar.createEmploymentHistory({
        sarId: fakeSAR.id,
        employerName: "Old Employer",
      });
      if (!created)
        throw new Error("Expected employment history to be created");

      await testPrismaClient.sentencingAssessmentReport.update({
        where: { id: fakeSAR.id },
        data: { hasManuallyUpdatedEmploymentHistory: false },
      });

      await caller.sar.updateEmploymentHistory({
        id: created.id,
        employerName: "New Employer",
      });

      const sar = await testPrismaClient.sentencingAssessmentReport.findUnique({
        where: { id: fakeSAR.id },
      });
      expect(sar?.hasManuallyUpdatedEmploymentHistory).toBe(true);
    });

    test("deleting an employment history record marks the SAR as manually updated", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      const created = await caller.sar.createEmploymentHistory({
        sarId: fakeSAR.id,
        employerName: "Temp Employer",
      });
      if (!created)
        throw new Error("Expected employment history to be created");

      await testPrismaClient.sentencingAssessmentReport.update({
        where: { id: fakeSAR.id },
        data: { hasManuallyUpdatedEmploymentHistory: false },
      });

      await caller.sar.deleteEmploymentHistory({
        id: created.id,
      });

      const sar = await testPrismaClient.sentencingAssessmentReport.findUnique({
        where: { id: fakeSAR.id },
      });
      expect(sar?.hasManuallyUpdatedEmploymentHistory).toBe(true);
    });

    test("should include all employment records (imported and manual) in getSAR response", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      // Create a manual record
      await caller.sar.createEmploymentHistory({
        sarId: fakeSAR.id,
        employerName: "Manual Entry",
      });

      // Create an imported record directly via Prisma (bypassing the CRUD endpoint)
      await testPrismaClient.employmentHistory.create({
        data: {
          sentencingAssessmentReportId: fakeSAR.id,
          employerName: "DOC Import",
          importedFromDOC: true,
        },
      });

      const sar = await caller.sar.getSAR({ id: fakeSAR.id });

      expect(sar.employmentHistories).toHaveLength(2);
      expect(sar.employmentHistories).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            employerName: "Manual Entry",
            importedFromDOC: false,
          }),
          expect.objectContaining({
            employerName: "DOC Import",
            importedFromDOC: true,
          }),
        ]),
      );
    });
  });

  describe("substance use history on a locked report", () => {
    test("an internal user (no staffPseudonymizedId) cannot create a substance use history record on a locked report", async () => {
      const caller = makeCallerForStaff(undefined);
      await expect(() =>
        caller.sar.createDrugHistory({
          sarId: fakeLockedSAR.id,
          substance: SubstanceType.Marijuana,
        }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "CONFLICT",
          message:
            "This Sentencing Assessment Report is locked and can't be edited",
        }),
      );
    });

    test("an internal user (no staffPseudonymizedId) cannot delete a substance use history record on a locked report", async () => {
      const caller = makeCallerForStaff(undefined);
      await expect(() =>
        caller.sar.deleteDrugHistory({ id: fakeLockedSARDrugHistory.id }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "CONFLICT",
          message:
            "This Sentencing Assessment Report is locked and can't be edited",
        }),
      );
    });

    test("should throw when user attempts to create a substance use history record on a locked report", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      await expect(() =>
        caller.sar.createDrugHistory({
          sarId: fakeLockedSAR.id,
          substance: SubstanceType.Marijuana,
        }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "CONFLICT",
          message:
            "This Sentencing Assessment Report is locked and can't be edited",
        }),
      );
    });

    test("should throw when user attempts to update a substance use history record on a locked report", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      await expect(() =>
        caller.sar.updateDrugHistory({
          id: fakeLockedSARDrugHistory.id,
          substance: SubstanceType.Marijuana,
        }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "CONFLICT",
          message:
            "This Sentencing Assessment Report is locked and can't be edited",
        }),
      );
    });

    test("should throw when user attempts to delete a substance use history record on a locked report", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      await expect(() =>
        caller.sar.deleteDrugHistory({ id: fakeLockedSARDrugHistory.id }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "CONFLICT",
          message:
            "This Sentencing Assessment Report is locked and can't be edited",
        }),
      );
    });

    test("an internal user (no staffPseudonymizedId) cannot update a substance use history record on a locked report", async () => {
      const caller = makeCallerForStaff(undefined);
      await expect(() =>
        caller.sar.updateDrugHistory({
          id: fakeLockedSARDrugHistory.id,
          substance: SubstanceType.Marijuana,
        }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "CONFLICT",
          message:
            "This Sentencing Assessment Report is locked and can't be edited",
        }),
      );
    });

    test("leaves the locked report's substance use history record unchanged after a rejected update", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      await expect(() =>
        caller.sar.updateDrugHistory({
          id: fakeLockedSARDrugHistory.id,
          substance: SubstanceType.Marijuana,
        }),
      ).rejects.toThrowError();

      const record = await testPrismaClient.drugHistory.findUnique({
        where: { id: fakeLockedSARDrugHistory.id },
      });
      expect(record).toMatchObject(fakeLockedSARDrugHistory);
    });
  });

  describe("prior treatment history on a locked report", () => {
    test("an internal user (no staffPseudonymizedId) cannot create a prior treatment history record on a locked report", async () => {
      const caller = makeCallerForStaff(undefined);
      await expect(() =>
        caller.sar.createPriorTreatmentHistory({
          sarId: fakeLockedSAR.id,
          programName: "New Program",
        }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "CONFLICT",
          message:
            "This Sentencing Assessment Report is locked and can't be edited",
        }),
      );
    });

    test("an internal user (no staffPseudonymizedId) cannot delete a prior treatment history record on a locked report", async () => {
      const caller = makeCallerForStaff(undefined);
      await expect(() =>
        caller.sar.deletePriorTreatmentHistory({
          id: fakeLockedSARPriorTreatmentHistory.id,
        }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "CONFLICT",
          message:
            "This Sentencing Assessment Report is locked and can't be edited",
        }),
      );
    });

    test("should throw when user attempts to create a prior treatment history record on a locked report", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      await expect(() =>
        caller.sar.createPriorTreatmentHistory({
          sarId: fakeLockedSAR.id,
          programName: "New Program",
        }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "CONFLICT",
          message:
            "This Sentencing Assessment Report is locked and can't be edited",
        }),
      );
    });

    test("should throw when user attempts to update a prior treatment history record on a locked report", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      await expect(() =>
        caller.sar.updatePriorTreatmentHistory({
          id: fakeLockedSARPriorTreatmentHistory.id,
          programName: "New Program",
        }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "CONFLICT",
          message:
            "This Sentencing Assessment Report is locked and can't be edited",
        }),
      );
    });

    test("should throw when user attempts to delete a prior treatment history record on a locked report", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      await expect(() =>
        caller.sar.deletePriorTreatmentHistory({
          id: fakeLockedSARPriorTreatmentHistory.id,
        }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "CONFLICT",
          message:
            "This Sentencing Assessment Report is locked and can't be edited",
        }),
      );
    });

    test("an internal user (no staffPseudonymizedId) cannot update a prior treatment history record on a locked report", async () => {
      const caller = makeCallerForStaff(undefined);
      await expect(() =>
        caller.sar.updatePriorTreatmentHistory({
          id: fakeLockedSARPriorTreatmentHistory.id,
          programName: "New Program",
        }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "CONFLICT",
          message:
            "This Sentencing Assessment Report is locked and can't be edited",
        }),
      );
    });

    test("leaves the locked report's prior treatment history record unchanged after a rejected update", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      await expect(() =>
        caller.sar.updatePriorTreatmentHistory({
          id: fakeLockedSARPriorTreatmentHistory.id,
          programName: "New Program",
        }),
      ).rejects.toThrowError();

      const record = await testPrismaClient.priorTreatmentHistory.findUnique({
        where: { id: fakeLockedSARPriorTreatmentHistory.id },
      });
      expect(record).toMatchObject(fakeLockedSARPriorTreatmentHistory);
    });
  });

  describe("getSARsByClient", () => {
    test("returns the assigned SAR for the given clientExternalId", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);

      const sars = await caller.sar.getSARsByClient({
        clientExternalId: fakeSARClient.externalId,
      });

      expect(sars).toHaveLength(2);
      expect(sars.find((s) => s.id === fakeSAR.id)).toEqual({
        id: fakeSAR.id,
        externalId: fakeSAR.externalId,
        status: fakeSAR.status,
        lockedAt: null,
        isManuallyUnlocked: false,
        staff: { pseudonymizedId: fakeStaff.pseudonymizedId },
        currentUserHasAccess: true,
        isFinished: false,
        reportType: SARReportType.SAR,
      });
    });

    test("returns multiple rows when the client has several assigned SARs to the caller", async () => {
      await testPrismaClient.sentencingAssessmentReport.create({
        data: {
          externalId: "sar-ext-3",
          id: "sar-3",
          reportType: SARReportType.SAR,
          status: CaseStatus.Complete,
          client: { connect: { externalId: fakeSARClient.externalId } },
          staff: { connect: { externalId: fakeStaff.externalId } },
        },
      });

      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      const sars = await caller.sar.getSARsByClient({
        clientExternalId: fakeSARClient.externalId,
      });

      expect(sars).toHaveLength(3);
      expect(sars.map((s) => s.id).sort()).toEqual(
        [fakeSAR.id, fakeLockedSAR.id, "sar-3"].sort(),
      );
    });

    test("returns empty array when the client has no SARs", async () => {
      // Create a fresh client with no SARs.
      const lonelyClient = await testPrismaClient.client.create({
        data: {
          externalId: "lonely-client-ext",
          pseudonymizedId: "lonely-client-pid",
          fullName: "Lonely Client",
          stateCode: StateCode.US_ID,
          gender: "MALE",
          birthDate: new Date("1990-01-01"),
        },
      });

      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      const sars = await caller.sar.getSARsByClient({
        clientExternalId: lonelyClient.externalId,
      });

      expect(sars).toEqual([]);
    });

    test("includes SARs owned by a different staff member for the same client, but marks them inaccessible", async () => {
      // Add a second SAR for the same client owned by fakeSARStaff. The caller isn't
      // the PSI staff on this SAR (or their supervisor), so getSARsByClient still
      // returns the row -- this is what lets a supervision officer viewing a client's
      // profile in Tasks see every SAR regardless of PSI assignment -- but flags it
      // as inaccessible via `currentUserHasAccess` so the FE hides its builder link.
      await testPrismaClient.sentencingAssessmentReport.create({
        data: {
          externalId: "sar-ext-other-staff",
          id: "sar-other-staff",
          reportType: SARReportType.SAR,
          status: CaseStatus.InProgress,
          client: { connect: { externalId: fakeSARClient.externalId } },
          staff: { connect: { externalId: fakeSARStaff.externalId } },
        },
      });

      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      const sars = await caller.sar.getSARsByClient({
        clientExternalId: fakeSARClient.externalId,
      });

      expect(sars).toHaveLength(3);
      expect(sars.map((s) => s.id).sort()).toEqual(
        [fakeSAR.id, fakeLockedSAR.id, "sar-other-staff"].sort(),
      );
      expect(sars.find((s) => s.id === fakeSAR.id)?.currentUserHasAccess).toBe(
        true,
      );
      expect(
        sars.find((s) => s.id === "sar-other-staff")?.currentUserHasAccess,
      ).toBe(false);
    });

    test("an unrelated PO has no access to an in-progress SAR they aren't assigned to or supervising", async () => {
      const caller = makeCallerForStaff(fakeSARStaff.pseudonymizedId);
      const sars = await caller.sar.getSARsByClient({
        clientExternalId: fakeSARClient.externalId,
      });

      expect(sars).toHaveLength(2);
      expect(sars.find((s) => s.id === fakeSAR.id)?.currentUserHasAccess).toBe(
        false,
      );
      // staff is still returned -- only the FE link is gated on currentUserHasAccess.
      expect(sars.find((s) => s.id === fakeSAR.id)?.staff).toEqual({
        pseudonymizedId: fakeStaff.pseudonymizedId,
      });
    });

    describe("supervisor/supervisee signing", () => {
      beforeEach(setUpAssigneesDistrictSupervisor);

      test("a district supervisor can access an in-progress SAR assigned to another PO in their district", async () => {
        const caller = makeCallerForStaff(districtSupervisor.pseudonymizedId);
        const sars = await caller.sar.getSARsByClient({
          clientExternalId: fakeSARClient.externalId,
        });

        expect(sars).toHaveLength(2);
        expect(
          sars.find((s) => s.id === fakeSAR.id)?.currentUserHasAccess,
        ).toBe(true);
      });

      test("a district supervisor cannot sign for their direct report", async () => {
        await expect(() =>
          makeCallerForStaff(districtSupervisor.pseudonymizedId).sar.signSAR({
            id: fakeSAR.id,
            role: SAREventStaffRole.Officer,
            signature: "John Doe",
            title: "Supervisor",
          }),
        ).rejects.toThrowError(
          new TRPCError({
            code: "FORBIDDEN",
            message:
              "You do not have permission to sign for the officer assigned to this case.",
          }),
        );
        expect(await findSignedEvents(fakeSAR.id)).toEqual([]);
      });

      test("an officer cannot sign for their district supervisor", async () => {
        await expect(() =>
          makeCallerForStaff(fakeStaff.pseudonymizedId).sar.signSAR({
            id: fakeSAR.id,
            role: SAREventStaffRole.Supervisor,
            signature: "John Doe",
            title: "Supervisor",
          }),
        ).rejects.toThrowError(
          new TRPCError({
            code: "FORBIDDEN",
            message:
              "You do not have permission to sign for the supervisor assigned to this case.",
          }),
        );
        expect(await findSignedEvents(fakeSAR.id)).toEqual([]);
      });

      test("the officer assigned to the case can sign as the officer", async () => {
        const { signedAt } = await makeCallerForStaff(
          fakeStaff.pseudonymizedId,
        ).sar.signSAR({
          id: fakeSAR.id,
          role: SAREventStaffRole.Officer,
          signature: "Jane Doe",
          title: "Officer",
        });

        const updated =
          await testPrismaClient.sentencingAssessmentReport.findUniqueOrThrow({
            where: { id: fakeSAR.id },
          });
        expect(updated).toMatchObject({
          officerSignature: "Jane Doe",
          officerTitle: "Officer",
          officerLastSignedAt: signedAt,
          supervisorSignature: null,
        });
        expect(await findSignedEvents(fakeSAR.id)).toEqual([
          expect.objectContaining({
            actorType: SAREventActorType.Staff,
            staffId: fakeStaff.externalId,
            staffName: fakeStaff.fullName,
            staffRole: SAREventStaffRole.Officer,
          }),
        ]);
      });

      test("the assignee's district supervisor can sign as the supervisor", async () => {
        const { signedAt } = await makeCallerForStaff(
          districtSupervisor.pseudonymizedId,
        ).sar.signSAR({
          id: fakeSAR.id,
          role: SAREventStaffRole.Supervisor,
          signature: "John Doe",
          title: "Supervisor",
        });

        const updated =
          await testPrismaClient.sentencingAssessmentReport.findUniqueOrThrow({
            where: { id: fakeSAR.id },
          });
        expect(updated).toMatchObject({
          supervisorSignature: "John Doe",
          supervisorTitle: "Supervisor",
          supervisorLastSignedAt: signedAt,
          officerSignature: null,
        });
        expect(await findSignedEvents(fakeSAR.id)).toEqual([
          expect.objectContaining({
            actorType: SAREventActorType.Staff,
            staffId: districtSupervisor.externalId,
            staffName: districtSupervisor.fullName,
            staffRole: SAREventStaffRole.Supervisor,
          }),
        ]);
      });

      test("an org-wide supervisor outside the assignee's district cannot sign as the supervisor", async () => {
        await createStaffInDistrict({
          externalId: "org-wide-supervisor-ext",
          pseudonymizedId: "org-wide-supervisor-pid",
          fullName: "Org Wide Supervisor",
          districtName: "District 3",
          supervisesAll: true,
          directReportExternalId: fakeSupervisor.externalId,
        });

        await expect(() =>
          makeCallerForStaff("org-wide-supervisor-pid").sar.signSAR({
            id: fakeSAR.id,
            role: SAREventStaffRole.Supervisor,
            signature: "John Doe",
            title: "Supervisor",
          }),
        ).rejects.toThrowError(
          new TRPCError({
            code: "FORBIDDEN",
            message:
              "You do not have permission to sign for the supervisor assigned to this case.",
          }),
        );
        expect(await findSignedEvents(fakeSAR.id)).toEqual([]);
      });

      test("a staff member in the assignee's district with no direct reports cannot sign as the supervisor", async () => {
        // supervisesAll gives them access to the report, so the signing
        // check is what stops them.
        await createStaffInDistrict({
          externalId: "no-reports-staff-ext",
          pseudonymizedId: "no-reports-staff-pid",
          fullName: "No Reports Staff",
          districtName: "District 1",
          supervisesAll: true,
        });

        await expect(() =>
          makeCallerForStaff("no-reports-staff-pid").sar.signSAR({
            id: fakeSAR.id,
            role: SAREventStaffRole.Supervisor,
            signature: "John Doe",
            title: "Supervisor",
          }),
        ).rejects.toThrowError(
          new TRPCError({
            code: "FORBIDDEN",
            message:
              "You do not have permission to sign for the supervisor assigned to this case.",
          }),
        );
      });

      test("a Recidiviz user's signature is logged without a staff id or name", async () => {
        await makeCallerForStaff(undefined).sar.signSAR({
          id: fakeSAR.id,
          role: SAREventStaffRole.Supervisor,
          signature: "John Doe",
          title: "Supervisor",
        });

        expect(await findSignedEvents(fakeSAR.id)).toEqual([
          expect.objectContaining({
            actorType: SAREventActorType.Recidiviz,
            staffId: null,
            staffName: null,
            staffRole: SAREventStaffRole.Supervisor,
          }),
        ]);
      });

      test("a state user without a staff id cannot sign", async () => {
        const caller = makeCallerForStaff(undefined, {
          isRecidivizUser: false,
        });

        await expect(() =>
          caller.sar.signSAR({
            id: fakeSAR.id,
            role: SAREventStaffRole.Officer,
            signature: "Jane Doe",
            title: "Officer",
          }),
        ).rejects.toThrowError(
          new TRPCError({
            code: "FORBIDDEN",
            message: "You do not have permission to sign this report.",
          }),
        );
        expect(await findSignedEvents(fakeSAR.id)).toEqual([]);
      });

      test("a staff user can't reach an unassigned report to sign it", async () => {
        await testPrismaClient.sentencingAssessmentReport.update({
          where: { id: fakeSAR.id },
          data: { staff: { disconnect: true } },
        });

        await expect(() =>
          makeCallerForStaff(districtSupervisor.pseudonymizedId).sar.signSAR({
            id: fakeSAR.id,
            role: SAREventStaffRole.Supervisor,
            signature: "John Doe",
            title: "Supervisor",
          }),
        ).rejects.toThrowError(
          new TRPCError({
            code: "FORBIDDEN",
            message:
              "You do not have access to edit this Sentencing Assessment Report",
          }),
        );
      });

      test.each([
        ["a blank signature", { signature: "   ", title: "Officer" }],
        ["a blank title", { signature: "Jane Doe", title: "" }],
      ])("rejects %s without saving or logging it", async (_, fields) => {
        await expect(() =>
          makeCallerForStaff(fakeStaff.pseudonymizedId).sar.signSAR({
            id: fakeSAR.id,
            role: SAREventStaffRole.Officer,
            ...fields,
          }),
        ).rejects.toThrowError(
          expect.objectContaining({ code: "BAD_REQUEST" }),
        );

        const sar =
          await testPrismaClient.sentencingAssessmentReport.findUniqueOrThrow({
            where: { id: fakeSAR.id },
          });
        expect(sar.officerSignature).toBeNull();
        expect(await findSignedEvents(fakeSAR.id)).toEqual([]);
      });

      test("a signature is not logged as ReportEdited", async () => {
        await makeCallerForStaff(fakeStaff.pseudonymizedId).sar.signSAR({
          id: fakeSAR.id,
          role: SAREventStaffRole.Officer,
          signature: "Jane Doe",
          title: "Officer",
        });

        expect(
          await testPrismaClient.sAREvent.findMany({
            where: { type: SAREventType.ReportEdited },
          }),
        ).toEqual([]);
      });

      test("the assignee's district supervisor cannot sign a locked report", async () => {
        await expect(() =>
          makeCallerForStaff(districtSupervisor.pseudonymizedId).sar.signSAR({
            id: fakeLockedSAR.id,
            role: SAREventStaffRole.Supervisor,
            signature: "John Doe",
            title: "Supervisor",
          }),
        ).rejects.toThrowError(
          new TRPCError({
            code: "CONFLICT",
            message:
              "This Sentencing Assessment Report is locked and can't be edited",
          }),
        );

        const locked =
          await testPrismaClient.sentencingAssessmentReport.findUniqueOrThrow({
            where: { id: fakeLockedSAR.id },
          });
        expect(locked.supervisorSignature).toBeNull();
        expect(await findSignedEvents(fakeLockedSAR.id)).toEqual([]);
      });
    });

    test("an org-wide supervisor can access any in-progress SAR regardless of district", async () => {
      await testPrismaClient.staff.update({
        where: { externalId: fakeSupervisor.externalId },
        data: { supervisesAll: true },
      });

      const caller = makeCallerForStaff(fakeSupervisor.pseudonymizedId);
      const sars = await caller.sar.getSARsByClient({
        clientExternalId: fakeSARClient.externalId,
      });

      expect(sars).toHaveLength(2);
      expect(sars.find((s) => s.id === fakeSAR.id)?.currentUserHasAccess).toBe(
        true,
      );
    });

    test("a Complete and locked SAR is accessible to any PO regardless of assignment", async () => {
      await finishSAR(fakeSAR.id);

      const caller = makeCallerForStaff(fakeSARStaff.pseudonymizedId);
      const sars = await caller.sar.getSARsByClient({
        clientExternalId: fakeSARClient.externalId,
      });

      expect(sars).toHaveLength(2);
      expect(sars.find((s) => s.id === fakeSAR.id)).toMatchObject({
        currentUserHasAccess: true,
        isFinished: true,
      });
    });

    test("a locked SAR that isn't Complete isn't accessible to an unrelated PO, even once MO closes it in OPII", async () => {
      // An older import lock, set from MO's completion date, can lock a SAR
      // the officer never marked Complete in the app.
      await testPrismaClient.sentencingAssessmentReport.update({
        where: { id: fakeLockedSAR.id },
        data: { completionDate: new Date("2020-01-01") },
      });
      const caller = makeCallerForStaff(fakeSARStaff.pseudonymizedId);
      const sars = await caller.sar.getSARsByClient({
        clientExternalId: fakeSARClient.externalId,
      });

      expect(sars.find((s) => s.id === fakeLockedSAR.id)).toMatchObject({
        currentUserHasAccess: false,
        isFinished: false,
      });
    });

    test("a Complete SAR the assignee unlocked isn't accessible to an unrelated PO", async () => {
      await finishSAR(fakeSAR.id);
      await makeCallerForStaff(fakeStaff.pseudonymizedId).sar.unlockSAR({
        id: fakeSAR.id,
      });

      const caller = makeCallerForStaff(fakeSARStaff.pseudonymizedId);
      const sars = await caller.sar.getSARsByClient({
        clientExternalId: fakeSARClient.externalId,
      });

      expect(sars.find((s) => s.id === fakeSAR.id)?.currentUserHasAccess).toBe(
        false,
      );
    });

    test("the assignee has no access to an in-progress SAR without SAR product access, even though they're the assignee", async () => {
      // fakeStaff is fakeSAR's assignee, but assignee-on-paper isn't the
      // same as being granted the tool (hasSARRouteAccess: false).
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId, {
        hasSARRouteAccess: false,
      });
      const sars = await caller.sar.getSARsByClient({
        clientExternalId: fakeSARClient.externalId,
      });

      expect(sars).toHaveLength(2);
      expect(sars.find((s) => s.id === fakeSAR.id)?.currentUserHasAccess).toBe(
        false,
      );
    });

    test("a Complete and locked SAR remains accessible to the assignee even without SAR product access", async () => {
      await finishSAR(fakeSAR.id);

      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId, {
        hasSARRouteAccess: false,
      });
      const sars = await caller.sar.getSARsByClient({
        clientExternalId: fakeSARClient.externalId,
      });

      expect(sars).toHaveLength(2);
      expect(sars.find((s) => s.id === fakeSAR.id)?.currentUserHasAccess).toBe(
        true,
      );
    });

    test("an internal user (no staffPseudonymizedId) sees every SAR for the client, but no link to an unlocked one they have no real relationship to", async () => {
      // Add a SAR owned by a different staff for the same client — an internal
      // user should still see both rows (no data hidden), but since they have no
      // real assignee/supervisor relationship to either, neither in-progress SAR
      // should be marked accessible. Unlike every other check in this file, this
      // field deliberately doesn't treat "no staffPseudonymizedId" as unrestricted
      // -- see the comment on getSARsByClient's currentUserHasAccess computation.
      await testPrismaClient.sentencingAssessmentReport.create({
        data: {
          externalId: "sar-ext-other-staff",
          id: "sar-other-staff",
          reportType: SARReportType.SAR,
          status: CaseStatus.InProgress,
          client: { connect: { externalId: fakeSARClient.externalId } },
          staff: { connect: { externalId: fakeSARStaff.externalId } },
        },
      });

      const internalCaller = makeCallerForStaff(undefined);
      const sars = await internalCaller.sar.getSARsByClient({
        clientExternalId: fakeSARClient.externalId,
      });

      expect(sars).toHaveLength(3);
      expect(sars.map((s) => s.id).sort()).toEqual(
        [fakeSAR.id, fakeLockedSAR.id, "sar-other-staff"].sort(),
      );
      expect(sars.every((s) => !s.currentUserHasAccess)).toBe(true);
    });

    test("an internal user (no staffPseudonymizedId) gets a working link to a Complete and locked SAR regardless", async () => {
      await finishSAR(fakeSAR.id);

      const internalCaller = makeCallerForStaff(undefined);
      const sars = await internalCaller.sar.getSARsByClient({
        clientExternalId: fakeSARClient.externalId,
      });

      expect(sars).toHaveLength(2);
      expect(sars.find((s) => s.id === fakeSAR.id)?.currentUserHasAccess).toBe(
        true,
      );
    });

    test("output rows expose only the documented fields", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      const sars = await caller.sar.getSARsByClient({
        clientExternalId: fakeSARClient.externalId,
      });

      expect(sars).toHaveLength(2);
      const row = sars[0];
      expect(Object.keys(row).sort()).toEqual(
        [
          "currentUserHasAccess",
          "externalId",
          "id",
          "isFinished",
          "isManuallyUnlocked",
          "lockedAt",
          "reportType",
          "staff",
          "status",
        ].sort(),
      );
      // Defense-in-depth: SAR fields that should never leak in this minimal view.
      expect(row as Record<string, unknown>).not.toHaveProperty(
        "officerSignature",
      );
      expect(row as Record<string, unknown>).not.toHaveProperty(
        "supervisorSignature",
      );
      expect(row as Record<string, unknown>).not.toHaveProperty(
        "defendantStatement",
      );
    });

    test("rejects missing clientExternalId at the Zod boundary", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      await expect(() =>
        caller.sar.getSARsByClient({
          // @ts-expect-error Testing wrong type / invalid input
          clientExternalId: undefined,
        }),
      ).rejects.toThrow();
    });
  });

  describe("recordSAROpened", () => {
    test("logs the assignee's open with their name and no role", async () => {
      await makeCallerForStaff(fakeStaff.pseudonymizedId).sar.recordSAROpened({
        id: fakeSAR.id,
      });

      expect(await findEvents(fakeSAR.id, SAREventType.Opened)).toEqual([
        expect.objectContaining({
          actorType: SAREventActorType.Staff,
          staffId: fakeStaff.externalId,
          staffName: fakeStaff.fullName,
          staffRole: null,
        }),
      ]);
    });

    test("logs an open by the assignee's district supervisor", async () => {
      await setUpAssigneesDistrictSupervisor();

      await makeCallerForStaff(
        districtSupervisor.pseudonymizedId,
      ).sar.recordSAROpened({
        id: fakeSAR.id,
      });

      expect(await findEvents(fakeSAR.id, SAREventType.Opened)).toEqual([
        expect.objectContaining({
          actorType: SAREventActorType.Staff,
          staffId: districtSupervisor.externalId,
          staffName: districtSupervisor.fullName,
          staffRole: null,
        }),
      ]);
    });

    test("logs an unrelated PO's open of a Complete and locked SAR", async () => {
      await finishSAR(fakeSAR.id);

      await makeCallerForStaff(
        fakeSARStaff.pseudonymizedId,
      ).sar.recordSAROpened({ id: fakeSAR.id });

      expect(await findEvents(fakeSAR.id, SAREventType.Opened)).toEqual([
        expect.objectContaining({ staffId: fakeSARStaff.externalId }),
      ]);
    });

    test("logs a Recidiviz user's open without staff details", async () => {
      await makeCallerForStaff(undefined).sar.recordSAROpened({
        id: fakeSAR.id,
      });

      expect(await findEvents(fakeSAR.id, SAREventType.Opened)).toEqual([
        expect.objectContaining({
          actorType: SAREventActorType.Recidiviz,
          staffId: null,
          staffName: null,
          staffRole: null,
        }),
      ]);
    });

    test("logs an open of a locked report", async () => {
      await makeCallerForStaff(fakeStaff.pseudonymizedId).sar.recordSAROpened({
        id: fakeLockedSAR.id,
      });

      expect(await findEvents(fakeLockedSAR.id, SAREventType.Opened)).toEqual([
        expect.objectContaining({ staffId: fakeStaff.externalId }),
      ]);
    });

    test("throws FORBIDDEN and logs nothing for a caller with no staff id who isn't a Recidiviz user", async () => {
      const caller = makeCallerForStaff(undefined, { isRecidivizUser: false });

      // The same error for a real and a made-up id, so it doesn't reveal
      // which SARs exist.
      await Promise.all(
        [fakeSAR.id, "not-a-real-id"].map((id) =>
          expect(() => caller.sar.recordSAROpened({ id })).rejects.toThrowError(
            expect.objectContaining({ code: "FORBIDDEN" }),
          ),
        ),
      );

      expect(await findEvents(fakeSAR.id, SAREventType.Opened)).toEqual([]);
    });

    test("throws NOT_FOUND and logs nothing for a SAR the caller can't read", async () => {
      await expect(() =>
        makeCallerForStaff(fakeSARStaff.pseudonymizedId).sar.recordSAROpened({
          id: fakeSAR.id,
        }),
      ).rejects.toThrowError(
        new TRPCError({
          code: "NOT_FOUND",
          message: "Sentencing Assessment Report with that id was not found",
        }),
      );

      expect(await findEvents(fakeSAR.id, SAREventType.Opened)).toEqual([]);
    });

    test("logs every open, including repeat opens by the same person", async () => {
      const caller = makeCallerForStaff(fakeStaff.pseudonymizedId);
      await caller.sar.recordSAROpened({ id: fakeSAR.id });
      await caller.sar.recordSAROpened({ id: fakeSAR.id });

      expect(await findEvents(fakeSAR.id, SAREventType.Opened)).toHaveLength(2);
    });
  });

  // recordSARDownloaded shares recordSAROpened's access checks
  // (recordSARReaderEvent), which the recordSAROpened tests cover in full.
  describe("recordSARDownloaded", () => {
    test("logs the assignee's download of a locked report without locking it again", async () => {
      await makeCallerForStaff(
        fakeStaff.pseudonymizedId,
      ).sar.recordSARDownloaded({ id: fakeLockedSAR.id });

      expect(await findDownloadedEvents(fakeLockedSAR.id)).toEqual([
        expect.objectContaining({
          actorType: SAREventActorType.Staff,
          staffId: fakeStaff.externalId,
          staffName: fakeStaff.fullName,
          staffRole: null,
        }),
      ]);
      expect((await findLockState(fakeLockedSAR.id)).lockedAt).toEqual(
        fakeLockedSAR.lockedAt,
      );
    });

    test("logs an unrelated PO's download of a Complete and locked SAR", async () => {
      await finishSAR(fakeSAR.id);

      await makeCallerForStaff(
        fakeSARStaff.pseudonymizedId,
      ).sar.recordSARDownloaded({ id: fakeSAR.id });

      expect(await findDownloadedEvents(fakeSAR.id)).toEqual([
        expect.objectContaining({ staffId: fakeSARStaff.externalId }),
      ]);
    });

    test("throws NOT_FOUND and logs nothing for a SAR the caller can't read", async () => {
      await expect(() =>
        makeCallerForStaff(
          fakeSARStaff.pseudonymizedId,
        ).sar.recordSARDownloaded({ id: fakeSAR.id }),
      ).rejects.toThrowError(expect.objectContaining({ code: "NOT_FOUND" }));

      expect(await findDownloadedEvents(fakeSAR.id)).toEqual([]);
    });
  });
});

describe("sarEventActor", () => {
  test("throws for a staff user without a staff record", () => {
    expect(() =>
      sarEventActor(false, undefined, SAREventStaffRole.Officer),
    ).toThrowError(expect.objectContaining({ code: "FORBIDDEN" }));
  });
});
