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

import {
  PrismaClient,
  SAREventActorType,
  SAREventType,
} from "~@sentencing/prisma/client";

// When this import run started. Each run is its own process, which loads this
// module before any import begins.
const IMPORT_RUN_START = new Date();

/**
 * Logs an event of eventType for each SAR in sarIds, skipping locked SARs, SARs
 * created in this run, and SARs that already got one of that type in this run.
 * The import writes to a locked SAR only to lock it once it's completed, or to
 * unlock it when MO reopens it, and an unlocked SAR's changes are logged. A new
 * SAR's first data, such as its first charges, isn't an update. Several imports
 * in a run can change the same SAR, and the SAR gets one event of each type.
 */
export async function logDataUpdatedEvents(
  prismaClient: PrismaClient,
  sarIds: string[],
  eventType: SAREventType,
) {
  if (sarIds.length === 0) return;

  const sarsToLog = await prismaClient.sentencingAssessmentReport.findMany({
    where: {
      id: { in: sarIds },
      lockedAt: null,
      createdAt: { lt: IMPORT_RUN_START },
      events: {
        none: { type: eventType, occurredAt: { gte: IMPORT_RUN_START } },
      },
    },
    select: { id: true },
  });

  await prismaClient.sAREvent.createMany({
    data: sarsToLog.map(({ id }) => ({
      type: eventType,
      actorType: SAREventActorType.System,
      sentencingAssessmentReportId: id,
    })),
  });
}
