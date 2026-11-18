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

import { randomUUID } from "node:crypto";

import _ from "lodash";
import { z } from "zod";

import { clientHistoryImportSchema } from "~@sentencing/import/models";
import {
  bulkUpsert,
  chunkForStatement,
  inBatches,
} from "~@sentencing/import/utils/batching";
import { logDataUpdatedEvents } from "~@sentencing/import/utils/events";
import { PrismaClient, SAREventType } from "~@sentencing/prisma/client";

type EmploymentHistoryRow = NonNullable<
  z.infer<typeof clientHistoryImportSchema>["employment_history"]
>[number];

// A client's program is identified by its name and completion date.
const programKey = (
  clientExternalId: string,
  programName: string | null,
  completedOn: Date | null,
) => `${clientExternalId}|${programName}|${completedOn?.toISOString()}`;

// Sorts jobs so the order they arrive in doesn't count as a change
const EMPLOYMENT_HISTORY_ORDER = ["startDate", "employerName", "endDate"];

/**
 * Replaces the imported employment history on each client's SARs, and returns
 * the IDs of the SARs whose jobs changed. Skips reports whose employment
 * history the officer has edited, and locked reports, which keep the jobs they
 * had when they locked.
 */
async function loadEmploymentHistory(
  prismaClient: PrismaClient,
  jobsByClient: Map<string, EmploymentHistoryRow[]>,
): Promise<string[]> {
  if (jobsByClient.size === 0) return [];

  const sars = await prismaClient.sentencingAssessmentReport.findMany({
    where: {
      clientId: { in: [...jobsByClient.keys()] },
      hasManuallyUpdatedEmploymentHistory: false,
      lockedAt: null,
    },
    select: {
      id: true,
      clientId: true,
      employmentHistories: {
        where: { importedFromDOC: true },
        omit: { id: true, createdAt: true, updatedAt: true },
      },
    },
  });
  if (sars.length === 0) return [];

  const changedSarIds: string[] = [];

  const newEmploymentHistory = sars.flatMap((sar) => {
    const jobs = (jobsByClient.get(sar.clientId) ?? []).map((job) => ({
      sentencingAssessmentReportId: sar.id,
      employerName: job.employer_name,
      startDate: job.start_date,
      endDate: job.end_date,
      verifiedByReportAuthor: true,
      importedFromDOC: true,
    }));

    if (
      !_.isEqual(
        _.sortBy(sar.employmentHistories, EMPLOYMENT_HISTORY_ORDER),
        _.sortBy(jobs, EMPLOYMENT_HISTORY_ORDER),
      )
    ) {
      changedSarIds.push(sar.id);
    }
    return jobs;
  });

  // One transaction, so a report never shows its imported jobs half replaced.
  await prismaClient.$transaction([
    ...chunkForStatement(
      sars.map(({ id }) => id),
      1,
    ).map((sarIds) =>
      prismaClient.employmentHistory.deleteMany({
        where: {
          sentencingAssessmentReportId: { in: sarIds },
          importedFromDOC: true,
        },
      }),
    ),
    ...chunkForStatement(newEmploymentHistory, 6).map((chunk) =>
      prismaClient.employmentHistory.createMany({ data: chunk }),
    ),
  ]);

  return changedSarIds;
}

export async function transformAndLoadClientHistoryData(
  prismaClient: PrismaClient,
  data: AsyncGenerator<z.infer<typeof clientHistoryImportSchema>>,
) {
  const clientExternalIds = new Set(
    (
      await prismaClient.client.findMany({
        select: { externalId: true },
      })
    ).map(({ externalId }) => externalId),
  );

  // New programs are added as they're written, so a program repeated in a
  // later batch updates the same row.
  const existingProgramsByKey = new Map(
    (
      await prismaClient.dOCTreatmentHistory.findMany({
        select: {
          id: true,
          clientExternalId: true,
          programName: true,
          completedOn: true,
          programCategory: true,
        },
      })
    ).map((program) => [
      programKey(
        program.clientExternalId,
        program.programName,
        program.completedOn,
      ),
      _.pick(program, ["id", "programCategory"]),
    ]),
  );

  for await (const batch of inBatches(data)) {
    const rows = batch.filter((treatmentData) => {
      if (!clientExternalIds.has(treatmentData.client_external_id)) {
        console.warn(
          `Skipping client history for client ${treatmentData.client_external_id}: client not found`,
        );
        return false;
      }
      return true;
    });

    // Keyed by program, so a later row for the same program wins.
    const programsByKey = new Map(
      rows.flatMap((treatmentData) =>
        (treatmentData.completed_programs ?? []).map(
          (program) =>
            [
              programKey(
                treatmentData.client_external_id,
                program.program_name,
                program.completion_date,
              ),
              {
                clientExternalId: treatmentData.client_external_id,
                ...program,
              },
            ] as const,
        ),
      ),
    );

    // Clients with a new program, or with a program whose category changes
    const updatedClientExternalIds = new Set<string>();

    const programRows = [...programsByKey].map(([key, program]) => {
      const existingProgram = existingProgramsByKey.get(key);
      // A missing category keeps the current one, so it isn't a change
      const programChanged =
        !existingProgram ||
        (program.category !== undefined &&
          program.category !== existingProgram.programCategory);
      if (programChanged) {
        updatedClientExternalIds.add(program.clientExternalId);
      }
      const id = existingProgram?.id ?? randomUUID();
      existingProgramsByKey.set(key, {
        id,
        programCategory:
          program.category ?? existingProgram?.programCategory ?? null,
      });
      return {
        id,
        clientExternalId: program.clientExternalId,
        // Prisma sets this automatically, but raw SQL has to set it itself.
        updatedAt: new Date(),
        programCategory: program.category,
        programName: program.program_name,
        completedOn: program.completion_date,
      };
    });

    // Looked up before the programs are written, so a failed lookup can't
    // leave program changes saved without their events.
    const sarsWithUpdatedPrograms =
      updatedClientExternalIds.size > 0
        ? await prismaClient.sentencingAssessmentReport.findMany({
            where: { clientId: { in: [...updatedClientExternalIds] } },
            select: { id: true },
          })
        : [];

    // Existing programs are matched by id, so this updates them in place and
    // inserts the new ones with fresh ids.
    await bulkUpsert(prismaClient, {
      table: "DOCTreatmentHistory",
      rows: programRows,
      conflictColumns: ["id"],
      // A category missing from the import leaves the current one in place.
      keepExistingWhenNull: ["programCategory"],
    });

    // Logged before the employment history loads, so a failure there doesn't
    // drop the events for programs already written. A SAR whose jobs change
    // too gets no second event, since logDataUpdatedEvents skips SARs that
    // already got one in this run.
    await logDataUpdatedEvents(
      prismaClient,
      sarsWithUpdatedPrograms.map(({ id }) => id),
      SAREventType.DataUpdatedMOCIS,
    );

    // A row without employment history leaves the client's in place, so only
    // rows that have it count, and a later row for the same client wins.
    const sarIdsWithUpdatedJobs = await loadEmploymentHistory(
      prismaClient,
      new Map(
        rows.flatMap(({ client_external_id, employment_history }) =>
          employment_history
            ? [[client_external_id, employment_history] as const]
            : [],
        ),
      ),
    );

    await logDataUpdatedEvents(
      prismaClient,
      sarIdsWithUpdatedJobs,
      SAREventType.DataUpdatedMOCIS,
    );
  }
}
