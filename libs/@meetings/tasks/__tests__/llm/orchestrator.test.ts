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

import { RunTree } from "langsmith";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  MockInstance,
  test,
  vi,
} from "vitest";

import { AgencyConfig } from "~@meetings/config/types";
import type { PrismaClient } from "~@meetings/prisma/client";
import { Client } from "~@meetings/prisma/client";
import { SpecialistCore } from "~@meetings/tasks/llm/agents";
import * as evaluationStore from "~@meetings/tasks/llm/evaluation-store";
import { ProductionPipeline } from "~@meetings/tasks/llm/orchestrator";
import { PIPELINE_VERSION } from "~@meetings/tasks/llm/prompts";
import {
  DraftingOutput,
  ExtractionOutput,
  StaffFeedbackOutput,
  TranscriptInput,
} from "~@meetings/tasks/llm/schemas";
import {
  mockOpenAI,
  mockVertexGemini as mockGemini,
} from "~@meetings/tasks/test/setup";

const { mockSpan, startSpan, setMeasurement } = vi.hoisted(() => {
  const span = { setAttribute: vi.fn(), setStatus: vi.fn(), end: vi.fn() };
  return {
    mockSpan: span,
    startSpan: vi.fn(
      (_options: unknown, callback: (s: typeof span) => unknown) =>
        callback(span),
    ),
    setMeasurement: vi.fn(),
  };
});

vi.mock("@sentry/node", () => ({ startSpan, setMeasurement }));

const spanAttributes = () =>
  Object.fromEntries(mockSpan.setAttribute.mock.calls);

const measurement = (name: string) =>
  vi.mocked(setMeasurement).mock.calls.find(([key]) => key === name)?.[1];

const EMPTY_STAFF_FEEDBACK: StaffFeedbackOutput = {
  whatYouDidWell: [],
  growthOpportunities: [],
};

describe("ProductionPipeline", () => {
  let mockCore: SpecialistCore;
  let mockPrisma: PrismaClient;

  const mockClient: Client = {
    personId: BigInt(67890),
    stablePersonExternalId: "EXT_456",
    stablePersonExternalIdType: "STATE_ID",
    pseudonymizedId: "PSEUDO_123",
    stateCode: "US_NE",
    givenNames: "Jane",
    middleNames: null,
    surname: "Smith",
    suffix: null,
    displayPersonExternalId: "ADC456",
    supervisionType: "PROBATION",
    isActive: true,
    staffEmails: ["fake@fake.com"],
    supervisionLocation: null,
    supervisionLevel: null,
    expirationDate: null,
    lastRiskAssessmentDate: null,
    isSexOffenseCase: null,
    lastCaseNoteDate: null,
    lastCaseNoteAuthor: null,
    lastCaseNoteText: null,
    lastImportedAt: new Date(0),
  };

  const mockAgency: AgencyConfig = {
    name: "Test Probation Department",
    stateCode: "US_XX",
    version: 1,
    baseVersion: 1,
    showTranscriptions: true,
    showCNI: false,
    staffFeedbackEnabled: true,
    audioPlaybackEnabled: false,
    mobileAppEnabled: true,
    successPlannerEnabled: false,
    omsWritebackEnabled: false,
    audioTTLDays: 30,
    transcriptTTLDays: 30,
    meetingTypes: [],
    glossary: {
      PO: "Probation Officer",
      UA: "Urinalysis",
    },
    rules: [
      "Document all client interactions",
      "Note changes in housing or employment",
    ],
    keywords: [],
    outputs: [
      { id: "case_note", label: "Case Note", promptGuidance: "Brief overview" },
    ],
    additionalOutputs: [],
    labels: {},
    labelStudioReviewPercent: 100,
    llmajTriageMinGrade: "BAD",
    labelStudioAlwaysReviewPartial: true,
    models: {
      extraction: "gpt-6-luna",
      drafting: "gpt-6-luna",
    },
    modelExperiment: null,
  };

  const mockTranscript: TranscriptInput = {
    rawText:
      "[Officer]: Good morning, how are you?\n[Client]: I'm doing well. I started a new job last week.\n[Officer]: That's great! Tell me more about it.\n[Client]: It's at a local restaurant, working as a line cook. The hours are good and it pays $15 per hour.\n[Officer]: Excellent. How about your housing situation?\n[Client]: Still living with my sister. It's stable.\n[Officer]: Good. Make sure to bring proof of employment to our next meeting.\n[Client]: I will, I'll get a letter from my manager.",
    startTime: "2025-01-15T15:00:00.000Z",
    durationSeconds: 420,
    poNotes: "Client seemed positive about new employment",
  };

  beforeEach(() => {
    // vi.spyOn reuses an existing spy on a prototype method, so clear the call
    // history that the previous test left on it.
    vi.clearAllMocks();
    // Create a mock SpecialistCore instance for testing
    mockCore = new SpecialistCore({ openai: mockOpenAI, gemini: mockGemini });
    // Create mock Prisma client with methods we need
    mockPrisma = {
      notetakingPipelineRun: {
        create: vi.fn().mockResolvedValue({
          id: "pipeline-run-123",
          createdAt: new Date(),
          meetingId: "test-meeting",
          langsmithTraceId: "trace-789",
          personPseudonymizedId: "PSEUDO_123",
          status: "IN_PROGRESS",
          errorDetails: null,
        }),
        update: vi.fn().mockResolvedValue({
          id: "pipeline-run-123",
          createdAt: new Date(),
          meetingId: "test-meeting",
          langsmithTraceId: "trace-789",
          personPseudonymizedId: "PSEUDO_123",
          status: "SUCCESS",
          errorDetails: null,
        }),
      },
      notetakingAgentExecution: {
        create: vi.fn().mockResolvedValue({
          id: "agent-exec-123",
          createdAt: new Date(),
          pipelineRunId: "pipeline-run-123",
          agentType: "EXTRACTION",
          attemptNumber: 1,
          outputData: {},
          validationResult: {},
        }),
      },
    } as unknown as PrismaClient;
  });

  describe("Pipeline Execution", () => {
    test("should successfully run complete pipeline", async () => {
      const mockExtraction: ExtractionOutput = {
        actionItems: [
          {
            assignee: "Client",
            task: "Bring proof of employment",
            deadline: null,
            context: null,
            evidenceQuotes: [],
          },
        ],
        entities: [],
      };

      const mockDrafting: DraftingOutput = {
        caseNote:
          "EMPLOYMENT: Client reported starting new position as line cook at local restaurant earning $15/hour.\n\nHOUSING: Client remains in stable housing with sister.\n\nACTION ITEMS: Client to provide employment verification at next meeting.".repeat(
            5,
          ),
        staffFeedback: EMPTY_STAFF_FEEDBACK,
      };

      const mockVerifiedExtraction: ExtractionOutput = {
        ...mockExtraction,
        actionItems: [
          {
            ...(mockExtraction.actionItems[0] ?? {
              assignee: "Client" as const,
              task: "",
            }),
            context: `\n\n[EVIDENCE]:\n> "Make sure to bring proof of employment to our next meeting"`,
          },
        ],
      };

      // Mock the SpecialistCore methods
      vi.spyOn(SpecialistCore.prototype, "runExtraction").mockResolvedValue(
        mockExtraction,
      );
      vi.spyOn(SpecialistCore.prototype, "runDrafting").mockResolvedValue(
        mockDrafting,
      );
      vi.spyOn(SpecialistCore.prototype, "runVerification").mockResolvedValue(
        mockVerifiedExtraction,
      );

      const pipeline = new ProductionPipeline(mockPrisma, mockCore);
      const result = await pipeline.run(
        mockAgency,
        mockClient,
        mockTranscript,
        "test-meeting-1",
      );

      expect(result).toEqual({
        caseNote: mockDrafting.caseNote,
        actionItems: mockVerifiedExtraction.actionItems,
        staffFeedback: mockDrafting.staffFeedback,
        pipelineRunId: "pipeline-run-123",
      });
    });

    test("should fail gatekeeper check for insufficient word count", async () => {
      const shortTranscript: TranscriptInput = {
        rawText: "Too short",
        startTime: "2025-01-15T15:00:00.000Z",
        durationSeconds: 10,
        poNotes: "",
      };

      const pipeline = new ProductionPipeline(mockPrisma, mockCore);

      await expect(
        pipeline.run(mockAgency, mockClient, shortTranscript, "test-meeting-2"),
      ).rejects.toThrow();
    });

    test("should retry drafting on validation failure", async () => {
      const mockExtraction: ExtractionOutput = {
        actionItems: [],
        entities: [],
      };

      // First drafting attempt fails validation (too short)
      const badDrafting: DraftingOutput = {
        caseNote: "Too short",
        staffFeedback: EMPTY_STAFF_FEEDBACK,
      };

      // Second attempt passes validation
      const goodDrafting: DraftingOutput = {
        caseNote:
          "SUMMARY: Client meeting conducted. Discussion covered multiple topics including housing, employment, and future planning.\n\nDISCUSSION: Client reported stable housing situation and recent employment changes. Planning was discussed for next steps.",
        staffFeedback: EMPTY_STAFF_FEEDBACK,
      };

      vi.spyOn(SpecialistCore.prototype, "runExtraction").mockResolvedValue(
        mockExtraction,
      );
      const runDraftingSpy = vi
        .spyOn(SpecialistCore.prototype, "runDrafting")
        .mockResolvedValueOnce(badDrafting)
        .mockResolvedValueOnce(badDrafting)
        .mockResolvedValueOnce(goodDrafting);
      vi.spyOn(SpecialistCore.prototype, "runVerification").mockResolvedValue(
        mockExtraction,
      );

      const pipeline = new ProductionPipeline(mockPrisma, mockCore);
      const result = await pipeline.run(
        mockAgency,
        mockClient,
        mockTranscript,
        "test-meeting-3",
      );

      // Should have been called 3 times (initial + 2 retries)
      expect(runDraftingSpy).toHaveBeenCalledTimes(3);
      expect(result.caseNote).toBe(goodDrafting.caseNote);
    });

    test("should use last draft after max retries exceeded", async () => {
      const mockExtraction: ExtractionOutput = {
        actionItems: [],
        entities: [],
      };

      // All drafting attempts fail validation
      const badDrafting: DraftingOutput = {
        caseNote: "Short",
        staffFeedback: EMPTY_STAFF_FEEDBACK,
      };

      vi.spyOn(SpecialistCore.prototype, "runExtraction").mockResolvedValue(
        mockExtraction,
      );
      const runDraftingSpy = vi
        .spyOn(SpecialistCore.prototype, "runDrafting")
        .mockResolvedValue(badDrafting)
        .mockResolvedValue(badDrafting)
        .mockResolvedValue(badDrafting);
      vi.spyOn(SpecialistCore.prototype, "runVerification").mockResolvedValue(
        mockExtraction,
      );

      const pipeline = new ProductionPipeline(mockPrisma, mockCore);
      const result = await pipeline.run(
        mockAgency,
        mockClient,
        mockTranscript,
        "test-meeting-4",
      );

      // Should have been called: initial attempt + 2 retries
      expect(runDraftingSpy).toHaveBeenCalledTimes(3);
      expect(result.caseNote).toBe(badDrafting.caseNote);
    });

    test("should handle extraction with no action items", async () => {
      const mockExtraction: ExtractionOutput = {
        actionItems: [], // No action items found
        entities: [],
      };

      const mockDrafting: DraftingOutput = {
        caseNote:
          "SUMMARY: Routine check-in meeting conducted.\n\nHOUSING: Client housing remains stable with no changes reported.",
        staffFeedback: EMPTY_STAFF_FEEDBACK,
      };

      vi.spyOn(SpecialistCore.prototype, "runExtraction").mockResolvedValue(
        mockExtraction,
      );
      vi.spyOn(SpecialistCore.prototype, "runDrafting").mockResolvedValue(
        mockDrafting,
      );
      vi.spyOn(SpecialistCore.prototype, "runVerification").mockResolvedValue(
        mockExtraction,
      );

      const pipeline = new ProductionPipeline(mockPrisma, mockCore);
      const result = await pipeline.run(
        mockAgency,
        mockClient,
        mockTranscript,
        "test-meeting-5",
      );

      expect(result.actionItems).toHaveLength(0);
    });

    test("should handle verification failure gracefully", async () => {
      const mockExtraction: ExtractionOutput = {
        actionItems: [
          {
            assignee: "Client",
            task: "Complete form",
            deadline: null,
            context: null,
            evidenceQuotes: [],
          },
        ],
        entities: [],
      };

      const mockDrafting: DraftingOutput = {
        caseNote: "Case note content with sufficient length. ".repeat(30),
        staffFeedback: EMPTY_STAFF_FEEDBACK,
      };

      vi.spyOn(SpecialistCore.prototype, "runExtraction").mockResolvedValue(
        mockExtraction,
      );
      vi.spyOn(SpecialistCore.prototype, "runDrafting").mockResolvedValue(
        mockDrafting,
      );
      // Verification fails but returns original extraction
      vi.spyOn(SpecialistCore.prototype, "runVerification").mockResolvedValue(
        mockExtraction,
      );

      const pipeline = new ProductionPipeline(mockPrisma, mockCore);
      const result = await pipeline.run(
        mockAgency,
        mockClient,
        mockTranscript,
        "test-meeting-6",
      );

      // Should still complete successfully
      expect(result.actionItems).toEqual(mockExtraction.actionItems);
      expect(result.caseNote).toBe(mockDrafting.caseNote);
    });

    test("should retry drafting after transient agent errors and succeed", async () => {
      const mockExtraction: ExtractionOutput = {
        actionItems: [],
        entities: [],
      };

      const goodDrafting: DraftingOutput = {
        caseNote:
          "SUMMARY: Client meeting conducted. Discussion covered multiple topics including housing, employment, and future planning.\n\nDISCUSSION: Client reported stable housing situation and recent employment changes. Planning was discussed for next steps.",
        staffFeedback: EMPTY_STAFF_FEEDBACK,
      };

      vi.spyOn(SpecialistCore.prototype, "runExtraction").mockResolvedValue(
        mockExtraction,
      );
      const runDraftingSpy = vi
        .spyOn(SpecialistCore.prototype, "runDrafting")
        .mockRejectedValueOnce(new Error("429 rate limited"))
        .mockRejectedValueOnce(new Error("429 rate limited"))
        .mockResolvedValueOnce(goodDrafting);
      vi.spyOn(SpecialistCore.prototype, "runVerification").mockResolvedValue(
        mockExtraction,
      );

      const pipeline = new ProductionPipeline(mockPrisma, mockCore);
      const result = await pipeline.run(
        mockAgency,
        mockClient,
        mockTranscript,
        "test-meeting-transient",
      );

      // Should have retried past the two transient failures.
      expect(runDraftingSpy).toHaveBeenCalledTimes(3);
      expect(result.caseNote).toBe(goodDrafting.caseNote);
    });

    test("should throw (not fall back to a fake draft) when every drafting attempt errors", async () => {
      const mockExtraction: ExtractionOutput = {
        actionItems: [],
        entities: [],
      };

      vi.spyOn(SpecialistCore.prototype, "runExtraction").mockResolvedValue(
        mockExtraction,
      );
      const runDraftingSpy = vi
        .spyOn(SpecialistCore.prototype, "runDrafting")
        .mockRejectedValue(new Error("429 rate limited"));
      vi.spyOn(SpecialistCore.prototype, "runVerification").mockResolvedValue(
        mockExtraction,
      );

      const pipeline = new ProductionPipeline(mockPrisma, mockCore);

      await expect(
        pipeline.run(
          mockAgency,
          mockClient,
          mockTranscript,
          "test-meeting-all-fail",
        ),
      ).rejects.toThrow("429 rate limited");

      // Should have exhausted all retries before giving up.
      expect(runDraftingSpy).toHaveBeenCalledTimes(3);
    });

    test("should skip verification when no claims exist", async () => {
      const emptyExtraction: ExtractionOutput = {
        actionItems: [],
        entities: [],
      };

      const mockDrafting: DraftingOutput = {
        caseNote: "Brief check-in meeting conducted. No action items. ".repeat(
          20,
        ),
        staffFeedback: EMPTY_STAFF_FEEDBACK,
      };

      vi.spyOn(SpecialistCore.prototype, "runExtraction").mockResolvedValue(
        emptyExtraction,
      );
      vi.spyOn(SpecialistCore.prototype, "runDrafting").mockResolvedValue(
        mockDrafting,
      );
      const verificationSpy = vi
        .spyOn(SpecialistCore.prototype, "runVerification")
        .mockResolvedValue(emptyExtraction);

      const pipeline = new ProductionPipeline(mockPrisma, mockCore);
      await pipeline.run(
        mockAgency,
        mockClient,
        mockTranscript,
        "test-meeting-7",
      );

      // Verification should still be called, it just won't call the LLM internally
      expect(verificationSpy).toHaveBeenCalled();
    });
  });

  describe("Error Handling", () => {
    test("should propagate extraction errors", async () => {
      vi.spyOn(SpecialistCore.prototype, "runExtraction").mockRejectedValue(
        new Error("Extraction failed"),
      );

      const pipeline = new ProductionPipeline(mockPrisma, mockCore);

      await expect(
        pipeline.run(mockAgency, mockClient, mockTranscript, "test-meeting-8"),
      ).rejects.toThrow("Extraction failed");
    });

    test("should handle drafting errors after all retries", async () => {
      const mockExtraction: ExtractionOutput = {
        actionItems: [],
        entities: [],
      };

      vi.spyOn(SpecialistCore.prototype, "runExtraction").mockResolvedValue(
        mockExtraction,
      );
      vi.spyOn(SpecialistCore.prototype, "runDrafting").mockRejectedValue(
        new Error("Drafting failed"),
      );

      const pipeline = new ProductionPipeline(mockPrisma, mockCore);

      await expect(
        pipeline.run(mockAgency, mockClient, mockTranscript, "test-meeting-9"),
      ).rejects.toThrow("Drafting failed");
    });

    test("should retry drafting and sanitize writes when output contains a NUL", async () => {
      const emptyExtraction: ExtractionOutput = {
        actionItems: [],
        entities: [],
      };
      const caseNote = `${"Word ".repeat(200)}\u0000`;

      vi.spyOn(SpecialistCore.prototype, "runExtraction").mockResolvedValue(
        emptyExtraction,
      );
      const draftingSpy = vi
        .spyOn(SpecialistCore.prototype, "runDrafting")
        .mockResolvedValue({ caseNote, staffFeedback: EMPTY_STAFF_FEEDBACK });
      vi.spyOn(SpecialistCore.prototype, "runVerification").mockResolvedValue(
        emptyExtraction,
      );

      const pipeline = new ProductionPipeline(mockPrisma, mockCore);
      const result = await pipeline.run(
        mockAgency,
        mockClient,
        mockTranscript,
        "test-meeting-10",
      );

      const sanitized = caseNote.replace("\u0000", "\uFFFD");
      expect(draftingSpy).toHaveBeenCalledTimes(3);
      expect(
        vi.mocked(mockPrisma.notetakingAgentExecution.create).mock.calls[1][0]
          .data.outputData,
      ).toMatchObject({ caseNote: sanitized });
      expect(result.caseNote).toBe(sanitized);
    });
  });

  describe("Evaluation Tracking", () => {
    let mockPrisma: PrismaClient;
    let createPipelineRunSpy: MockInstance;
    let createAgentExecutionSpy: MockInstance;
    let updatePipelineRunStatusSpy: MockInstance;

    beforeEach(() => {
      // Create mock Prisma client with methods we need
      mockPrisma = {
        notetakingPipelineRun: {
          create: vi.fn(),
          update: vi.fn(),
        },
        notetakingAgentExecution: {
          create: vi.fn(),
        },
      } as unknown as PrismaClient;

      // Spy on evaluation store functions
      createPipelineRunSpy = vi
        .spyOn(evaluationStore, "createPipelineRun")
        .mockResolvedValue({
          id: "pipeline-run-123",
          createdAt: new Date(),
          meetingId: "meeting-456",
          langsmithTraceId: "trace-789",
          personPseudonymizedId: "PSEUDO_123",
          status: "SUCCESS",
          errorDetails: null,
          configVersion: "US_XX@v1-base@v1",
          pipelineVersion: PIPELINE_VERSION,
          release: null,
          experimentId: null,
          variant: null,
        });

      createAgentExecutionSpy = vi
        .spyOn(evaluationStore, "createAgentExecution")
        .mockResolvedValue({
          id: "agent-exec-123",
          createdAt: new Date(),
          pipelineRunId: "pipeline-run-123",
          agentType: "EXTRACTION",
          attemptNumber: 1,
          outputData: {},
          validationResult: {},
          model: null,
          inputTokens: null,
          outputTokens: null,
          latencyMs: null,
        });

      updatePipelineRunStatusSpy = vi
        .spyOn(evaluationStore, "updatePipelineRunStatus")
        .mockResolvedValue({
          id: "pipeline-run-123",
          createdAt: new Date(),
          meetingId: "meeting-456",
          langsmithTraceId: "trace-789",
          personPseudonymizedId: "PSEUDO_123",
          status: "FAILURE",
          errorDetails: null,
          configVersion: "US_XX@v1-base@v1",
          pipelineVersion: PIPELINE_VERSION,
          release: null,
          experimentId: null,
          variant: null,
        });
    });

    // US_CO runs untraced, through a separate branch in run()
    test.each(["US_NE", "US_CO"] as const)(
      "should create pipeline run on successful execution in %s",
      async (stateCode) => {
        const mockExtraction: ExtractionOutput = {
          actionItems: [],
          entities: [],
        };

        const mockDrafting: DraftingOutput = {
          caseNote: "Case note content. ".repeat(50),
          staffFeedback: EMPTY_STAFF_FEEDBACK,
        };

        vi.spyOn(SpecialistCore.prototype, "runExtraction").mockResolvedValue(
          mockExtraction,
        );
        vi.spyOn(SpecialistCore.prototype, "runDrafting").mockResolvedValue(
          mockDrafting,
        );
        vi.spyOn(SpecialistCore.prototype, "runVerification").mockResolvedValue(
          mockExtraction,
        );

        vi.stubEnv("SENTRY_RELEASE", "3f9c2a1b7d04");
        const pipeline = new ProductionPipeline(mockPrisma, mockCore);
        await pipeline.run(
          mockAgency,
          { ...mockClient, stateCode },
          mockTranscript,
          "meeting-456",
          { experimentId: "luna-rollout", variant: "luna" },
        );
        vi.unstubAllEnvs();

        // Verify pipeline run was created
        expect(createPipelineRunSpy).toHaveBeenCalledTimes(1);
        expect(createPipelineRunSpy).toHaveBeenCalledWith(mockPrisma, {
          meetingId: "meeting-456",
          personPseudonymizedId: "PSEUDO_123",
          configVersion: "US_XX@v1-base@v1",
          pipelineVersion: PIPELINE_VERSION,
          release: "3f9c2a1b7d04",
          experimentId: "luna-rollout",
          variant: "luna",
          status: "IN_PROGRESS",
        });
      },
    );

    test("should store all agent executions on successful run", async () => {
      const mockExtraction: ExtractionOutput = {
        actionItems: [
          {
            assignee: "Client",
            task: "Complete form",
            deadline: null,
            context: null,
            evidenceQuotes: [],
          },
        ],
        entities: [],
      };

      const mockDrafting: DraftingOutput = {
        caseNote: "Case note content. ".repeat(50),
        staffFeedback: EMPTY_STAFF_FEEDBACK,
      };

      const extractionCall = {
        model: "gpt-6-luna-reported-snapshot",
        inputTokens: 1200,
        outputTokens: 300,
        latencyMs: 4500,
      };
      vi.spyOn(SpecialistCore.prototype, "runExtraction").mockImplementation(
        async (_transcript, _person, _agency, options) => {
          options?.onCall?.(extractionCall);
          return mockExtraction;
        },
      );
      const draftingCall = { ...extractionCall, latencyMs: 9000 };
      vi.spyOn(SpecialistCore.prototype, "runDrafting").mockImplementation(
        async (_t, _f, _a, _p, options) => {
          options?.onCall?.(draftingCall);
          return mockDrafting;
        },
      );
      const verificationCall = { ...extractionCall, model: "gemini-2.5-flash" };
      vi.spyOn(SpecialistCore.prototype, "runVerification").mockImplementation(
        async (_t, facts, _p, options) => {
          options?.onCall?.(verificationCall);
          return facts;
        },
      );

      const pipeline = new ProductionPipeline(mockPrisma, mockCore);
      await pipeline.run(mockAgency, mockClient, mockTranscript, "meeting-456");

      // Should create 3 agent executions: extraction, drafting, verification.
      expect(createAgentExecutionSpy).toHaveBeenCalledTimes(3);

      expect(createAgentExecutionSpy).toHaveBeenNthCalledWith(1, mockPrisma, {
        pipelineRunId: "pipeline-run-123",
        agentType: "EXTRACTION",
        outputData: mockExtraction,
        validationResult: expect.objectContaining({ valid: true }),
        call: extractionCall,
      });

      expect(createAgentExecutionSpy).toHaveBeenNthCalledWith(2, mockPrisma, {
        pipelineRunId: "pipeline-run-123",
        agentType: "DRAFTING",
        attemptNumber: 1,
        outputData: mockDrafting,
        validationResult: expect.objectContaining({ valid: true }),
        call: draftingCall,
      });

      expect(createAgentExecutionSpy).toHaveBeenNthCalledWith(3, mockPrisma, {
        pipelineRunId: "pipeline-run-123",
        agentType: "VERIFICATION",
        outputData: mockExtraction,
        validationResult: { valid: true },
        call: verificationCall,
      });
    });

    test("should record calls whose output failed, as invalid executions", async () => {
      const mockExtraction: ExtractionOutput = {
        actionItems: [
          {
            assignee: "Client",
            task: "Bring pay stubs",
            deadline: null,
            context: null,
            evidenceQuotes: [],
          },
        ],
        entities: [],
      };
      const goodDrafting: DraftingOutput = {
        caseNote: "Sufficient content for validation. ".repeat(50),
        staffFeedback: EMPTY_STAFF_FEEDBACK,
      };
      const draftingCall = {
        model: "gpt-6-luna-reported-snapshot",
        inputTokens: 2800,
        outputTokens: 2000,
        latencyMs: 15000,
      };

      vi.spyOn(SpecialistCore.prototype, "runExtraction").mockResolvedValue(
        mockExtraction,
      );
      vi.spyOn(SpecialistCore.prototype, "runDrafting")
        .mockImplementationOnce(async (_t, _f, _a, _p, options) => {
          options?.onCall?.(draftingCall);
          throw new Error("Unexpected token in JSON");
        })
        .mockResolvedValueOnce(goodDrafting);
      vi.spyOn(SpecialistCore.prototype, "runVerification").mockImplementation(
        async (_t, facts, _p, options) => {
          options?.onError?.(new Error("Gemini timeout"));
          return facts;
        },
      );

      const pipeline = new ProductionPipeline(mockPrisma, mockCore);
      await pipeline.run(mockAgency, mockClient, mockTranscript, "meeting-456");

      expect(createAgentExecutionSpy).toHaveBeenCalledWith(mockPrisma, {
        pipelineRunId: "pipeline-run-123",
        agentType: "DRAFTING",
        attemptNumber: 1,
        validationResult: { valid: false, message: "Unexpected token in JSON" },
        call: draftingCall,
      });
      expect(createAgentExecutionSpy).toHaveBeenCalledWith(
        mockPrisma,
        expect.objectContaining({
          agentType: "VERIFICATION",
          validationResult: { valid: false, message: "Gemini timeout" },
        }),
      );
    });

    test("should store all drafting attempts with correct attempt numbers", async () => {
      const mockExtraction: ExtractionOutput = {
        actionItems: [],
        entities: [],
      };

      const badDrafting: DraftingOutput = {
        caseNote: "Too short",
        staffFeedback: EMPTY_STAFF_FEEDBACK,
      };

      const goodDrafting: DraftingOutput = {
        caseNote: "Sufficient content for validation. ".repeat(50),
        staffFeedback: EMPTY_STAFF_FEEDBACK,
      };

      vi.spyOn(SpecialistCore.prototype, "runExtraction").mockResolvedValue(
        mockExtraction,
      );
      vi.spyOn(SpecialistCore.prototype, "runDrafting")
        .mockResolvedValueOnce(badDrafting)
        .mockResolvedValueOnce(badDrafting)
        .mockResolvedValueOnce(goodDrafting);
      vi.spyOn(SpecialistCore.prototype, "runVerification").mockResolvedValue(
        mockExtraction,
      );

      const pipeline = new ProductionPipeline(mockPrisma, mockCore);
      await pipeline.run(mockAgency, mockClient, mockTranscript, "meeting-456");

      // Should create 5 agent executions: extraction, 3 drafting attempts,
      // verification.
      expect(createAgentExecutionSpy).toHaveBeenCalledTimes(5);

      expect(createAgentExecutionSpy).toHaveBeenCalledWith(mockPrisma, {
        pipelineRunId: "pipeline-run-123",
        agentType: "DRAFTING",
        attemptNumber: 1,
        outputData: badDrafting,
        validationResult: expect.objectContaining({ valid: false }),
      });

      expect(createAgentExecutionSpy).toHaveBeenCalledWith(mockPrisma, {
        pipelineRunId: "pipeline-run-123",
        agentType: "DRAFTING",
        attemptNumber: 2,
        outputData: badDrafting,
        validationResult: expect.objectContaining({ valid: false }),
      });

      expect(createAgentExecutionSpy).toHaveBeenCalledWith(mockPrisma, {
        pipelineRunId: "pipeline-run-123",
        agentType: "DRAFTING",
        attemptNumber: 3,
        outputData: goodDrafting,
        validationResult: expect.objectContaining({ valid: true }),
      });
    });

    test("should update pipeline status to FAILURE on gatekeeper error", async () => {
      const shortTranscript: TranscriptInput = {
        rawText: "Too short",
        startTime: "2025-01-15T15:00:00.000Z",
        durationSeconds: 10,
        poNotes: "",
      };

      const pipeline = new ProductionPipeline(mockPrisma, mockCore);

      await expect(
        pipeline.run(mockAgency, mockClient, shortTranscript, "meeting-456"),
      ).rejects.toThrow();

      // Verify pipeline run was created
      expect(createPipelineRunSpy).toHaveBeenCalledTimes(1);

      // Verify status was updated to FAILURE with error details
      expect(updatePipelineRunStatusSpy).toHaveBeenCalledWith(
        mockPrisma,
        "pipeline-run-123",
        "FAILURE",
        expect.objectContaining({
          message: expect.stringContaining("Transcript too short"),
          stack: expect.any(String),
        }),
      );

      // Should not create any agent executions
      expect(createAgentExecutionSpy).not.toHaveBeenCalled();
    });

    test("should update pipeline status to FAILURE on extraction error", async () => {
      vi.spyOn(SpecialistCore.prototype, "runExtraction").mockRejectedValue(
        new Error("Extraction API error"),
      );

      const pipeline = new ProductionPipeline(mockPrisma, mockCore);

      await expect(
        pipeline.run(mockAgency, mockClient, mockTranscript, "meeting-456"),
      ).rejects.toThrow("Extraction API error");

      // Verify pipeline run was created
      expect(createPipelineRunSpy).toHaveBeenCalledTimes(1);
      expect(createAgentExecutionSpy).toHaveBeenCalledWith(mockPrisma, {
        pipelineRunId: "pipeline-run-123",
        agentType: "EXTRACTION",
        validationResult: { valid: false, message: "Extraction API error" },
        call: undefined,
      });

      // Verify status was updated to FAILURE
      expect(updatePipelineRunStatusSpy).toHaveBeenCalledTimes(1);
      expect(updatePipelineRunStatusSpy).toHaveBeenCalledWith(
        mockPrisma,
        "pipeline-run-123",
        "FAILURE",
        expect.objectContaining({
          message: "Extraction API error",
          stack: expect.any(String),
        }),
      );
    });

    test("should update pipeline status to FAILURE on drafting error", async () => {
      const mockExtraction: ExtractionOutput = {
        actionItems: [],
        entities: [],
      };

      vi.spyOn(SpecialistCore.prototype, "runExtraction").mockResolvedValue(
        mockExtraction,
      );
      vi.spyOn(SpecialistCore.prototype, "runDrafting").mockRejectedValue(
        new Error("Drafting timeout"),
      );

      const pipeline = new ProductionPipeline(mockPrisma, mockCore);

      await expect(
        pipeline.run(mockAgency, mockClient, mockTranscript, "meeting-456"),
      ).rejects.toThrow("Drafting timeout");

      // Verify extraction was stored before error
      expect(createAgentExecutionSpy).toHaveBeenCalledWith(mockPrisma, {
        pipelineRunId: "pipeline-run-123",
        agentType: "EXTRACTION",
        outputData: mockExtraction,
        validationResult: expect.objectContaining({ valid: true }),
      });

      // Verify status was updated to FAILURE
      expect(updatePipelineRunStatusSpy).toHaveBeenCalledTimes(1);
      expect(updatePipelineRunStatusSpy).toHaveBeenCalledWith(
        mockPrisma,
        "pipeline-run-123",
        "FAILURE",
        expect.objectContaining({
          message: "Drafting timeout",
        }),
      );
    });
  });

  describe("LangSmith tracing", () => {
    const shortTranscript: TranscriptInput = {
      rawText: "Too short",
      startTime: "2025-01-15T15:00:00.000Z",
      durationSeconds: 10,
      poNotes: "",
    };
    let postRun: MockInstance<RunTree["postRun"]>;
    let patchRun: MockInstance<RunTree["patchRun"]>;

    beforeEach(() => {
      vi.stubEnv("LANGCHAIN_TRACING_V2", "true");
      postRun = vi
        .spyOn(RunTree.prototype, "postRun")
        .mockResolvedValue(undefined);
      patchRun = vi
        .spyOn(RunTree.prototype, "patchRun")
        .mockResolvedValue(undefined);
    });

    afterEach(() => {
      vi.unstubAllEnvs();
      postRun.mockRestore();
      patchRun.mockRestore();
    });

    test("traces the pipeline for other states", async () => {
      const pipeline = new ProductionPipeline(mockPrisma, mockCore);

      await expect(
        pipeline.run(mockAgency, mockClient, shortTranscript, "test-meeting"),
      ).rejects.toThrow();
      expect(postRun).toHaveBeenCalledTimes(1);
    });

    test("does not trace the pipeline for US_CO", async () => {
      const pipeline = new ProductionPipeline(mockPrisma, mockCore);

      await expect(
        pipeline.run(
          mockAgency,
          { ...mockClient, stateCode: "US_CO" },
          shortTranscript,
          "test-meeting",
        ),
      ).rejects.toThrow();
      expect(postRun).not.toHaveBeenCalled();
    });
  });

  describe("Sentry instrumentation", () => {
    const SHORT_DRAFT: DraftingOutput = {
      caseNote: "Too short",
      staffFeedback: EMPTY_STAFF_FEEDBACK,
    };

    const VALID_DRAFT: DraftingOutput = {
      caseNote:
        "EMPLOYMENT: Client reported starting new position as line cook at local restaurant earning $15/hour.\n\nHOUSING: Client remains in stable housing with sister.\n\nACTION ITEMS: Client to provide employment verification at next meeting.".repeat(
          5,
        ),
      staffFeedback: EMPTY_STAFF_FEEDBACK,
    };

    const EMPTY_EXTRACTION: ExtractionOutput = {
      actionItems: [],
      entities: [],
    };

    beforeEach(() => {
      vi.clearAllMocks();
      vi.spyOn(SpecialistCore.prototype, "runExtraction").mockResolvedValue(
        EMPTY_EXTRACTION,
      );
      vi.spyOn(SpecialistCore.prototype, "runVerification").mockResolvedValue(
        EMPTY_EXTRACTION,
      );
    });

    test("wraps the run in an invoke_agent span", async () => {
      vi.spyOn(SpecialistCore.prototype, "runDrafting").mockResolvedValue(
        VALID_DRAFT,
      );

      await new ProductionPipeline(mockPrisma, mockCore).run(
        mockAgency,
        mockClient,
        mockTranscript,
        "meeting-span",
      );

      expect(startSpan).toHaveBeenCalledWith(
        expect.objectContaining({
          op: "gen_ai.invoke_agent",
          name: "invoke_agent notetaking",
          attributes: expect.objectContaining({
            "gen_ai.operation.name": "invoke_agent",
            "gen_ai.agent.name": "notetaking",
            "meetings.notetaking.meeting_id": "meeting-span",
            "meetings.notetaking.state_code": "US_NE",
            "meetings.notetaking.pipeline_version": PIPELINE_VERSION,
            "meetings.notetaking.max_drafting_attempts": 3,
          }),
        }),
        expect.any(Function),
      );
    });

    test("records the model experiment variant only when there is one", async () => {
      vi.spyOn(SpecialistCore.prototype, "runDrafting").mockResolvedValue(
        VALID_DRAFT,
      );
      const pipeline = new ProductionPipeline(mockPrisma, mockCore);
      const spanOptions = () =>
        vi.mocked(startSpan).mock.calls.at(-1)?.[0] as {
          attributes: Record<string, unknown>;
        };

      await pipeline.run(mockAgency, mockClient, mockTranscript, "meeting-1", {
        experimentId: "exp-1",
        variant: "treatment",
      });
      expect(spanOptions().attributes).toMatchObject({
        "meetings.notetaking.model_variant": "treatment",
      });

      await pipeline.run(mockAgency, mockClient, mockTranscript, "meeting-2");
      expect(spanOptions().attributes).not.toHaveProperty(
        "meetings.notetaking.model_variant",
      );
    });

    test("counts a clean run as one attempt with no failures", async () => {
      vi.spyOn(SpecialistCore.prototype, "runDrafting").mockResolvedValue(
        VALID_DRAFT,
      );

      await new ProductionPipeline(mockPrisma, mockCore).run(
        mockAgency,
        mockClient,
        mockTranscript,
        "meeting-clean",
      );

      expect(measurement("notetaking.drafting.attempts")).toBe(1);
      expect(measurement("notetaking.drafting.validation_failures")).toBe(0);
      expect(measurement("notetaking.drafting.call_failures")).toBe(0);
      expect(spanAttributes()).toMatchObject({
        "meetings.notetaking.outcome": "success",
        "meetings.notetaking.extraction.valid": true,
        "meetings.notetaking.extraction.action_items_count": 0,
        "meetings.notetaking.verification.succeeded": true,
      });
    });

    test("counts drafting retries driven by validation failures", async () => {
      vi.spyOn(SpecialistCore.prototype, "runDrafting")
        .mockResolvedValueOnce(SHORT_DRAFT)
        .mockResolvedValueOnce(SHORT_DRAFT)
        .mockResolvedValueOnce(VALID_DRAFT);

      await new ProductionPipeline(mockPrisma, mockCore).run(
        mockAgency,
        mockClient,
        mockTranscript,
        "meeting-retry",
      );

      expect(measurement("notetaking.drafting.attempts")).toBe(3);
      expect(measurement("notetaking.drafting.validation_failures")).toBe(2);
      expect(measurement("notetaking.drafting.call_failures")).toBe(0);
    });

    test("counts the last attempt's failure even though its draft is accepted", async () => {
      vi.spyOn(SpecialistCore.prototype, "runDrafting").mockResolvedValue(
        SHORT_DRAFT,
      );

      await new ProductionPipeline(mockPrisma, mockCore).run(
        mockAgency,
        mockClient,
        mockTranscript,
        "meeting-all-invalid",
      );

      expect(measurement("notetaking.drafting.attempts")).toBe(3);
      expect(measurement("notetaking.drafting.validation_failures")).toBe(3);
    });

    test("counts drafting calls that threw separately from ones that failed validation", async () => {
      vi.spyOn(SpecialistCore.prototype, "runDrafting")
        .mockRejectedValueOnce(new Error("Drafting timeout"))
        .mockRejectedValueOnce(new Error("Drafting timeout"))
        .mockResolvedValueOnce(VALID_DRAFT);

      await new ProductionPipeline(mockPrisma, mockCore).run(
        mockAgency,
        mockClient,
        mockTranscript,
        "meeting-transient",
      );

      expect(measurement("notetaking.drafting.attempts")).toBe(3);
      expect(measurement("notetaking.drafting.call_failures")).toBe(2);
      expect(measurement("notetaking.drafting.validation_failures")).toBe(0);
    });

    test("marks verification as failed when the agent reports an error", async () => {
      vi.spyOn(SpecialistCore.prototype, "runDrafting").mockResolvedValue(
        VALID_DRAFT,
      );
      vi.spyOn(SpecialistCore.prototype, "runVerification").mockImplementation(
        async (_t, facts, _p, options) => {
          options?.onError?.(new Error("Gemini timeout"));
          return facts;
        },
      );

      await new ProductionPipeline(mockPrisma, mockCore).run(
        mockAgency,
        mockClient,
        mockTranscript,
        "meeting-verification-failed",
      );

      expect(spanAttributes()).toMatchObject({
        "meetings.notetaking.verification.succeeded": false,
        "meetings.notetaking.outcome": "success",
      });
    });

    test("records a failure by error name, never its message", async () => {
      vi.spyOn(SpecialistCore.prototype, "runExtraction").mockRejectedValue(
        new Error("Client disclosed a relapse during the home visit"),
      );

      await expect(
        new ProductionPipeline(mockPrisma, mockCore).run(
          mockAgency,
          mockClient,
          mockTranscript,
          "meeting-failure",
        ),
      ).rejects.toThrow();

      expect(spanAttributes()["meetings.notetaking.outcome"]).toBe("failure");
      expect(spanAttributes()["meetings.notetaking.error_kind"]).toBe("Error");
      expect(JSON.stringify(spanAttributes())).not.toContain("relapse");
    });

    test("records the transcript guard's error kind and still marks the run FAILURE", async () => {
      const shortTranscript: TranscriptInput = {
        rawText: "Too short",
        startTime: "2025-01-15T15:00:00.000Z",
        durationSeconds: 10,
        poNotes: "",
      };
      const updatePipelineRunStatusSpy = vi.spyOn(
        evaluationStore,
        "updatePipelineRunStatus",
      );

      await expect(
        new ProductionPipeline(mockPrisma, mockCore).run(
          mockAgency,
          mockClient,
          shortTranscript,
          "meeting-gatekeeper",
        ),
      ).rejects.toThrow();

      expect(spanAttributes()).toMatchObject({
        "meetings.notetaking.transcript.valid": false,
        "meetings.notetaking.outcome": "failure",
        "meetings.notetaking.error_kind": "Length",
      });
      expect(updatePipelineRunStatusSpy).toHaveBeenCalledWith(
        mockPrisma,
        "pipeline-run-123",
        "FAILURE",
        expect.anything(),
      );
    });
  });
});
