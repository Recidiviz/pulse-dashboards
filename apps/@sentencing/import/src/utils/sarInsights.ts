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

import _ from "lodash";
import { z } from "zod";

import { insightImportSchema } from "~@sentencing/import/models";
import { chunkForStatement } from "~@sentencing/import/utils/batching";
import { logDataUpdatedEvents } from "~@sentencing/import/utils/events";
import {
  insightKey,
  loadInsightsInBatches,
} from "~@sentencing/import/utils/insights";
import { PrismaClient, SAREventType } from "~@sentencing/prisma/client";
import {
  pickSARInsightFields,
  SAR_INSIGHT_INCLUDE,
  sarInsightKeyFields,
} from "~@sentencing/trpc/routes/common/utils";
import {
  SAR_INSIGHT_LOOKUP_SELECT,
  sarInsightLookup,
} from "~@sentencing/trpc/routes/sar/sar.helpers";

type SARInsightFields = ReturnType<typeof pickSARInsightFields>;

// Query parameters each insight lookup adds: offense, gender, and both buckets
const PARAMS_PER_INSIGHT_KEY = 4;

// What each unlocked SAR's insight showed before this run's insight and time
// served imports changed it, by SAR id. The insight import recreates insights
// without their time served fields, and the time served import fills them back
// in, so comparing right after the insight import would flag nearly every SAR.
// The first of those imports to run records this, and the time served import
// compares against it once it finishes. Both files have to be in the same run,
// with the insight file first.
let sarInsightsBeforeImport: Map<string, SARInsightFields> | undefined;

/**
 * Returns what each unlocked SAR's insight shows, by SAR id. SARs without an
 * insight are left out.
 */
async function readSARInsights(
  prismaClient: PrismaClient,
): Promise<Map<string, SARInsightFields>> {
  const sars = await prismaClient.sentencingAssessmentReport.findMany({
    where: { lockedAt: null },
    select: { id: true, ...SAR_INSIGHT_LOOKUP_SELECT },
  });

  const keyFieldsBySarId = new Map(
    sars.flatMap((sar) => {
      const lookup = sarInsightLookup(sar);
      return lookup ? [[sar.id, sarInsightKeyFields(lookup)] as const] : [];
    }),
  );

  const insightsByKey = new Map<string, SARInsightFields>();
  const keyFields = _.uniqBy([...keyFieldsBySarId.values()], insightKey);
  for (const chunk of chunkForStatement(keyFields, PARAMS_PER_INSIGHT_KEY)) {
    // eslint-disable-next-line no-await-in-loop -- one query at a time keeps load on the database low
    const insights = await prismaClient.insight.findMany({
      where: { OR: chunk },
      include: {
        dispositionData: {
          ...SAR_INSIGHT_INCLUDE.dispositionData,
          // Ordered, so the same dispositions compare equal on both reads
          orderBy: [
            { recommendationType: "asc" },
            { sentenceLengthBucketStart: "asc" },
            { sentenceLengthBucketEnd: "asc" },
          ],
        },
      },
    });
    for (const insight of insights) {
      insightsByKey.set(insightKey(insight), pickSARInsightFields(insight));
    }
  }

  return new Map(
    [...keyFieldsBySarId].flatMap(([sarId, fields]) => {
      const insight = insightsByKey.get(insightKey(fields));
      return insight ? [[sarId, insight] as const] : [];
    }),
  );
}

/**
 * Records what each unlocked SAR's insight shows before the insight and time
 * served imports change it, unless an earlier import in this run already did.
 */
export async function recordSARInsightsBeforeImport(
  prismaClient: PrismaClient,
) {
  sarInsightsBeforeImport ??= await readSARInsights(prismaClient);
}

/**
 * Logs a DataUpdatedInsights event for each SAR whose insight shows something
 * different than it did before this run's insight imports, including a SAR
 * whose insight was added or removed. Only what a SAR shows counts, so an
 * insight the import deletes and recreates with the same data isn't a change.
 */
export async function logSARInsightEvents(prismaClient: PrismaClient) {
  const before = sarInsightsBeforeImport;
  if (!before) return;
  sarInsightsBeforeImport = undefined;

  const after = await readSARInsights(prismaClient);
  const changedSarIds = _.union([...before.keys()], [...after.keys()]).filter(
    (sarId) => !_.isEqual(before.get(sarId), after.get(sarId)),
  );

  await logDataUpdatedEvents(
    prismaClient,
    changedSarIds,
    SAREventType.DataUpdatedInsights,
  );
}

/**
 * Loads SAR insights. SAR doesn't import offenses, so these insights aren't
 * linked to an Offense and are looked up by offense name instead. The time
 * served import, which runs after this, logs the events for what changed.
 */
export async function transformAndLoadSARInsightData(
  prismaClient: PrismaClient,
  data: AsyncGenerator<z.infer<typeof insightImportSchema>>,
) {
  await recordSARInsightsBeforeImport(prismaClient);
  await loadInsightsInBatches(prismaClient, data, { linkToOffense: false });
}
