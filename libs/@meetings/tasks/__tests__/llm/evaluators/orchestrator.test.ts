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

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import * as agents from "~@meetings/tasks/llm/evaluators/agents";
import {
  createEvaluatorClients,
  runAllEvaluators,
} from "~@meetings/tasks/llm/evaluators/orchestrator";
import type {
  AudioIssuesOutput,
  EvaluationScores,
  EvaluatorClients,
  EvaluatorInputs,
  TextEvaluatorOutput,
  TranscriptComparisonOutput,
} from "~@meetings/tasks/llm/evaluators/schemas";
import { mockVertexGemini as mockGemini } from "~@meetings/tasks/test/setup";

// Make traceable a passthrough so runAllEvaluators can be called in tests
// without a LangSmith client being configured.
vi.mock("langsmith/traceable", () => ({
  traceable: (fn: (...args: unknown[]) => unknown) => fn,
}));

const mockClients: EvaluatorClients = {
  gemini: mockGemini,
  timeout: 1000,
};

const baseInputs: EvaluatorInputs = {
  audioBucket: "test-bucket",
  audioPath: "meetings/final.m4a",
  transcriptsByProvider: {
    assemblyai: "Speaker A: Hello.",
    deepgram: "A: Hello.",
  },
  bestTranscript: "Speaker A: Hello.",
  caseNote: "Officer met with client.",
  actionItems: [
    {
      assignee: "Client",
      task: "Bring ID",
      deadline: null,
      context: null,
      evidenceQuotes: [],
    },
  ],
};

const GOOD_TEXT: TextEvaluatorOutput = {
  rationale: "Looks accurate.",
  grade: "GOOD",
  hallucinations: [],
  omissions: [],
};

const GOOD_COMPARISON: TranscriptComparisonOutput = {
  rationale: "AssemblyAI was better.",
  winner: "ASSEMBLYAI",
  assemblyAiGrade: "GOOD",
  deepgramGrade: "PARTIAL",
};

describe("runAllEvaluators", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("should return all scores when every evaluator succeeds", async () => {
    vi.spyOn(
      agents.tracedEvaluators,
      "runTranscriptComparison",
    ).mockResolvedValue(GOOD_COMPARISON);
    vi.spyOn(agents.tracedEvaluators, "runCaseNote").mockResolvedValue(
      GOOD_TEXT,
    );
    vi.spyOn(agents.tracedEvaluators, "runActionItems").mockResolvedValue(
      GOOD_TEXT,
    );
    vi.spyOn(agents.tracedEvaluators, "runOverall").mockResolvedValue(
      GOOD_TEXT,
    );

    const { scores } = await runAllEvaluators(mockClients, baseInputs);

    const expected: EvaluationScores = {
      transcriptComparison: GOOD_COMPARISON,
      caseNote: GOOD_TEXT,
      actionItems: GOOD_TEXT,
      overall: GOOD_TEXT,
    };

    expect(scores).toEqual(expected);
  });

  test("should return null for transcriptComparison when it fails", async () => {
    vi.spyOn(
      agents.tracedEvaluators,
      "runTranscriptComparison",
    ).mockRejectedValue(new Error("audio upload failed"));
    vi.spyOn(agents.tracedEvaluators, "runCaseNote").mockResolvedValue(
      GOOD_TEXT,
    );
    vi.spyOn(agents.tracedEvaluators, "runActionItems").mockResolvedValue(
      GOOD_TEXT,
    );
    vi.spyOn(agents.tracedEvaluators, "runOverall").mockResolvedValue(
      GOOD_TEXT,
    );

    const { scores } = await runAllEvaluators(mockClients, baseInputs);

    expect(scores.transcriptComparison).toBeNull();
    expect(scores.caseNote).toEqual(GOOD_TEXT);
    expect(scores.actionItems).toEqual(GOOD_TEXT);
    expect(scores.overall).toEqual(GOOD_TEXT);
  });

  test("should return null for caseNote when it fails", async () => {
    vi.spyOn(
      agents.tracedEvaluators,
      "runTranscriptComparison",
    ).mockResolvedValue(GOOD_COMPARISON);
    vi.spyOn(agents.tracedEvaluators, "runCaseNote").mockRejectedValue(
      new Error("Gemini timeout"),
    );
    vi.spyOn(agents.tracedEvaluators, "runActionItems").mockResolvedValue(
      GOOD_TEXT,
    );
    vi.spyOn(agents.tracedEvaluators, "runOverall").mockResolvedValue(
      GOOD_TEXT,
    );

    const { scores } = await runAllEvaluators(mockClients, baseInputs);

    expect(scores.transcriptComparison).toEqual(GOOD_COMPARISON);
    expect(scores.caseNote).toBeNull();
    expect(scores.actionItems).toEqual(GOOD_TEXT);
  });

  test("should return null for all scores when all evaluators fail", async () => {
    vi.spyOn(
      agents.tracedEvaluators,
      "runTranscriptComparison",
    ).mockRejectedValue(new Error("fail"));
    vi.spyOn(agents.tracedEvaluators, "runCaseNote").mockRejectedValue(
      new Error("fail"),
    );
    vi.spyOn(agents.tracedEvaluators, "runActionItems").mockRejectedValue(
      new Error("fail"),
    );
    vi.spyOn(agents.tracedEvaluators, "runOverall").mockRejectedValue(
      new Error("fail"),
    );

    const { scores } = await runAllEvaluators(mockClients, baseInputs);

    expect(scores).toEqual({
      transcriptComparison: null,
      caseNote: null,
      actionItems: null,
      overall: null,
    });
  });

  test("should still run remaining evaluators after an earlier one fails", async () => {
    vi.spyOn(
      agents.tracedEvaluators,
      "runTranscriptComparison",
    ).mockRejectedValue(new Error("fail"));
    const caseNoteSpy = vi
      .spyOn(agents.tracedEvaluators, "runCaseNote")
      .mockResolvedValue(GOOD_TEXT);
    const actionItemsSpy = vi
      .spyOn(agents.tracedEvaluators, "runActionItems")
      .mockResolvedValue(GOOD_TEXT);
    const overallSpy = vi
      .spyOn(agents.tracedEvaluators, "runOverall")
      .mockResolvedValue(GOOD_TEXT);

    await runAllEvaluators(mockClients, baseInputs);

    expect(caseNoteSpy).toHaveBeenCalledTimes(1);
    expect(actionItemsSpy).toHaveBeenCalledTimes(1);
    expect(overallSpy).toHaveBeenCalledTimes(1);
  });

  test("should pass timeout from clients to each agent call", async () => {
    const transcriptSpy = vi
      .spyOn(agents.tracedEvaluators, "runTranscriptComparison")
      .mockResolvedValue(GOOD_COMPARISON);
    const caseNoteSpy = vi
      .spyOn(agents.tracedEvaluators, "runCaseNote")
      .mockResolvedValue(GOOD_TEXT);
    vi.spyOn(agents.tracedEvaluators, "runActionItems").mockResolvedValue(
      GOOD_TEXT,
    );
    vi.spyOn(agents.tracedEvaluators, "runOverall").mockResolvedValue(
      GOOD_TEXT,
    );

    const clientsWithTimeout: EvaluatorClients = {
      ...mockClients,
      timeout: 99000,
    };

    await runAllEvaluators(clientsWithTimeout, baseInputs);

    // Third argument to runTranscriptComparison is the timeout
    expect(transcriptSpy.mock.calls[0]?.[2]).toBe(99000);
    // Third argument to runCaseNote is the timeout
    expect(caseNoteSpy.mock.calls[0]?.[2]).toBe(99000);
  });

  test("should pass inputs correctly to runTranscriptComparison", async () => {
    const transcriptSpy = vi
      .spyOn(agents.tracedEvaluators, "runTranscriptComparison")
      .mockResolvedValue(GOOD_COMPARISON);
    vi.spyOn(agents.tracedEvaluators, "runCaseNote").mockResolvedValue(
      GOOD_TEXT,
    );
    vi.spyOn(agents.tracedEvaluators, "runActionItems").mockResolvedValue(
      GOOD_TEXT,
    );
    vi.spyOn(agents.tracedEvaluators, "runOverall").mockResolvedValue(
      GOOD_TEXT,
    );

    await runAllEvaluators(mockClients, baseInputs);

    expect(transcriptSpy).toHaveBeenCalledWith(
      mockGemini,
      {
        audioBucket: baseInputs.audioBucket,
        audioPath: baseInputs.audioPath,
        transcriptsByProvider: baseInputs.transcriptsByProvider,
      },
      mockClients.timeout,
    );
  });
});

describe("createEvaluatorClients", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("should throw when GOOGLE_CLOUD_PROJECT is not set", () => {
    vi.stubEnv("GOOGLE_CLOUD_PROJECT", "");

    expect(() => createEvaluatorClients("US_NE")).toThrow(
      "Missing GOOGLE_CLOUD_PROJECT environment variable",
    );
  });

  test("should return clients when GOOGLE_CLOUD_PROJECT is set", () => {
    vi.stubEnv("GOOGLE_CLOUD_PROJECT", "test-project");

    const clients = createEvaluatorClients("US_NE");

    expect(clients.gemini).toBeDefined();
    expect(clients.timeout).toBe(1800000);
  });

  test("should turn off tracing for US_CO only", () => {
    vi.stubEnv("GOOGLE_CLOUD_PROJECT", "test-project");

    expect(createEvaluatorClients("US_CO").tracingEnabled).toBe(false);
    expect(createEvaluatorClients("US_NE").tracingEnabled).toBe(true);
  });
});

const CLEAN_RECORDING: AudioIssuesOutput = {
  rationale: "One meeting, clearly audible.",
  version: "1",
  grade: "GOOD",
  inaudible: { flagged: false, evidence: [] },
  gap: { flagged: false, evidence: [] },
  duplicated: { flagged: false, evidence: [] },
  multipleMeetings: { flagged: false, evidence: [] },
  backgroundNoise: { flagged: false, evidence: [] },
  sideConversation: { flagged: false, evidence: [] },
  backgroundSpeakers: { flagged: false, evidence: [] },
  other: { flagged: false, evidence: [] },
};

describe("audio issues detector", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(
      agents.tracedEvaluators,
      "runTranscriptComparison",
    ).mockResolvedValue(GOOD_COMPARISON);
    vi.spyOn(agents.tracedEvaluators, "runCaseNote").mockResolvedValue(
      GOOD_TEXT,
    );
    vi.spyOn(agents.tracedEvaluators, "runActionItems").mockResolvedValue(
      GOOD_TEXT,
    );
    vi.spyOn(agents.tracedEvaluators, "runOverall").mockResolvedValue(
      GOOD_TEXT,
    );
  });

  test("runAllEvaluators leaves it out unless asked", async () => {
    const recordingSpy = vi.spyOn(agents.tracedEvaluators, "runAudioIssues");

    const { scores } = await runAllEvaluators(mockClients, baseInputs);

    expect("audioIssues" in scores).toBe(false);
    expect(recordingSpy).not.toHaveBeenCalled();
  });

  test("runAllEvaluators includes it when asked", async () => {
    vi.spyOn(agents.tracedEvaluators, "runAudioIssues").mockResolvedValue(
      CLEAN_RECORDING,
    );

    const { scores } = await runAllEvaluators(
      { ...mockClients, runAudioIssues: true },
      baseInputs,
    );

    expect(scores.audioIssues).toEqual(CLEAN_RECORDING);
    expect(scores.caseNote).toEqual(GOOD_TEXT);
  });

  test("runAllEvaluators stores null when it fails and keeps the other scores", async () => {
    vi.spyOn(agents.tracedEvaluators, "runAudioIssues").mockRejectedValue(
      new Error("audio unavailable"),
    );

    const { scores } = await runAllEvaluators(
      { ...mockClients, runAudioIssues: true },
      baseInputs,
    );

    expect(scores.audioIssues).toBeNull();
    expect(scores.caseNote).toEqual(GOOD_TEXT);
  });
});
