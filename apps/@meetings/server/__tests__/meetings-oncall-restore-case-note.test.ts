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

import { describe, expect, test, vi } from "vitest";

import { PrismaClient } from "~@meetings/prisma/client";
import {
  generatedCaseNoteFromExecutions,
  previewCaseNoteRestore,
  restoreCaseNote,
} from "~@meetings/server/scripts/meetings-oncall/restore-case-note";

const GENERATED_NOTE =
  "CONTACT TYPE:\nOffice visit.\n\nSUMMARY:\nClient reported starting a new job at a warehouse.";

function drafting(attemptNumber: number, outputData: unknown) {
  return {
    agentType: "DRAFTING" as const,
    attemptNumber,
    outputData: outputData as never,
  };
}

describe("generatedCaseNoteFromExecutions", () => {
  test("takes the newest drafting attempt, matching what the pipeline wrote", () => {
    const result = generatedCaseNoteFromExecutions([
      drafting(1, { caseNote: "first draft", staffFeedback: {} }),
      drafting(2, { caseNote: GENERATED_NOTE, staffFeedback: {} }),
    ]);

    expect(result).toEqual({ caseNote: GENERATED_NOTE, attemptNumber: 2 });
  });

  test("skips attempts whose call threw and stored empty output", () => {
    const result = generatedCaseNoteFromExecutions([
      drafting(1, { caseNote: GENERATED_NOTE, staffFeedback: {} }),
      drafting(2, {}),
    ]);

    expect(result?.attemptNumber).toBe(1);
  });

  test("ignores non-drafting executions", () => {
    const result = generatedCaseNoteFromExecutions([
      {
        agentType: "EXTRACTION",
        attemptNumber: 1,
        outputData: { caseNote: "not a case note" },
      },
    ]);

    expect(result).toBeUndefined();
  });
});

function fakePrisma(
  meeting: {
    caseNote: string | null;
    caseNoteEditedAt: Date | null;
    notetakingPipelineRunId: string | null;
  },
  latestApproval: "APPROVED" | "UNAPPROVED" | null = null,
) {
  const updateMany = vi.fn(async ({ where, data }) => {
    const matches =
      where.notetakingPipelineRunId.equals ===
        meeting.notetakingPipelineRunId &&
      (where.caseNoteEditedAt.equals?.getTime() ?? null) ===
        (meeting.caseNoteEditedAt?.getTime() ?? null);
    if (matches) Object.assign(meeting, data);
    return { count: matches ? 1 : 0 };
  });

  const prisma = {
    $transaction: vi.fn(async (fn) => fn(prisma)),
    meeting: {
      findUnique: vi.fn(async () => ({ ...meeting })),
      updateMany,
    },
    noteApproval: {
      findFirst: vi.fn(async () =>
        latestApproval ? { value: latestApproval } : null,
      ),
    },
    notetakingPipelineRun: {
      findUnique: vi.fn(async ({ where }) => ({
        id: where.id,
        status: "SUCCESS",
        agentExecutions: [
          drafting(1, { caseNote: GENERATED_NOTE, staffFeedback: {} }),
        ],
      })),
    },
  };
  return { prisma: prisma as unknown as PrismaClient, meeting, updateMany };
}

describe("restoreCaseNote", () => {
  const editedAt = new Date("2026-11-16T15:56:44Z");

  test("copies the generated note back and clears caseNoteEditedAt", async () => {
    const { prisma, meeting } = fakePrisma({
      caseNote: "\n\n",
      caseNoteEditedAt: editedAt,
      notetakingPipelineRunId: "run-1",
    });

    const preview = await previewCaseNoteRestore(prisma, "meeting-1");
    expect(preview.alreadyRestored).toBe(false);

    const restored = await restoreCaseNote(prisma, "meeting-1", {
      pipelineRunId: preview.pipelineRunId,
      caseNoteEditedAt: preview.caseNoteEditedAt,
    });

    expect(meeting.caseNote).toBe(GENERATED_NOTE);
    expect(meeting.caseNoteEditedAt).toBeNull();
    expect(restored.alreadyRestored).toBe(true);
  });

  test("writes nothing if the officer edited the note after the preview", async () => {
    const { prisma, meeting } = fakePrisma({
      caseNote: "\n\n",
      caseNoteEditedAt: editedAt,
      notetakingPipelineRunId: "run-1",
    });
    const preview = await previewCaseNoteRestore(prisma, "meeting-1");

    meeting.caseNote = "Officer's rewritten note";
    meeting.caseNoteEditedAt = new Date("2026-11-17T09:00:00Z");

    await expect(
      restoreCaseNote(prisma, "meeting-1", {
        pipelineRunId: preview.pipelineRunId,
        caseNoteEditedAt: preview.caseNoteEditedAt,
      }),
    ).rejects.toThrow(/changed since the preview/);
    expect(meeting.caseNote).toBe("Officer's rewritten note");
  });

  test("refuses a case note the officer has approved", async () => {
    const { prisma, meeting, updateMany } = fakePrisma(
      {
        caseNote: "Officer's edited note",
        caseNoteEditedAt: editedAt,
        notetakingPipelineRunId: "run-1",
      },
      "APPROVED",
    );
    const preview = await previewCaseNoteRestore(prisma, "meeting-1");
    expect(preview.caseNoteApproved).toBe(true);

    await expect(
      restoreCaseNote(prisma, "meeting-1", {
        pipelineRunId: preview.pipelineRunId,
        caseNoteEditedAt: preview.caseNoteEditedAt,
      }),
    ).rejects.toThrow(/approved/);
    expect(updateMany).not.toHaveBeenCalled();
    expect(meeting.caseNote).toBe("Officer's edited note");
  });

  test("allows a restore once the officer has unapproved the note", async () => {
    const { prisma, meeting } = fakePrisma(
      {
        caseNote: "\n\n",
        caseNoteEditedAt: editedAt,
        notetakingPipelineRunId: "run-1",
      },
      "UNAPPROVED",
    );

    await restoreCaseNote(prisma, "meeting-1", {
      pipelineRunId: "run-1",
      caseNoteEditedAt: editedAt,
    });

    expect(meeting.caseNote).toBe(GENERATED_NOTE);
  });

  test("refuses a meeting with no notetaking run", async () => {
    const { prisma, updateMany } = fakePrisma({
      caseNote: null,
      caseNoteEditedAt: null,
      notetakingPipelineRunId: null,
    });

    await expect(previewCaseNoteRestore(prisma, "meeting-1")).rejects.toThrow(
      /no notetaking run/,
    );
    expect(updateMany).not.toHaveBeenCalled();
  });
});
