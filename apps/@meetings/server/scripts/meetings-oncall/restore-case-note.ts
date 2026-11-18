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

/**
 * Restores a meeting's case note from the notetaking run that generated it, for
 * when the note the app shows was cleared or pasted over after generation.
 *
 * Meeting.caseNote holds what the app displays and the user edits. The
 * pipeline's own output stays on the run's DRAFTING agent executions, which
 * user edits never touch, so the generated note can be copied back without
 * reprocessing.
 */

import {
  NotetakingAgentExecution,
  Prisma,
  PrismaClient,
} from "~@meetings/prisma/client";
import { sanitizeForPostgres } from "~@meetings/tasks/llm/evaluation-store";

type DraftingExecution = Pick<
  NotetakingAgentExecution,
  "agentType" | "attemptNumber" | "outputData"
>;

/** What the restore would change, shown to the operator before they apply it. */
export interface CaseNoteRestorePreview {
  pipelineRunId: string;
  pipelineRunStatus: string;
  draftingAttempt: number;
  currentCaseNote: string | null;
  caseNoteEditedAt: Date | null;
  generatedCaseNote: string;
  /** True when the meeting already shows the generated note, unedited. */
  alreadyRestored: boolean;
  /**
   * True when the officer has approved the current case note. Restoring is
   * refused then, since the approval would carry over to a note they never saw.
   */
  caseNoteApproved: boolean;
}

/**
 * Returns whether the case note for this run is approved. As in the app, the
 * newest CASE_NOTE approval row for the run decides it.
 */
async function isCaseNoteApproved(
  prisma: Prisma.TransactionClient,
  meetingId: string,
  pipelineRunId: string,
): Promise<boolean> {
  const latest = await prisma.noteApproval.findFirst({
    where: {
      meetingId: { equals: meetingId },
      pipelineRunId: { equals: pipelineRunId },
      section: "CASE_NOTE",
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { value: true },
  });
  return latest?.value === "APPROVED";
}

function caseNoteOf(outputData: DraftingExecution["outputData"]) {
  if (
    typeof outputData !== "object" ||
    outputData === null ||
    Array.isArray(outputData)
  ) {
    return undefined;
  }
  const { caseNote } = outputData as { caseNote?: unknown };
  return typeof caseNote === "string" ? caseNote : undefined;
}

/**
 * Returns the case note the pipeline wrote to the meeting, which is the newest
 * DRAFTING attempt that produced one, or undefined when none did.
 *
 * The pipeline keeps its last drafting attempt even when that attempt failed
 * validation, so validity is deliberately not checked here. Attempts whose call
 * threw are stored with empty output and are skipped.
 */
export function generatedCaseNoteFromExecutions(
  executions: DraftingExecution[],
): { caseNote: string; attemptNumber: number } | undefined {
  const newestFirst = executions
    .filter((execution) => execution.agentType === "DRAFTING")
    .sort((a, b) => b.attemptNumber - a.attemptNumber);

  for (const execution of newestFirst) {
    const caseNote = caseNoteOf(execution.outputData);
    if (caseNote !== undefined) {
      // The pipeline sanitizes the same way before its meeting write.
      return {
        caseNote: sanitizeForPostgres(caseNote),
        attemptNumber: execution.attemptNumber,
      };
    }
  }
  return undefined;
}

/**
 * Returns what restoring meetingId's case note would change, without writing
 * anything. Throws when the meeting, its run, or a generated note is missing.
 */
export async function previewCaseNoteRestore(
  prisma: Prisma.TransactionClient,
  meetingId: string,
): Promise<CaseNoteRestorePreview> {
  const meeting = await prisma.meeting.findUnique({
    where: { id: meetingId },
    select: {
      caseNote: true,
      caseNoteEditedAt: true,
      notetakingPipelineRunId: true,
    },
  });
  if (!meeting) {
    throw new Error(`Meeting ${meetingId} not found`);
  }
  if (!meeting.notetakingPipelineRunId) {
    throw new Error(
      `Meeting ${meetingId} has no notetaking run to restore from. Reprocess notetaking instead.`,
    );
  }

  const pipelineRun = await prisma.notetakingPipelineRun.findUnique({
    where: { id: meeting.notetakingPipelineRunId },
    select: {
      id: true,
      status: true,
      agentExecutions: {
        where: { agentType: "DRAFTING" },
        select: { agentType: true, attemptNumber: true, outputData: true },
      },
    },
  });
  if (!pipelineRun) {
    throw new Error(
      `Notetaking run ${meeting.notetakingPipelineRunId} for meeting ${meetingId} not found`,
    );
  }

  const generated = generatedCaseNoteFromExecutions(
    pipelineRun.agentExecutions,
  );
  if (!generated) {
    throw new Error(
      `Notetaking run ${pipelineRun.id} has no drafting output with a case note. Reprocess notetaking instead.`,
    );
  }

  return {
    pipelineRunId: pipelineRun.id,
    pipelineRunStatus: pipelineRun.status,
    draftingAttempt: generated.attemptNumber,
    currentCaseNote: meeting.caseNote,
    caseNoteEditedAt: meeting.caseNoteEditedAt,
    generatedCaseNote: generated.caseNote,
    alreadyRestored:
      meeting.caseNote === generated.caseNote &&
      meeting.caseNoteEditedAt === null,
    caseNoteApproved: await isCaseNoteApproved(
      prisma,
      meetingId,
      pipelineRun.id,
    ),
  };
}

/**
 * Copies the generated case note back onto the meeting and clears
 * caseNoteEditedAt, so the note counts as unedited LLM output again.
 *
 * Args:
 *   prisma: client for the meeting's state database.
 *   meetingId: the meeting to restore.
 *   expected: the run id and caseNoteEditedAt from the preview the operator
 *     approved. The write is skipped, and this throws, if either has changed
 *     since, so a regenerate or a fresh user edit is never silently overwritten.
 *
 * Also throws, writing nothing, when the officer has approved the case note.
 */
export async function restoreCaseNote(
  prisma: PrismaClient,
  meetingId: string,
  expected: { pipelineRunId: string; caseNoteEditedAt: Date | null },
): Promise<CaseNoteRestorePreview> {
  return prisma.$transaction(async (tx) => {
    const preview = await previewCaseNoteRestore(tx, meetingId);
    if (preview.caseNoteApproved) {
      throw new Error(
        `The officer has approved the case note for meeting ${meetingId}. Nothing was written; they must unapprove it before it can be restored.`,
      );
    }

    // Each value is wrapped in equals so a non-string value can never be read
    // as a Prisma filter operator.
    const { count } = await tx.meeting.updateMany({
      where: {
        id: { equals: meetingId },
        notetakingPipelineRunId: { equals: expected.pipelineRunId },
        caseNoteEditedAt: { equals: expected.caseNoteEditedAt },
      },
      data: { caseNote: preview.generatedCaseNote, caseNoteEditedAt: null },
    });
    if (count !== 1) {
      throw new Error(
        `Meeting ${meetingId} changed since the preview loaded (its notes were regenerated or edited again). Nothing was written; preview again.`,
      );
    }

    return previewCaseNoteRestore(tx, meetingId);
  });
}
