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

import {
  INSIGHTS_FILE_NAME,
  TIME_SERVED_FILE_NAME,
} from "~@sentencing/import/constants";
import {
  insightImportSchema,
  timeServedImportSchema,
} from "~@sentencing/import/models";
import {
  createFakeDispositionsForImport,
  createFakeRecidivismSeriesForImport,
} from "~@sentencing/import/test/common/utils";
import { testPrismaClient } from "~@sentencing/import/test/setup";
import { createSAR, fakeClient } from "~@sentencing/import/test/setup/seed";
import {
  BEFORE_IMPORT_RUN,
  findDataUpdatedEvents,
  importFile,
  ImportRowOverrides,
} from "~@sentencing/import/test/setup/utils";
import {
  DomainRiskLevel,
  Prisma,
  SAREventType,
  StateCode,
} from "~@sentencing/prisma/client";

const OFFENSE_NAME = "mo-offense";

/** An insight row for the seeded client's gender, in the MODERATE (bucket 1)
 * cohort. Build it once per test, so importing it twice imports identical
 * data. */
function createInsightImportRow(
  overrides: ImportRowOverrides<typeof insightImportSchema> = {},
) {
  return {
    state_code: StateCode.US_MO,
    gender: fakeClient.gender,
    assessment_score_bucket_start: 1,
    assessment_score_bucket_end: 1,
    most_severe_description: OFFENSE_NAME,
    recidivism_rollup: JSON.stringify({ state_code: StateCode.US_MO }),
    recidivism_num_records: 20,
    recidivism_series: createFakeRecidivismSeriesForImport([
      { sentence_type: "Probation" },
    ]),
    disposition_num_records: 10,
    dispositions: createFakeDispositionsForImport([
      { sentence_type: "Probation" },
    ]),
    ...overrides,
  };
}

// The HIGH risk level's bucket, a different cohort than the default row
const HIGH_BUCKET = {
  assessment_score_bucket_start: 2,
  assessment_score_bucket_end: 2,
};

/** A time served row for the same cohort as createInsightImportRow. */
function createTimeServedImportRow(
  overrides: ImportRowOverrides<typeof timeServedImportSchema> = {},
) {
  return {
    state_code: StateCode.US_MO,
    most_severe_description: OFFENSE_NAME,
    sex: fakeClient.gender,
    assessment_level: "MEDIUM",
    n_all: 100,
    avg_sentence_length_yrs: 4.5,
    avg_credit_days: 30,
    n_elapsed: 80,
    avg_pct_served: 0.6,
    ci95: 5,
    ...overrides,
  };
}

/** Imports the insight and time served files in the order a run does. */
async function importRun({
  insights,
  timeServed = [],
}: {
  insights: unknown[];
  timeServed?: unknown[];
}) {
  await importFile(INSIGHTS_FILE_NAME, insights, StateCode.US_MO);
  await importFile(TIME_SERVED_FILE_NAME, timeServed, StateCode.US_MO);
}

/** An unlocked, assessed SAR whose insight is the MODERATE cohort above,
 * created before the import ran so the import's changes to it log events. */
function createSARWithInsight(
  data: Partial<Prisma.SentencingAssessmentReportCreateInput> = {},
) {
  return createSAR(testPrismaClient, {
    createdAt: BEFORE_IMPORT_RUN,
    mostSevereOffenseName: OFFENSE_NAME,
    assessmentRiskLevel: DomainRiskLevel.MODERATE,
    assessmentDate: new Date("2026-09-01T00:00:00.000Z"),
    ...data,
  });
}

/** The Insights events the import should have logged, one for each of sarIds */
function insightEventsFor(...sarIds: string[]) {
  return sarIds.map((sarId) =>
    expect.objectContaining({
      type: SAREventType.DataUpdatedInsights,
      sentencingAssessmentReportId: sarId,
    }),
  );
}

describe("SAR insight events", () => {
  test("should not log an event when nothing a SAR shows changes", async () => {
    const run = {
      insights: [createInsightImportRow()],
      timeServed: [createTimeServedImportRow()],
    };
    await importRun(run);
    await createSARWithInsight();

    await importRun(run);

    expect(await findDataUpdatedEvents(testPrismaClient)).toEqual([]);
  });

  test("should not log an event when only the recidivism data changes", async () => {
    const insight = createInsightImportRow();
    const timeServed = [createTimeServedImportRow()];
    await importRun({ insights: [insight], timeServed });
    await createSARWithInsight();

    await importRun({
      insights: [{ ...insight, recidivism_num_records: 40 }],
      timeServed,
    });

    expect(await findDataUpdatedEvents(testPrismaClient)).toEqual([]);
  });

  test("should log one event when a SAR's sentence distribution changes", async () => {
    const insight = createInsightImportRow();
    const timeServed = [createTimeServedImportRow()];
    await importRun({ insights: [insight], timeServed });
    const sar = await createSARWithInsight();

    await importRun({
      insights: [{ ...insight, disposition_num_records: 12 }],
      timeServed,
    });

    expect(await findDataUpdatedEvents(testPrismaClient)).toEqual(
      insightEventsFor(sar.id),
    );
  });

  test("should log an event when a SAR's time served changes", async () => {
    const insights = [createInsightImportRow()];
    await importRun({ insights, timeServed: [createTimeServedImportRow()] });
    const sar = await createSARWithInsight();

    await importRun({
      insights,
      timeServed: [createTimeServedImportRow({ avg_pct_served: 0.7 })],
    });

    expect(await findDataUpdatedEvents(testPrismaClient)).toEqual(
      insightEventsFor(sar.id),
    );
  });

  test("should log an event when a SAR without an insight gets one", async () => {
    // Only another cohort's insight, so the SAR has none yet
    const otherInsight = createInsightImportRow(HIGH_BUCKET);
    await importRun({ insights: [otherInsight] });
    const sar = await createSARWithInsight();

    await importRun({
      insights: [otherInsight, createInsightImportRow()],
    });

    expect(await findDataUpdatedEvents(testPrismaClient)).toEqual(
      insightEventsFor(sar.id),
    );
  });

  test("should still log an event when the time served import fails partway", async () => {
    const insights = [createInsightImportRow()];
    await importRun({ insights, timeServed: [createTimeServedImportRow()] });
    const sar = await createSARWithInsight();

    await expect(
      importRun({
        insights,
        timeServed: [
          createTimeServedImportRow({ avg_pct_served: 0.7 }),
          // A count too large for the database's integer column passes the
          // file's schema, so the load fails after the SAR's insight changes
          createTimeServedImportRow({
            assessment_level: "HIGH",
            n_elapsed: 2_147_483_648,
          }),
        ],
      }),
    ).rejects.toThrow();

    expect(await findDataUpdatedEvents(testPrismaClient)).toEqual(
      insightEventsFor(sar.id),
    );
  });

  test("should log an event when a SAR's insight is removed", async () => {
    await importRun({ insights: [createInsightImportRow()] });
    const sar = await createSARWithInsight();

    // A different bucket, so the SAR's insight is missing from this import
    await importRun({
      insights: [createInsightImportRow(HIGH_BUCKET)],
    });

    expect(await findDataUpdatedEvents(testPrismaClient)).toEqual(
      insightEventsFor(sar.id),
    );
  });

  test("should not log an event for a time-served-only insight the import recreates unchanged", async () => {
    // The insights file has no row for the SAR's cohort, so each run deletes
    // the insight time served created and time served creates it again
    const run = {
      insights: [createInsightImportRow(HIGH_BUCKET)],
      timeServed: [createTimeServedImportRow()],
    };
    await importRun(run);
    await createSARWithInsight();

    await importRun(run);

    expect(await findDataUpdatedEvents(testPrismaClient)).toEqual([]);
  });

  test("should not log an event for a locked SAR", async () => {
    const insight = createInsightImportRow();
    await importRun({ insights: [insight] });
    await createSARWithInsight({
      lockedAt: new Date("2026-09-15T00:00:00.000Z"),
    });

    await importRun({
      insights: [{ ...insight, disposition_num_records: 12 }],
    });

    expect(await findDataUpdatedEvents(testPrismaClient)).toEqual([]);
  });

  test("should not log an event for a SAR whose insight didn't change", async () => {
    const insight = createInsightImportRow();
    await importRun({ insights: [insight] });
    // HIGH looks up the insight for bucket 2, not the one that changes
    await createSARWithInsight({ assessmentRiskLevel: DomainRiskLevel.HIGH });

    await importRun({
      insights: [{ ...insight, disposition_num_records: 12 }],
    });

    expect(await findDataUpdatedEvents(testPrismaClient)).toEqual([]);
  });
});
