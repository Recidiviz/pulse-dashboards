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

import { describe, expect, test } from "vitest";

import { CASES_FILE_NAME } from "~@sentencing/import/constants";
import { SARImportSchema } from "~@sentencing/import/models";
import { testPrismaClient } from "~@sentencing/import/test/setup";
import {
  createSAR as createSARForClient,
  fakeClient,
  fakeStaff,
  SAR_EXTERNAL_ID,
} from "~@sentencing/import/test/setup/seed";
import {
  BEFORE_IMPORT_RUN,
  findDataUpdatedEvents,
  importFile,
  ImportRowOverrides,
  markSARsCreatedBeforeImportRun,
} from "~@sentencing/import/test/setup/utils";
import {
  AssessmentType,
  DomainRiskLevel,
  SAREventActorType,
  SAREventType,
  SARReportType,
  StateCode,
} from "~@sentencing/prisma/client";

const DUE_DATE = new Date("2026-11-01T00:00:00.000Z");
const COURT_DATE = new Date("2026-11-15T00:00:00.000Z");

/** A row for SAR_EXTERNAL_ID. Tests pass the fields they care about. */
function createSARImportRow(
  overrides: ImportRowOverrides<typeof SARImportSchema> = {},
) {
  return {
    external_id: SAR_EXTERNAL_ID,
    state_code: StateCode.US_MO,
    staff_id: fakeStaff.externalId,
    client_id: fakeClient.externalId,
    ...overrides,
  };
}

// SARs arrive in the case record file, loaded with US_MO's SAR loaders.
async function importSARs(rows: unknown[]) {
  await importFile(CASES_FILE_NAME, rows, StateCode.US_MO);
}

// Created before the import ran, so the import's changes to it log events
function createSAR(data: Parameters<typeof createSARForClient>[1] = {}) {
  return createSARForClient(testPrismaClient, {
    createdAt: BEFORE_IMPORT_RUN,
    ...data,
  });
}

function findSAR() {
  return testPrismaClient.sentencingAssessmentReport.findUnique({
    where: { externalId: SAR_EXTERNAL_ID },
  });
}

describe("import SAR data", () => {
  test("should create new SARs linked to their staff and client", async () => {
    await importSARs([
      createSARImportRow({ due_date: DUE_DATE, court_date: COURT_DATE }),
    ]);

    expect(await findSAR()).toEqual(
      expect.objectContaining({
        staffId: fakeStaff.externalId,
        clientId: fakeClient.externalId,
        dueDate: DUE_DATE,
        courtDate: COURT_DATE,
        completionDate: null,
      }),
    );
  });

  test("should skip SARs whose client isn't in the database", async () => {
    await importSARs([
      createSARImportRow({ client_id: "unknown-client-ext-id" }),
    ]);

    expect(await findSAR()).toBeNull();
  });

  test("should unlink the staff when they aren't in the database", async () => {
    await createSAR({
      staff: { connect: { externalId: fakeStaff.externalId } },
    });

    await importSARs([
      createSARImportRow({ staff_id: "unknown-staff-ext-id" }),
    ]);

    expect((await findSAR())?.staffId).toBeNull();
  });

  // Unlike cases, which keep a due date the import leaves out, SAR dates are
  // always overwritten by the import, including with null.
  test("should clear dates that are missing from the import", async () => {
    await createSAR({ dueDate: DUE_DATE, courtDate: COURT_DATE });

    await importSARs([createSARImportRow()]);

    expect(await findSAR()).toEqual(
      expect.objectContaining({ dueDate: null, courtDate: null }),
    );
  });

  describe("report type lock", () => {
    test("should default new SARs to SAR and lock the report type", async () => {
      await importSARs([createSARImportRow()]);

      expect(await findSAR()).toEqual(
        expect.objectContaining({
          reportType: SARReportType.SAR,
          isReportTypeLocked: true,
        }),
      );
    });

    test("should leave the report type unlocked for PSRs", async () => {
      await importSARs([createSARImportRow({ report_type: "PSR" })]);

      expect(await findSAR()).toEqual(
        expect.objectContaining({
          reportType: SARReportType.PSR,
          isReportTypeLocked: false,
        }),
      );
    });

    test("should set the report type on existing SARs without a lock", async () => {
      await createSAR({ isReportTypeLocked: null });

      await importSARs([createSARImportRow({ report_type: "PSR" })]);

      expect(await findSAR()).toEqual(
        expect.objectContaining({
          reportType: SARReportType.PSR,
          isReportTypeLocked: false,
        }),
      );
    });

    test("should not overwrite a report type once the lock is set", async () => {
      // An officer changed this PSR's report type in the tool.
      await createSAR({
        reportType: SARReportType.PSR,
        isReportTypeLocked: false,
      });

      await importSARs([createSARImportRow({ report_type: "SAR" })]);

      expect(await findSAR()).toEqual(
        expect.objectContaining({
          reportType: SARReportType.PSR,
          isReportTypeLocked: false,
        }),
      );
    });
  });

  describe("ORAS assessment data", () => {
    test("should import ORAS data for incomplete SARs", async () => {
      const assessmentDate = new Date("2026-09-01T00:00:00.000Z");
      const assignedDate = new Date("2026-09-02T00:00:00.000Z");
      const orasLastUpdated = new Date("2026-09-03T00:00:00.000Z");

      await importSARs([
        createSARImportRow({
          assessment_score: "12",
          assessment_type: "ORAS_COMMUNITY_SUPERVISION",
          // LOW_MEDIUM falls in the Moderate score range.
          assessment_level: "LOW_MEDIUM",
          assessment_date: assessmentDate,
          assigned_date: assignedDate,
          assessment_administered_by: '"Assessing Officer"',
          oras_last_updated: orasLastUpdated,
          assessment_metadata: [
            {
              domain_name: "Criminal History",
              domain_score: "5",
              domain_risk_level: "3",
            },
            {
              domain_name: "Criminal Attitudes & Behavioral Patterns",
              domain_score: "2",
              domain_risk_level: "1",
            },
            { domain_name: "Age", domain_score: "1" },
            // A score that isn't a number is ignored.
            { domain_name: "Peer Associates", domain_score: "N/A" },
            // So is a domain we don't store.
            { domain_name: "Responsivity", domain_score: "4" },
          ],
        }),
      ]);

      expect(await findSAR()).toEqual(
        expect.objectContaining({
          assessmentScore: 12,
          assessmentType: AssessmentType.ORAS_CST,
          assessmentRiskLevel: DomainRiskLevel.MODERATE,
          assessmentDate,
          dateRequested: assignedDate,
          // Surrounding quotes from the source data are stripped.
          assessmentAdministeredBy: "Assessing Officer",
          ORASLastUpdatedAt: orasLastUpdated,
          criminalHistoryLevel: 5,
          criminalHistoryRiskLevel: DomainRiskLevel.HIGH,
          criminalBehaviorLevel: 2,
          criminalBehaviorRiskLevel: DomainRiskLevel.LOW,
          ageLevel: 1,
          peerAssociatesLevel: null,
          responsivityLevel: null,
        }),
      );
    });

    test.each([
      // Insights have no level above High.
      ["VERY_HIGH", DomainRiskLevel.HIGH],
      // No ORAS score on file
      [null, null],
    ])(
      "should store assessment level %s as risk level %s",
      async (assessmentLevel, riskLevel) => {
        await importSARs([
          createSARImportRow({ assessment_level: assessmentLevel }),
        ]);

        expect((await findSAR())?.assessmentRiskLevel).toEqual(riskLevel);
      },
    );

    test.each([
      ["an unrecognized level", { assessment_level: "UNKNOWN_LEVEL" }],
      ["a score without a level", { assessment_score: "12" }],
    ])(
      "should save the SAR without a level and fail the import for %s",
      async (_, overrides) => {
        await expect(
          importSARs([createSARImportRow(overrides)]),
        ).rejects.toThrow(SAR_EXTERNAL_ID);

        expect(await findSAR()).toEqual(
          expect.objectContaining({ assessmentRiskLevel: null }),
        );
      },
    );

    test("should not overwrite ORAS data the officer entered manually", async () => {
      await createSAR({ ORASEnteredManually: true, assessmentScore: 7 });

      await importSARs([
        createSARImportRow({ assessment_score: "12", assessment_level: "LOW" }),
      ]);

      expect((await findSAR())?.assessmentScore).toEqual(7);
    });

    test("should not fail the import for an unrecognized level on ORAS data the officer entered", async () => {
      await createSAR({
        ORASEnteredManually: true,
        assessmentScore: 18,
        assessmentRiskLevel: DomainRiskLevel.MODERATE,
      });

      await importSARs([
        createSARImportRow({ assessment_level: "UNKNOWN_LEVEL" }),
      ]);

      expect((await findSAR())?.assessmentRiskLevel).toEqual(
        DomainRiskLevel.MODERATE,
      );
    });

    test("should not update ORAS data on a locked SAR", async () => {
      const lockedAt = new Date("2026-09-15T00:00:00.000Z");
      await createSAR({ lockedAt, assessmentScore: 7 });

      await importSARs([
        createSARImportRow({ assessment_score: "12", assessment_level: "LOW" }),
      ]);

      expect((await findSAR())?.assessmentScore).toEqual(7);
    });
  });

  describe("lockedAt", () => {
    const COMPLETION_DATE = new Date("2026-10-01T00:00:00.000Z");

    test("should store the completion date without locking the SAR", async () => {
      await createSAR();

      await importSARs([
        createSARImportRow({ completion_date: COMPLETION_DATE }),
      ]);

      expect(await findSAR()).toEqual(
        expect.objectContaining({
          lockedAt: null,
          completionDate: COMPLETION_DATE,
        }),
      );
    });

    test("should not overwrite a lockedAt that is already set", async () => {
      const existingLockedAt = new Date("2026-09-15T00:00:00.000Z");
      await createSAR({ lockedAt: existingLockedAt });

      await importSARs([
        createSARImportRow({ completion_date: COMPLETION_DATE }),
      ]);

      expect((await findSAR())?.lockedAt).toEqual(existingLockedAt);
    });

    // MO can send the completion date days after the report is downloaded, or
    // never send it
    test("should keep the lock from a download and store only the completion date MO sends later", async () => {
      const downloadedAt = new Date("2026-09-15T00:00:00.000Z");
      await createSAR({
        lockedAt: downloadedAt,
        completionDate: null,
        dueDate: null,
      });

      await importSARs([
        createSARImportRow({
          completion_date: COMPLETION_DATE,
          due_date: DUE_DATE,
        }),
      ]);

      expect(await findSAR()).toEqual(
        expect.objectContaining({
          lockedAt: downloadedAt,
          completionDate: COMPLETION_DATE,
          dueDate: null,
        }),
      );
      expect(await findDataUpdatedEvents(testPrismaClient)).toEqual([]);
    });

    test("should unlock a SAR locked on download once MO completes and then reopens it", async () => {
      await createSAR({
        lockedAt: new Date("2026-09-15T00:00:00.000Z"),
        completionDate: null,
      });

      await importSARs([
        createSARImportRow({ completion_date: COMPLETION_DATE }),
      ]);
      await importSARs([createSARImportRow()]);

      expect(await findSAR()).toEqual(
        expect.objectContaining({ lockedAt: null, completionDate: null }),
      );
    });

    test("should update only the completion date of a locked SAR that's still complete", async () => {
      const existingLockedAt = new Date("2026-09-15T00:00:00.000Z");
      await createSAR({
        lockedAt: existingLockedAt,
        completionDate: existingLockedAt,
        dueDate: null,
      });

      await importSARs([
        createSARImportRow({
          completion_date: COMPLETION_DATE,
          due_date: DUE_DATE,
        }),
      ]);

      expect(await findSAR()).toEqual(
        expect.objectContaining({
          lockedAt: existingLockedAt,
          completionDate: COMPLETION_DATE,
          dueDate: null,
        }),
      );
    });

    test("should unlock and update a locked SAR reopened in MO", async () => {
      const existingLockedAt = new Date("2026-09-15T00:00:00.000Z");
      await createSAR({
        lockedAt: existingLockedAt,
        completionDate: existingLockedAt,
        assessmentScore: 7,
        dueDate: null,
      });

      await importSARs([
        createSARImportRow({
          due_date: DUE_DATE,
          assessment_score: "12",
          assessment_level: "LOW",
        }),
      ]);

      expect(await findSAR()).toEqual(
        expect.objectContaining({
          lockedAt: null,
          completionDate: null,
          dueDate: DUE_DATE,
          assessmentScore: 12,
        }),
      );
    });

    test("should not overwrite ORAS data the officer entered on a reopened SAR", async () => {
      const existingLockedAt = new Date("2026-09-15T00:00:00.000Z");
      await createSAR({
        lockedAt: existingLockedAt,
        completionDate: existingLockedAt,
        ORASEnteredManually: true,
        assessmentScore: 7,
      });

      await importSARs([
        createSARImportRow({ assessment_score: "12", assessment_level: "LOW" }),
      ]);

      expect(await findSAR()).toEqual(
        expect.objectContaining({ lockedAt: null, assessmentScore: 7 }),
      );
    });

    test("should not unlock a locked SAR that has no completion date", async () => {
      const existingLockedAt = new Date("2026-09-15T00:00:00.000Z");
      await createSAR({
        lockedAt: existingLockedAt,
        completionDate: null,
        dueDate: null,
      });

      await importSARs([createSARImportRow({ due_date: DUE_DATE })]);

      expect(await findSAR()).toEqual(
        expect.objectContaining({ lockedAt: existingLockedAt, dueDate: null }),
      );
    });

    test("should not lock a reopened SAR again once MO completes it", async () => {
      const existingLockedAt = new Date("2026-09-15T00:00:00.000Z");
      await createSAR({
        lockedAt: existingLockedAt,
        completionDate: existingLockedAt,
      });

      await importSARs([createSARImportRow()]);
      await importSARs([
        createSARImportRow({ completion_date: COMPLETION_DATE }),
      ]);

      expect(await findSAR()).toEqual(
        expect.objectContaining({
          lockedAt: null,
          completionDate: COMPLETION_DATE,
        }),
      );
    });

    test("should create a SAR first imported as complete unlocked, with its ORAS data", async () => {
      await importSARs([
        createSARImportRow({
          completion_date: COMPLETION_DATE,
          assessment_score: "12",
          assessment_level: "LOW",
        }),
      ]);

      expect(await findSAR()).toEqual(
        expect.objectContaining({
          lockedAt: null,
          completionDate: COMPLETION_DATE,
          assessmentScore: 12,
        }),
      );
    });

    test("should leave isManuallyUnlocked set on a SAR the user unlocked, and update its OPII and ORAS data", async () => {
      await createSAR({
        isManuallyUnlocked: true,
        completionDate: COMPLETION_DATE,
        assessmentScore: 7,
        dueDate: null,
      });

      await importSARs([
        createSARImportRow({
          completion_date: COMPLETION_DATE,
          due_date: DUE_DATE,
          assessment_score: "12",
          assessment_level: "LOW",
        }),
      ]);

      expect(await findSAR()).toEqual(
        expect.objectContaining({
          lockedAt: null,
          isManuallyUnlocked: true,
          dueDate: DUE_DATE,
          assessmentScore: 12,
        }),
      );
    });
  });

  describe("data update events", () => {
    const ORAS_SYNC_DATE = new Date("2026-09-03T00:00:00.000Z");
    const LATER_ORAS_SYNC_DATE = new Date("2026-10-03T00:00:00.000Z");

    function createORASImportRow(
      overrides: ImportRowOverrides<typeof SARImportSchema> = {},
    ) {
      return createSARImportRow({
        due_date: DUE_DATE,
        assessment_score: "12",
        assessment_level: "LOW",
        oras_last_updated: ORAS_SYNC_DATE,
        ...overrides,
      });
    }

    // Imports row as an existing SAR's first data, then clears its events, so
    // a test's second import is the one under test
    async function importExistingSAR(
      row: ReturnType<typeof createORASImportRow>,
    ) {
      await importSARs([row]);
      await markSARsCreatedBeforeImportRun(testPrismaClient);
      await testPrismaClient.sAREvent.deleteMany();
    }

    test("should not log an event for a SAR created in this import", async () => {
      await importSARs([createORASImportRow()]);

      expect(await findDataUpdatedEvents(testPrismaClient)).toEqual([]);
    });

    test("should log only an OPII event when only an OPII field changes", async () => {
      await importExistingSAR(createORASImportRow());

      await importSARs([createORASImportRow({ due_date: COURT_DATE })]);

      const sar = await findSAR();
      expect(await findDataUpdatedEvents(testPrismaClient)).toEqual([
        expect.objectContaining({
          type: SAREventType.DataUpdatedOPII,
          sentencingAssessmentReportId: sar?.id,
          actorType: SAREventActorType.System,
          staffId: null,
          staffName: null,
          staffRole: null,
        }),
      ]);
    });

    test("should log only an ORAS event and move ORASLastUpdatedAt when only ORAS data changes", async () => {
      await importExistingSAR(createORASImportRow());

      await importSARs([
        createORASImportRow({
          assessment_score: "15",
          oras_last_updated: LATER_ORAS_SYNC_DATE,
        }),
      ]);

      const sar = await findSAR();
      expect(sar?.ORASLastUpdatedAt).toEqual(LATER_ORAS_SYNC_DATE);
      expect(await findDataUpdatedEvents(testPrismaClient)).toEqual([
        expect.objectContaining({
          type: SAREventType.DataUpdatedORAS,
          sentencingAssessmentReportId: sar?.id,
        }),
      ]);
    });

    test("should not log an event or move ORASLastUpdatedAt when a re-import changes nothing", async () => {
      await importExistingSAR(createORASImportRow());

      // A later ORAS sync with the same data
      await importSARs([
        createORASImportRow({ oras_last_updated: LATER_ORAS_SYNC_DATE }),
      ]);

      expect((await findSAR())?.ORASLastUpdatedAt).toEqual(ORAS_SYNC_DATE);
      expect(await findDataUpdatedEvents(testPrismaClient)).toEqual([]);
    });

    test("should not log an ORAS event for ORAS data the officer entered", async () => {
      await createSAR({ ORASEnteredManually: true, assessmentScore: 7 });

      await importSARs([createORASImportRow()]);

      expect((await findSAR())?.assessmentScore).toBe(7);
      expect(
        await findDataUpdatedEvents(
          testPrismaClient,
          SAREventType.DataUpdatedORAS,
        ),
      ).toEqual([]);
    });

    test("should not update or log an event for a locked SAR", async () => {
      const lockedAt = new Date("2026-09-15T00:00:00.000Z");
      await createSAR({ lockedAt, completionDate: lockedAt, dueDate: null });

      await importSARs([
        createSARImportRow({ completion_date: lockedAt, due_date: DUE_DATE }),
      ]);

      expect((await findSAR())?.dueDate).toBeNull();
      expect(await findDataUpdatedEvents(testPrismaClient)).toEqual([]);
    });

    test("should log an OPII event for a locked SAR reopened in MO", async () => {
      const lockedAt = new Date("2026-09-15T00:00:00.000Z");
      await createSAR({ lockedAt, completionDate: lockedAt });

      await importSARs([createSARImportRow()]);

      expect(
        await findDataUpdatedEvents(
          testPrismaClient,
          SAREventType.DataUpdatedOPII,
        ),
      ).toHaveLength(1);
    });

    test("should log an ORAS event for a completed SAR the user unlocked", async () => {
      const completionDate = new Date("2026-09-15T00:00:00.000Z");
      await createSAR({
        isManuallyUnlocked: true,
        completionDate,
        assessmentScore: 7,
      });

      await importSARs([
        createORASImportRow({ completion_date: completionDate }),
      ]);

      expect(
        await findDataUpdatedEvents(
          testPrismaClient,
          SAREventType.DataUpdatedORAS,
        ),
      ).toHaveLength(1);
    });

    test("should not log a second event of a type a SAR already got in this run", async () => {
      await createSAR({
        events: {
          create: {
            type: SAREventType.DataUpdatedOPII,
            actorType: SAREventActorType.System,
          },
        },
      });

      await importSARs([createSARImportRow({ due_date: DUE_DATE })]);

      expect(
        await findDataUpdatedEvents(
          testPrismaClient,
          SAREventType.DataUpdatedOPII,
        ),
      ).toHaveLength(1);
    });

    test("should log an event for a SAR whose last one of that type is from an earlier run", async () => {
      await createSAR({
        events: {
          create: {
            type: SAREventType.DataUpdatedOPII,
            actorType: SAREventActorType.System,
            occurredAt: BEFORE_IMPORT_RUN,
          },
        },
      });

      await importSARs([createSARImportRow({ due_date: DUE_DATE })]);

      expect(
        await findDataUpdatedEvents(
          testPrismaClient,
          SAREventType.DataUpdatedOPII,
        ),
      ).toHaveLength(2);
    });
  });
});
