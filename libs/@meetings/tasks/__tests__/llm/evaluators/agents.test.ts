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

import type { MockInstance } from "vitest";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { ZodSchema } from "zod";

import type { VertexGenerateContentOptions } from "~@meetings/tasks/llm/clients/vertex-gemini";
import * as geminiClient from "~@meetings/tasks/llm/clients/vertex-gemini";
import {
  runActionItems,
  runAudioIssues,
  runCaseNote,
  runOverall,
  runTranscriptComparison,
} from "~@meetings/tasks/llm/evaluators/agents";
import { EVALUATOR_PROMPTS } from "~@meetings/tasks/llm/evaluators/prompts";
import {
  AUDIO_ISSUES_VERSION,
  AudioIssuesModelOutputSchema,
  AudioIssuesOutput,
  EvaluatorInputs,
  TextEvaluatorOutput,
  TranscriptComparisonOutput,
} from "~@meetings/tasks/llm/evaluators/schemas";
import { mockVertexGemini as mockGemini } from "~@meetings/tasks/test/setup";

// Make traceable a passthrough so we can call the wrapped agents in tests
// without a LangSmith client being configured.
vi.mock("langsmith/traceable", () => ({
  traceable: (fn: (...args: unknown[]) => unknown) => fn,
}));

type GenerateSpy = MockInstance<
  (opts: VertexGenerateContentOptions<ZodSchema>) => Promise<unknown>
>;

function spyOnGenerate() {
  return vi.spyOn(
    geminiClient,
    "generateVertexContentWithZodSchema",
  ) as unknown as GenerateSpy;
}

const GOOD_TEXT_RESULT: TextEvaluatorOutput = {
  rationale: "Accurate and complete.",
  grade: "GOOD",
  hallucinations: [],
  omissions: [],
};

const baseInputs: EvaluatorInputs = {
  audioBucket: "test-bucket",
  audioPath: "meetings/final.m4a",
  transcriptsByProvider: {
    assemblyai: "Speaker A: Hello.\nSpeaker B: Hi.",
    deepgram: "A: Hello.\nB: Hi.",
  },
  bestTranscript: "Speaker A: Hello.\nSpeaker B: Hi.",
  caseNote: "Client greeted officer warmly.",
  actionItems: [
    {
      assignee: "Client",
      task: "Submit proof of address",
      deadline: null,
      context: null,
      evidenceQuotes: [],
    },
  ],
};

describe("Evaluator Agents", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("runTranscriptComparison", () => {
    test.each([
      {
        provider: "assemblyai",
        assemblyAiGrade: "PARTIAL",
        deepgramGrade: "NONE",
      },
      {
        provider: "deepgram",
        assemblyAiGrade: "NONE",
        deepgramGrade: "PARTIAL",
      },
    ] as const)(
      "should grade a $provider-only transcript against the audio",
      async ({ provider, assemblyAiGrade, deepgramGrade }) => {
        vi.spyOn(geminiClient, "audioFilePart").mockResolvedValue({
          fileData: {
            fileUri: "gs://gemini-files/audio-123",
            mimeType: "audio/m4a",
          },
        });
        const generateSpy = spyOnGenerate().mockResolvedValue({
          rationale: "Drops the closing minute.",
          grade: "PARTIAL",
          missingSections: ["Closing scheduling discussion"],
          inaccuracies: [],
        });

        const result = await runTranscriptComparison(mockGemini, {
          audioBucket: "test-bucket",
          audioPath: "meetings/final.m4a",
          transcriptsByProvider: { [provider]: "Only transcript." },
        });

        expect(geminiClient.audioFilePart).toHaveBeenCalled();
        const parts = generateSpy.mock.calls[0]?.[0]?.parts as Array<{
          text?: string;
        }>;
        expect(parts.find((p) => p.text)?.text).toContain("Only transcript.");
        expect(result).toEqual({
          rationale: "Drops the closing minute.",
          winner: "SINGLE_PROVIDER",
          assemblyAiGrade,
          deepgramGrade,
          missingSections: ["Closing scheduling discussion"],
          inaccuracies: [],
        } satisfies TranscriptComparisonOutput);
      },
    );

    test("should return NONE without calling the judge when both transcripts are missing", async () => {
      const generateSpy = spyOnGenerate();

      const result = await runTranscriptComparison(mockGemini, {
        audioBucket: "test-bucket",
        audioPath: "meetings/final.m4a",
        transcriptsByProvider: {},
      });

      expect(result.winner).toBe("NONE");
      expect(generateSpy).not.toHaveBeenCalled();
    });

    test("should point the judge at the audio and call Gemini when both transcripts are present", async () => {
      const expectedComparison: TranscriptComparisonOutput = {
        rationale: "AssemblyAI was more accurate.",
        winner: "ASSEMBLYAI",
        assemblyAiGrade: "GOOD",
        deepgramGrade: "PARTIAL",
      };

      vi.spyOn(geminiClient, "audioFilePart").mockResolvedValue({
        fileData: {
          fileUri: "gs://gemini-files/audio-123",
          mimeType: "audio/m4a",
        },
      });
      spyOnGenerate().mockResolvedValue(expectedComparison);

      const result = await runTranscriptComparison(mockGemini, {
        audioBucket: baseInputs.audioBucket,
        audioPath: baseInputs.audioPath,
        transcriptsByProvider: baseInputs.transcriptsByProvider,
      });

      expect(geminiClient.audioFilePart).toHaveBeenCalledWith(
        baseInputs.audioBucket,
        baseInputs.audioPath,
      );
      expect(
        geminiClient.generateVertexContentWithZodSchema,
      ).toHaveBeenCalled();
      expect(result).toEqual(expectedComparison);
    });

    test("should forward the timeout to Gemini", async () => {
      vi.spyOn(geminiClient, "audioFilePart").mockResolvedValue({
        fileData: {
          fileUri: "gs://gemini-files/audio-123",
          mimeType: "audio/m4a",
        },
      });
      const generateSpy = spyOnGenerate().mockResolvedValue({
        rationale: "ok",
        winner: "ABOUT_THE_SAME",
        assemblyAiGrade: "GOOD",
        deepgramGrade: "GOOD",
      } satisfies TranscriptComparisonOutput);

      await runTranscriptComparison(
        mockGemini,
        {
          audioBucket: baseInputs.audioBucket,
          audioPath: baseInputs.audioPath,
          transcriptsByProvider: baseInputs.transcriptsByProvider,
        },
        30000,
      );

      expect(generateSpy).toHaveBeenCalledWith(
        expect.objectContaining({ timeout: 30000 }),
      );
    });

    test("should include both transcript texts in the user prompt parts", async () => {
      vi.spyOn(geminiClient, "audioFilePart").mockResolvedValue({
        fileData: { fileUri: "gs://files/audio", mimeType: "audio/mp4" },
      });
      const generateSpy = spyOnGenerate().mockResolvedValue({
        rationale: "ok",
        winner: "DEEPGRAM",
        assemblyAiGrade: "PARTIAL",
        deepgramGrade: "GOOD",
      } satisfies TranscriptComparisonOutput);

      await runTranscriptComparison(mockGemini, {
        audioBucket: "bucket",
        audioPath: "path.m4a",
        transcriptsByProvider: {
          assemblyai: "AssemblyAI text here",
          deepgram: "Deepgram text here",
        },
      });

      const callArgs = generateSpy.mock.calls[0]?.[0];
      const parts = callArgs?.parts;
      expect(Array.isArray(parts)).toBe(true);
      // second part should be the text prompt containing both transcripts
      const textPart = (parts as Array<{ text?: string }>).find(
        (p) => p.text !== undefined,
      );
      expect(textPart?.text).toContain("AssemblyAI text here");
      expect(textPart?.text).toContain("Deepgram text here");
    });
  });

  describe("runCaseNote", () => {
    test("should call Gemini with transcript and case note", async () => {
      const generateSpy = spyOnGenerate().mockResolvedValue(GOOD_TEXT_RESULT);

      const result = await runCaseNote(mockGemini, {
        bestTranscript: baseInputs.bestTranscript,
        caseNote: baseInputs.caseNote,
        meetingContext: undefined,
      });

      expect(generateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          client: mockGemini,
          schema: expect.any(Object),
        }),
      );
      expect(result).toEqual(GOOD_TEXT_RESULT);
    });

    test("should pass meeting context to the prompt", async () => {
      const generateSpy = spyOnGenerate().mockResolvedValue(GOOD_TEXT_RESULT);

      await runCaseNote(mockGemini, {
        bestTranscript: baseInputs.bestTranscript,
        caseNote: baseInputs.caseNote,
        meetingContext: {
          personName: "John Doe",
          staffEmail: "officer@agency.gov",
        },
      });

      const callArgs = generateSpy.mock.calls[0]?.[0];
      expect(String(callArgs?.parts)).toContain("John Doe");
    });

    test("should pass the meeting start to the prompt", async () => {
      const generateSpy = spyOnGenerate().mockResolvedValue(GOOD_TEXT_RESULT);

      await runCaseNote(mockGemini, {
        bestTranscript: baseInputs.bestTranscript,
        caseNote: baseInputs.caseNote,
        meetingContext: {
          meetingStart: "Thursday, September 24, 2026 at 7:30 PM CDT",
        },
      });

      const callArgs = generateSpy.mock.calls[0]?.[0];
      expect(String(callArgs?.parts)).toContain(
        "Meeting date and time: Thursday, September 24, 2026 at 7:30 PM CDT",
      );
    });

    test("should forward timeout", async () => {
      const generateSpy = spyOnGenerate().mockResolvedValue(GOOD_TEXT_RESULT);

      await runCaseNote(
        mockGemini,
        {
          bestTranscript: baseInputs.bestTranscript,
          caseNote: baseInputs.caseNote,
        },
        5000,
      );

      expect(generateSpy).toHaveBeenCalledWith(
        expect.objectContaining({ timeout: 5000 }),
      );
    });
  });

  describe("runActionItems", () => {
    test("should call Gemini with JSON-serialized action items", async () => {
      const generateSpy = spyOnGenerate().mockResolvedValue(GOOD_TEXT_RESULT);

      await runActionItems(mockGemini, {
        bestTranscript: baseInputs.bestTranscript,
        actionItems: baseInputs.actionItems,
        meetingContext: undefined,
      });

      const callArgs = generateSpy.mock.calls[0]?.[0];
      expect(String(callArgs?.parts)).toContain("Submit proof of address");
    });

    test("should forward timeout", async () => {
      const generateSpy = spyOnGenerate().mockResolvedValue(GOOD_TEXT_RESULT);

      await runActionItems(
        mockGemini,
        {
          bestTranscript: baseInputs.bestTranscript,
          actionItems: [],
        },
        8000,
      );

      expect(generateSpy).toHaveBeenCalledWith(
        expect.objectContaining({ timeout: 8000 }),
      );
    });
  });

  describe("runOverall", () => {
    test("should call Gemini with all output sections", async () => {
      const generateSpy = spyOnGenerate().mockResolvedValue(GOOD_TEXT_RESULT);

      await runOverall(mockGemini, {
        bestTranscript: baseInputs.bestTranscript,
        caseNote: baseInputs.caseNote,
        actionItems: baseInputs.actionItems,
        meetingContext: undefined,
      });

      const callArgs = generateSpy.mock.calls[0]?.[0];
      const partsStr = String(callArgs?.parts);
      expect(partsStr).toContain(baseInputs.caseNote);
      expect(partsStr).toContain("Submit proof of address");
    });

    test("should forward timeout", async () => {
      const generateSpy = spyOnGenerate().mockResolvedValue(GOOD_TEXT_RESULT);

      await runOverall(
        mockGemini,
        {
          bestTranscript: "transcript",
          caseNote: "note",
          actionItems: [],
        },
        20000,
      );

      expect(generateSpy).toHaveBeenCalledWith(
        expect.objectContaining({ timeout: 20000 }),
      );
    });

    test("should include meeting context in prompt when provided", async () => {
      const generateSpy = spyOnGenerate().mockResolvedValue(GOOD_TEXT_RESULT);

      await runOverall(mockGemini, {
        bestTranscript: "transcript",
        caseNote: "note",
        actionItems: [],
        meetingContext: { staffNotes: "Client was late." },
      });

      const callArgs = generateSpy.mock.calls[0]?.[0];
      expect(String(callArgs?.parts)).toContain("Client was late.");
    });
  });

  describe("runAudioIssues", () => {
    const clean = { flagged: false, evidence: [] };
    const output = {
      rationale: "One meeting, clearly audible.",
      inaudible: clean,
      gap: clean,
      duplicated: clean,
      multipleMeetings: clean,
      backgroundNoise: clean,
      sideConversation: clean,
      backgroundSpeakers: clean,
      other: clean,
    };

    const userPrompt = (spy: GenerateSpy) => {
      const parts = spy.mock.calls[0]?.[0]?.parts as Array<{ text?: string }>;
      return parts.find((p) => p.text)?.text ?? "";
    };

    beforeEach(() => {
      vi.spyOn(geminiClient, "audioFilePart").mockResolvedValue({
        fileData: { fileUri: "gs://test-bucket/meetings/final.m4a" },
      });
    });

    test("sends the audio and returns the detector's output", async () => {
      const generateSpy = spyOnGenerate().mockResolvedValue(output);

      const result = await runAudioIssues(mockGemini, baseInputs);

      expect(result).toEqual({
        ...output,
        version: AUDIO_ISSUES_VERSION,
        grade: "GOOD",
      } satisfies AudioIssuesOutput);
      expect(geminiClient.audioFilePart).toHaveBeenCalledWith(
        "test-bucket",
        "meetings/final.m4a",
      );
      expect(generateSpy.mock.calls[0]?.[0]).toMatchObject({
        schema: AudioIssuesModelOutputSchema,
        systemInstruction: EVALUATOR_PROMPTS.AUDIO_ISSUES.SYSTEM,
      });
    });

    test("grades BAD when any issue type is flagged", async () => {
      spyOnGenerate().mockResolvedValue({
        ...output,
        sideConversation: {
          flagged: true,
          evidence: [{ description: "Coworker chat reached the case note." }],
        },
      });

      const result = await runAudioIssues(mockGemini, baseInputs);

      expect(result?.grade).toBe("BAD");
    });

    test("converts the detector's m:ss times to milliseconds", async () => {
      spyOnGenerate().mockResolvedValue({
        ...output,
        multipleMeetings: {
          flagged: true,
          evidence: [
            { description: "Second client arrives.", time: "28:42-75:05" },
            { description: "Unparseable time.", time: "around 3 minutes" },
            { description: "No time." },
          ],
        },
      });

      const result = await runAudioIssues(mockGemini, baseInputs);

      expect(result?.multipleMeetings.evidence).toEqual([
        {
          description: "Second client arrives.",
          startMs: 1722000,
          endMs: 4505000,
        },
        { description: "Unparseable time." },
        { description: "No time." },
      ]);
    });

    test("lists missing time in the prompt", async () => {
      const generateSpy = spyOnGenerate().mockResolvedValue(output);

      await runAudioIssues(mockGemini, {
        ...baseInputs,
        missingAudioMs: 4500000,
      });

      const prompt = userPrompt(generateSpy);
      expect(prompt).toContain("(includes deliberate pauses): 75:00");
    });

    test("reports 10 seconds or less of missing time as none", async () => {
      const generateSpy = spyOnGenerate().mockResolvedValue(output);

      await runAudioIssues(mockGemini, {
        ...baseInputs,
        missingAudioMs: 10000,
      });

      const prompt = userPrompt(generateSpy);
      expect(prompt).toContain("(includes deliberate pauses): none");
      expect(prompt).not.toContain("0:10");
    });

    test("says when missing time is unknown", async () => {
      const generateSpy = spyOnGenerate().mockResolvedValue(output);

      await runAudioIssues(mockGemini, {
        ...baseInputs,
        missingAudioMs: null,
      });

      const prompt = userPrompt(generateSpy);
      expect(prompt).toContain("(includes deliberate pauses): unknown");
    });

    test("prefers the timestamped transcript", async () => {
      const generateSpy = spyOnGenerate().mockResolvedValue(output);

      await runAudioIssues(mockGemini, {
        ...baseInputs,
        timestampedBestTranscript: "0:03 [A]: Hello.",
      });

      expect(userPrompt(generateSpy)).toContain("0:03 [A]: Hello.");
    });

    test("falls back to the plain transcript", async () => {
      const generateSpy = spyOnGenerate().mockResolvedValue(output);

      await runAudioIssues(mockGemini, baseInputs);

      expect(userPrompt(generateSpy)).toContain(baseInputs.bestTranscript);
    });

    test("includes the case note and action items", async () => {
      const generateSpy = spyOnGenerate().mockResolvedValue(output);

      await runAudioIssues(mockGemini, baseInputs);

      expect(userPrompt(generateSpy)).toContain(baseInputs.caseNote);
      expect(userPrompt(generateSpy)).toContain("Submit proof of address");
    });

    test("returns null in local mode without calling Gemini", async () => {
      vi.stubEnv("IS_LOCAL_MODE", "true");
      const generateSpy = spyOnGenerate();

      const result = await runAudioIssues(mockGemini, baseInputs);

      expect(result).toBeNull();
      expect(geminiClient.audioFilePart).not.toHaveBeenCalled();
      expect(generateSpy).not.toHaveBeenCalled();
      vi.unstubAllEnvs();
    });

    test("forwards the timeout", async () => {
      const generateSpy = spyOnGenerate().mockResolvedValue(output);

      await runAudioIssues(mockGemini, baseInputs, 1234);

      expect(generateSpy.mock.calls[0]?.[0]?.timeout).toBe(1234);
    });
  });
});
