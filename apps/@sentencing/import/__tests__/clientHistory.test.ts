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

import { CLIENT_HISTORY_FILE_NAME } from "~@sentencing/import/constants";
import { clientHistoryImportSchema } from "~@sentencing/import/models";
import { testPrismaClient } from "~@sentencing/import/test/setup";
import { createSAR, fakeClient } from "~@sentencing/import/test/setup/seed";
import {
  BEFORE_IMPORT_RUN,
  findDataUpdatedEvents,
  importFile,
  ImportRowOverrides,
} from "~@sentencing/import/test/setup/utils";
import {
  StateCode,
  TreatmentProgramCategory,
} from "~@sentencing/prisma/client";

const COMPLETED_ON = new Date("2025-06-01T00:00:00.000Z");
const EMPLOYMENT_START = new Date("2024-01-01T00:00:00.000Z");
const EMPLOYMENT_END = new Date("2025-01-01T00:00:00.000Z");

/** A row for the seeded client. Tests pass the fields they care about. */
function createClientHistoryImportRow(
  overrides: ImportRowOverrides<typeof clientHistoryImportSchema> = {},
) {
  return {
    state_code: StateCode.US_MO,
    client_external_id: fakeClient.externalId,
    ...overrides,
  };
}

const completedProgram = {
  category: "COGNITIVE",
  program_name: "Thinking for a Change",
  start_date: "2025-01-01",
  completion_date: COMPLETED_ON,
};

const job = {
  employer_name: "New Employer",
  start_date: EMPLOYMENT_START,
  end_date: EMPLOYMENT_END,
};

async function importClientHistory(rows: unknown[]) {
  await importFile(CLIENT_HISTORY_FILE_NAME, rows, StateCode.US_MO);
}

function findEmploymentHistory(sentencingAssessmentReportId: string) {
  return testPrismaClient.employmentHistory.findMany({
    where: { sentencingAssessmentReportId },
    orderBy: { employerName: "asc" },
  });
}

describe("import client history data", () => {
  describe("completed programs", () => {
    test("should create completed programs for existing clients", async () => {
      await importClientHistory([
        createClientHistoryImportRow({
          completed_programs: [completedProgram],
        }),
      ]);

      expect(await testPrismaClient.dOCTreatmentHistory.findMany()).toEqual([
        expect.objectContaining({
          clientExternalId: fakeClient.externalId,
          programCategory: TreatmentProgramCategory.Cognitive,
          programName: completedProgram.program_name,
          completedOn: COMPLETED_ON,
        }),
      ]);
    });

    test("should update a program's category instead of duplicating it on re-import", async () => {
      await testPrismaClient.dOCTreatmentHistory.create({
        data: {
          clientExternalId: fakeClient.externalId,
          programCategory: TreatmentProgramCategory.Education,
          programName: completedProgram.program_name,
          completedOn: COMPLETED_ON,
        },
      });

      await importClientHistory([
        createClientHistoryImportRow({
          completed_programs: [completedProgram],
        }),
      ]);

      expect(await testPrismaClient.dOCTreatmentHistory.findMany()).toEqual([
        expect.objectContaining({
          programCategory: TreatmentProgramCategory.Cognitive,
        }),
      ]);
    });

    test("should skip rows for clients that aren't in the database", async () => {
      await importClientHistory([
        createClientHistoryImportRow({
          client_external_id: "unknown-client-ext-id",
          completed_programs: [completedProgram],
        }),
      ]);

      expect(await testPrismaClient.dOCTreatmentHistory.count()).toBe(0);
    });

    test("should keep a program's category when it's missing from the import", async () => {
      await testPrismaClient.dOCTreatmentHistory.create({
        data: {
          clientExternalId: fakeClient.externalId,
          programCategory: TreatmentProgramCategory.Education,
          programName: completedProgram.program_name,
          completedOn: COMPLETED_ON,
        },
      });

      await importClientHistory([
        createClientHistoryImportRow({
          completed_programs: [{ ...completedProgram, category: undefined }],
        }),
      ]);

      expect(await testPrismaClient.dOCTreatmentHistory.findMany()).toEqual([
        expect.objectContaining({
          programCategory: TreatmentProgramCategory.Education,
        }),
      ]);
    });

    test("should create one program when the same program appears in two rows, keeping the later row", async () => {
      await importClientHistory([
        createClientHistoryImportRow({
          completed_programs: [{ ...completedProgram, category: "EDUCATION" }],
        }),
        createClientHistoryImportRow({
          completed_programs: [completedProgram],
        }),
      ]);

      expect(await testPrismaClient.dOCTreatmentHistory.findMany()).toEqual([
        expect.objectContaining({
          programCategory: TreatmentProgramCategory.Cognitive,
        }),
      ]);
    });

    test("should update the same program when it repeats in a later batch", async () => {
      // 1,001 rows splits the file into two batches, with the program in the
      // first row and the last.
      const emptyRows = Array.from({ length: 999 }, () =>
        createClientHistoryImportRow(),
      );
      await importClientHistory([
        createClientHistoryImportRow({
          completed_programs: [{ ...completedProgram, category: "EDUCATION" }],
        }),
        ...emptyRows,
        createClientHistoryImportRow({
          completed_programs: [completedProgram],
        }),
      ]);

      expect(await testPrismaClient.dOCTreatmentHistory.findMany()).toEqual([
        expect.objectContaining({
          programCategory: TreatmentProgramCategory.Cognitive,
        }),
      ]);
    });
  });

  describe("employment history", () => {
    test("should replace imported employment history and keep entries the officer added", async () => {
      const sar = await createSAR(testPrismaClient, {
        employmentHistories: {
          create: [
            { employerName: "Old Employer", importedFromDOC: true },
            { employerName: "Officer Added Employer", importedFromDOC: false },
          ],
        },
      });

      await importClientHistory([
        createClientHistoryImportRow({ employment_history: [job] }),
      ]);

      expect(await findEmploymentHistory(sar.id)).toEqual([
        expect.objectContaining({
          employerName: "New Employer",
          startDate: EMPLOYMENT_START,
          endDate: EMPLOYMENT_END,
          importedFromDOC: true,
          verifiedByReportAuthor: true,
        }),
        expect.objectContaining({
          employerName: "Officer Added Employer",
          importedFromDOC: false,
        }),
      ]);
    });

    test("should copy employment history to each of the client's open SARs", async () => {
      const firstSAR = await createSAR(testPrismaClient);
      const secondSAR = await createSAR(testPrismaClient, {
        externalId: "sar-ext-2",
      });

      await importClientHistory([
        createClientHistoryImportRow({ employment_history: [job] }),
      ]);

      const newEmployer = [
        expect.objectContaining({ employerName: "New Employer" }),
      ];
      expect(await findEmploymentHistory(firstSAR.id)).toEqual(newEmployer);
      expect(await findEmploymentHistory(secondSAR.id)).toEqual(newEmployer);
    });

    test("should give each client's SARs their own employment history", async () => {
      await testPrismaClient.client.create({
        data: {
          ...fakeClient,
          externalId: "client-ext-2",
          pseudonymizedId: "client-pid-2",
        },
      });
      const firstSAR = await createSAR(testPrismaClient);
      const secondSAR = await createSAR(testPrismaClient, {
        externalId: "sar-ext-2",
        client: { connect: { externalId: "client-ext-2" } },
      });

      await importClientHistory([
        createClientHistoryImportRow({ employment_history: [job] }),
        createClientHistoryImportRow({
          client_external_id: "client-ext-2",
          employment_history: [{ ...job, employer_name: "Other Employer" }],
        }),
      ]);

      expect(await findEmploymentHistory(firstSAR.id)).toEqual([
        expect.objectContaining({ employerName: "New Employer" }),
      ]);
      expect(await findEmploymentHistory(secondSAR.id)).toEqual([
        expect.objectContaining({ employerName: "Other Employer" }),
      ]);
    });

    test("should keep a client's employment history when a later row for them has none", async () => {
      const sar = await createSAR(testPrismaClient);

      await importClientHistory([
        createClientHistoryImportRow({ employment_history: [job] }),
        createClientHistoryImportRow({ employment_history: null }),
      ]);

      expect(await findEmploymentHistory(sar.id)).toEqual([
        expect.objectContaining({ employerName: "New Employer" }),
      ]);
    });

    test.each([
      [
        "the officer has edited it",
        { hasManuallyUpdatedEmploymentHistory: true },
      ],
      ["the SAR is locked", { lockedAt: new Date("2026-01-01T00:00:00.000Z") }],
    ])(
      "should not add, update, or delete employment history once %s",
      async (_, sarFields) => {
        const sar = await createSAR(testPrismaClient, {
          ...sarFields,
          employmentHistories: {
            create: [
              {
                employerName: "Officer Added Employer",
                importedFromDOC: false,
              },
              // Even entries from an earlier import are left alone.
              { employerName: "Old Employer", importedFromDOC: true },
            ],
          },
        });
        const before = await findEmploymentHistory(sar.id);
        expect(before).toHaveLength(2);

        await importClientHistory([
          createClientHistoryImportRow({ employment_history: [job] }),
        ]);

        expect(await findEmploymentHistory(sar.id)).toEqual(before);
      },
    );
  });

  describe("data update events", () => {
    const otherJob = {
      employer_name: "Other Employer",
      start_date: EMPLOYMENT_END,
      end_date: COMPLETED_ON,
    };

    test("should not log an event for a SAR created in this run", async () => {
      await createSAR(testPrismaClient);

      await importClientHistory([
        createClientHistoryImportRow({
          completed_programs: [completedProgram],
          employment_history: [job],
        }),
      ]);

      expect(await findDataUpdatedEvents(testPrismaClient)).toEqual([]);
    });

    test("should log one MOCIS event when a SAR's programs and employment history both change", async () => {
      const sar = await createSAR(testPrismaClient, {
        createdAt: BEFORE_IMPORT_RUN,
      });

      await importClientHistory([
        createClientHistoryImportRow({
          completed_programs: [completedProgram],
          employment_history: [job],
        }),
      ]);

      expect(await findDataUpdatedEvents(testPrismaClient)).toEqual([
        expect.objectContaining({ sentencingAssessmentReportId: sar.id }),
      ]);
    });

    test("should not log a program event for a locked SAR", async () => {
      await createSAR(testPrismaClient, {
        lockedAt: new Date("2026-01-01T00:00:00.000Z"),
      });

      await importClientHistory([
        createClientHistoryImportRow({
          completed_programs: [completedProgram],
        }),
      ]);

      expect(await findDataUpdatedEvents(testPrismaClient)).toEqual([]);
    });

    test("should not log an event when a re-import changes nothing", async () => {
      await createSAR(testPrismaClient, {
        createdAt: BEFORE_IMPORT_RUN,
      });
      const row = createClientHistoryImportRow({
        completed_programs: [completedProgram],
        employment_history: [job],
      });
      await importClientHistory([row]);
      // Cleared so the recent-event check can't hide a second event
      await testPrismaClient.sAREvent.deleteMany();

      await importClientHistory([row]);

      expect(await findDataUpdatedEvents(testPrismaClient)).toEqual([]);
    });

    test("should not log an event when a program's category is missing from the import", async () => {
      await createSAR(testPrismaClient, {
        createdAt: BEFORE_IMPORT_RUN,
      });
      await importClientHistory([
        createClientHistoryImportRow({
          completed_programs: [completedProgram],
        }),
      ]);
      await testPrismaClient.sAREvent.deleteMany();

      await importClientHistory([
        createClientHistoryImportRow({
          completed_programs: [{ ...completedProgram, category: undefined }],
        }),
      ]);

      expect(await findDataUpdatedEvents(testPrismaClient)).toEqual([]);
    });

    test("should not log an event when employment history arrives in a different order", async () => {
      await createSAR(testPrismaClient, {
        createdAt: BEFORE_IMPORT_RUN,
      });
      await importClientHistory([
        createClientHistoryImportRow({ employment_history: [job, otherJob] }),
      ]);
      await testPrismaClient.sAREvent.deleteMany();

      await importClientHistory([
        createClientHistoryImportRow({ employment_history: [otherJob, job] }),
      ]);

      expect(await findDataUpdatedEvents(testPrismaClient)).toEqual([]);
    });

    test("should log an event when an employer changes", async () => {
      const sar = await createSAR(testPrismaClient, {
        createdAt: BEFORE_IMPORT_RUN,
      });
      await importClientHistory([
        createClientHistoryImportRow({ employment_history: [job] }),
      ]);
      await testPrismaClient.sAREvent.deleteMany();

      await importClientHistory([
        createClientHistoryImportRow({ employment_history: [otherJob] }),
      ]);

      expect(await findDataUpdatedEvents(testPrismaClient)).toEqual([
        expect.objectContaining({ sentencingAssessmentReportId: sar.id }),
      ]);
    });
  });
});
