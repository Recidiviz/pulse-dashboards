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

import { GoogleGenAI } from "@google/genai";
import { File } from "@google-cloud/storage";
import type { MockInstance } from "vitest";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { z } from "zod";

import { zodToGeminiResponseSchema } from "~@meetings/tasks/llm/clients/gemini";
import {
  audioFilePart,
  createVertexGeminiClient,
  generateVertexContentWithZodSchema,
} from "~@meetings/tasks/llm/clients/vertex-gemini";
import { VerificationPayloadSchema } from "~@meetings/tasks/llm/schemas";
import { mockVertexGemini as mockGemini } from "~@meetings/tasks/test/setup";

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

describe("Vertex Gemini Client", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("createVertexGeminiClient", () => {
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    test("should throw when GOOGLE_CLOUD_PROJECT is not set", () => {
      vi.stubEnv("GOOGLE_CLOUD_PROJECT", "");

      expect(() => createVertexGeminiClient()).toThrow(
        "Missing GOOGLE_CLOUD_PROJECT environment variable",
      );
      expect(GoogleGenAI).not.toHaveBeenCalled();
    });

    test("should default the location to us", () => {
      vi.stubEnv("GOOGLE_CLOUD_PROJECT", "test-project");
      delete process.env["GOOGLE_CLOUD_LOCATION"];

      createVertexGeminiClient();

      expect(GoogleGenAI).toHaveBeenCalledWith({
        vertexai: true,
        project: "test-project",
        location: "us",
      });
    });

    test("should use GOOGLE_CLOUD_LOCATION when set", () => {
      vi.stubEnv("GOOGLE_CLOUD_PROJECT", "test-project");
      vi.stubEnv("GOOGLE_CLOUD_LOCATION", "us-east4");

      createVertexGeminiClient();

      expect(GoogleGenAI).toHaveBeenCalledWith({
        vertexai: true,
        project: "test-project",
        location: "us-east4",
      });
    });
  });

  describe("generateVertexContentWithZodSchema", () => {
    const generateContent = vi.mocked(mockGemini.models.generateContent);

    function mockResponseText(text: string | undefined) {
      generateContent.mockResolvedValue({ text } as never);
    }

    function lastRequest() {
      const request = generateContent.mock.calls.at(-1)?.[0];
      if (!request) {
        throw new Error("generateContent was not called");
      }
      return request;
    }

    test("should return the parsed response", async () => {
      const schema = z.object({
        verifications: z.array(
          z.object({
            claimId: z.string(),
            evidenceQuotes: z.array(z.string()),
          }),
        ),
      });
      const mockResponse = {
        verifications: [
          {
            claimId: "ACT_0",
            evidenceQuotes: ["Quote from transcript"],
          },
        ],
      };
      mockResponseText(JSON.stringify(mockResponse));

      const result = await generateVertexContentWithZodSchema({
        client: mockGemini,
        systemInstruction: "You are a verification assistant",
        parts: "Verify these claims",
        schema,
      });

      expect(result).toEqual(mockResponse);
    });

    test("should use the default model when not specified", async () => {
      mockResponseText(JSON.stringify({ test: "value" }));

      await generateVertexContentWithZodSchema({
        client: mockGemini,
        systemInstruction: "Test",
        parts: "Test message",
        schema: z.object({ test: z.string() }),
      });

      expect(lastRequest().model).toBe("gemini-3.8-flash");
    });

    test("should use a custom model name when provided", async () => {
      mockResponseText(JSON.stringify({ test: "value" }));

      await generateVertexContentWithZodSchema({
        client: mockGemini,
        systemInstruction: "Test",
        parts: "Test message",
        schema: z.object({ test: z.string() }),
        modelName: "gemini-1.5-pro",
      });

      expect(lastRequest().model).toBe("gemini-1.5-pro");
    });

    test("should send the system instruction, JSON mime type, and temperature 1", async () => {
      mockResponseText(JSON.stringify({ data: "test" }));

      await generateVertexContentWithZodSchema({
        client: mockGemini,
        systemInstruction: "You are a verification assistant",
        parts: "Test",
        schema: z.object({ data: z.string() }),
      });

      expect(lastRequest().config).toEqual(
        expect.objectContaining({
          systemInstruction: "You are a verification assistant",
          responseMimeType: "application/json",
          temperature: 1,
        }),
      );
    });

    test("should report the model, token usage, and latency to onCall", async () => {
      generateContent.mockResolvedValue({
        text: JSON.stringify({ data: "test" }),
        usageMetadata: {
          promptTokenCount: 900,
          candidatesTokenCount: 150,
          totalTokenCount: 1300,
        },
      } as never);
      const onCall = vi.fn();

      await generateVertexContentWithZodSchema({
        client: mockGemini,
        systemInstruction: "Test",
        parts: "Test",
        schema: z.object({ data: z.string() }),
        modelName: "gemini-3.8-flash",
        onCall,
      });

      // Output tokens include thinking tokens, so they exceed candidatesTokenCount
      expect(onCall).toHaveBeenCalledWith({
        model: "gemini-3.8-flash",
        inputTokens: 900,
        outputTokens: 400,
        latencyMs: expect.any(Number),
      });
    });

    test("should report undefined token counts when usage metadata is missing", async () => {
      mockResponseText(JSON.stringify({ data: "test" }));
      const onCall = vi.fn();

      await generateVertexContentWithZodSchema({
        client: mockGemini,
        systemInstruction: "Test",
        parts: "Test",
        schema: z.object({ data: z.string() }),
        onCall,
      });

      expect(onCall).toHaveBeenCalledWith({
        model: "gemini-3.8-flash",
        inputTokens: undefined,
        outputTokens: undefined,
        latencyMs: expect.any(Number),
      });
    });

    test("should call onCall even when the response fails to parse", async () => {
      mockResponseText(JSON.stringify({ wrong_field: "value" }));
      const onCall = vi.fn();

      await expect(
        generateVertexContentWithZodSchema({
          client: mockGemini,
          systemInstruction: "Test",
          parts: "Test",
          schema: z.object({ required_field: z.string() }),
          onCall,
        }),
      ).rejects.toThrow();
      expect(onCall).toHaveBeenCalledOnce();
    });

    test("should send the converted schema as responseJsonSchema", async () => {
      const schema = z.object({ items: z.array(z.string()) });
      mockResponseText(JSON.stringify({ items: ["a", "b"] }));

      await generateVertexContentWithZodSchema({
        client: mockGemini,
        systemInstruction: "Test",
        parts: "Test",
        schema,
      });

      expect(lastRequest().config?.responseJsonSchema).toEqual(
        zodToGeminiResponseSchema(schema),
      );
    });

    test("should pass the timeout as httpOptions.timeout", async () => {
      mockResponseText(JSON.stringify({ test: "value" }));

      await generateVertexContentWithZodSchema({
        client: mockGemini,
        systemInstruction: "Test",
        parts: "Test",
        schema: z.object({ test: z.string() }),
        timeout: 1800000,
      });

      expect(lastRequest().config?.httpOptions).toEqual({ timeout: 1800000 });
    });

    test("should omit httpOptions when no timeout is specified", async () => {
      mockResponseText(JSON.stringify({ test: "value" }));

      await generateVertexContentWithZodSchema({
        client: mockGemini,
        systemInstruction: "Test",
        parts: "Test",
        schema: z.object({ test: z.string() }),
      });

      expect(lastRequest().config).not.toHaveProperty("httpOptions");
    });

    test("should send a string message as the contents", async () => {
      mockResponseText(JSON.stringify({ result: "success" }));

      await generateVertexContentWithZodSchema({
        client: mockGemini,
        systemInstruction: "System prompt",
        parts: "User prompt with specific content",
        schema: z.object({ result: z.string() }),
      });

      expect(lastRequest().contents).toBe("User prompt with specific content");
    });

    test("should wrap content parts in a single user turn", async () => {
      mockResponseText(JSON.stringify({ result: "success" }));
      const parts = [
        {
          fileData: {
            fileUri: "gs://test-audio-bucket/meetings/final.m4a",
            mimeType: "audio/mp4",
          },
        },
        { text: "Compare the transcripts" },
      ];

      await generateVertexContentWithZodSchema({
        client: mockGemini,
        systemInstruction: "System prompt",
        parts,
        schema: z.object({ result: z.string() }),
      });

      expect(lastRequest().contents).toEqual([{ role: "user", parts }]);
    });

    test("should validate the response against the Zod schema", async () => {
      mockResponseText(JSON.stringify({ wrong_field: "value" }));

      await expect(
        generateVertexContentWithZodSchema({
          client: mockGemini,
          systemInstruction: "Test",
          parts: "Test",
          schema: z.object({ required_field: z.string() }),
        }),
      ).rejects.toThrow();
    });

    test("should handle a complex verification payload", async () => {
      const mockVerification = {
        verifications: [
          {
            claimId: "ACT_0",
            evidenceQuotes: ["First quote", "Second quote"],
            confidence: "HIGH",
            ambiguity: "LOW",
          },
          {
            claimId: "UPD_0",
            evidenceQuotes: ["Evidence for update"],
            confidence: "MEDIUM",
            ambiguity: "MEDIUM",
          },
        ],
      };
      mockResponseText(JSON.stringify(mockVerification));

      const result = await generateVertexContentWithZodSchema({
        client: mockGemini,
        systemInstruction: "Verify claims",
        parts: "Claims and transcript",
        schema: VerificationPayloadSchema,
      });

      expect(result).toEqual(mockVerification);
      expect(result.verifications).toHaveLength(2);
      expect(result.verifications[0]?.evidenceQuotes).toHaveLength(2);
    });

    test("should throw on invalid JSON in the response", async () => {
      mockResponseText("invalid json {");

      await expect(
        generateVertexContentWithZodSchema({
          client: mockGemini,
          systemInstruction: "Test",
          parts: "Test",
          schema: z.object({ test: z.string() }),
        }),
      ).rejects.toThrow();
    });

    test("should throw when the response has no text", async () => {
      mockResponseText(undefined);

      await expect(
        generateVertexContentWithZodSchema({
          client: mockGemini,
          systemInstruction: "Test",
          parts: "Test",
          schema: z.object({ test: z.string() }),
        }),
      ).rejects.toThrow("Gemini returned a response with no text");
    });
  });

  describe("Sentry instrumentation", () => {
    const generateContent = vi.mocked(mockGemini.models.generateContent);
    const schema = z.object({ test: z.string() });
    const validText = JSON.stringify({ test: "value" });

    function mockResponse(response: Record<string, unknown>) {
      generateContent.mockResolvedValue(response as never);
    }

    test("opens a gen_ai.chat span named for the model", async () => {
      mockResponse({ text: validText });

      await generateVertexContentWithZodSchema({
        client: mockGemini,
        systemInstruction: "Test",
        parts: "Test",
        schema,
        caller: "verification",
      });

      expect(startSpan).toHaveBeenCalledWith(
        expect.objectContaining({
          op: "gen_ai.chat",
          name: "chat gemini-3.8-flash",
          attributes: expect.objectContaining({
            "gen_ai.provider.name": "gcp.vertex_ai",
            "gen_ai.operation.name": "chat",
            "gen_ai.request.model": "gemini-3.8-flash",
            "gen_ai.request.temperature": 1,
            "meetings.llm.caller": "verification",
            "meetings.llm.multimodal": false,
          }),
        }),
        expect.any(Function),
      );
    });

    test("labels an unlabeled call site as unknown", async () => {
      mockResponse({ text: validText });

      await generateVertexContentWithZodSchema({
        client: mockGemini,
        systemInstruction: "Test",
        parts: "Test",
        schema,
      });

      expect(vi.mocked(startSpan).mock.calls[0]?.[0]).toMatchObject({
        attributes: expect.objectContaining({
          "meetings.llm.caller": "unknown",
        }),
      });
    });

    test("names the span for a model override", async () => {
      mockResponse({ text: validText });

      await generateVertexContentWithZodSchema({
        client: mockGemini,
        systemInstruction: "Test",
        parts: "Test",
        schema,
        modelName: "gemini-1.5-pro",
      });

      expect(startSpan).toHaveBeenCalledWith(
        expect.objectContaining({ name: "chat gemini-1.5-pro" }),
        expect.any(Function),
      );
    });

    test("records the request timeout only when one is set", async () => {
      mockResponse({ text: validText });
      await generateVertexContentWithZodSchema({
        client: mockGemini,
        systemInstruction: "Test",
        parts: "Test",
        schema,
        timeout: 1_800_000,
      });

      expect(vi.mocked(startSpan).mock.calls[0]?.[0]).toMatchObject({
        attributes: expect.objectContaining({
          "meetings.llm.request_timeout_ms": 1_800_000,
        }),
      });

      vi.clearAllMocks();
      mockResponse({ text: validText });
      await generateVertexContentWithZodSchema({
        client: mockGemini,
        systemInstruction: "Test",
        parts: "Test",
        schema,
      });

      const attributes = (
        vi.mocked(startSpan).mock.calls[0]?.[0] as {
          attributes: Record<string, unknown>;
        }
      ).attributes;
      expect(attributes).not.toHaveProperty("meetings.llm.request_timeout_ms");
    });

    test("flags a multimodal request", async () => {
      mockResponse({ text: validText });

      await generateVertexContentWithZodSchema({
        client: mockGemini,
        systemInstruction: "Test",
        parts: [
          { fileData: { mimeType: "audio/mpeg", fileUri: "gs://audio" } },
          { text: "Compare these transcripts" },
        ],
        schema,
        caller: "evaluator.transcript_comparison",
      });

      expect(vi.mocked(startSpan).mock.calls[0]?.[0]).toMatchObject({
        attributes: expect.objectContaining({
          "meetings.llm.multimodal": true,
          "meetings.llm.caller": "evaluator.transcript_comparison",
        }),
      });
    });

    test("records token usage including thinking tokens", async () => {
      mockResponse({
        text: validText,
        usageMetadata: {
          promptTokenCount: 9000,
          candidatesTokenCount: 400,
          totalTokenCount: 9528,
          cachedContentTokenCount: 2000,
          thoughtsTokenCount: 128,
        },
        candidates: [{ finishReason: "STOP" }],
      });

      await generateVertexContentWithZodSchema({
        client: mockGemini,
        systemInstruction: "Test",
        parts: "Test",
        schema,
      });

      // Output tokens include thinking tokens, as OpenAI's completion_tokens include reasoning
      expect(spanAttributes()).toMatchObject({
        "gen_ai.usage.input_tokens": 9000,
        "gen_ai.usage.output_tokens": 528,
        "gen_ai.usage.total_tokens": 9528,
        "gen_ai.usage.input_tokens.cached": 2000,
        "gen_ai.usage.output_tokens.reasoning": 128,
        "gen_ai.response.finish_reasons": ["STOP"],
      });
    });

    test("counts candidate tokens alone as output when there are no thinking tokens", async () => {
      mockResponse({
        text: validText,
        usageMetadata: {
          promptTokenCount: 9000,
          candidatesTokenCount: 400,
          totalTokenCount: 9400,
        },
      });

      await generateVertexContentWithZodSchema({
        client: mockGemini,
        systemInstruction: "Test",
        parts: "Test",
        schema,
      });

      expect(spanAttributes()["gen_ai.usage.output_tokens"]).toBe(400);
      expect(Object.keys(spanAttributes())).not.toContain(
        "gen_ai.usage.output_tokens.reasoning",
      );
    });

    test("records the response model and id", async () => {
      mockResponse({
        text: validText,
        modelVersion: "gemini-3.8-flash-001",
        responseId: "resp-123",
      });

      await generateVertexContentWithZodSchema({
        client: mockGemini,
        systemInstruction: "Test",
        parts: "Test",
        schema,
      });

      expect(spanAttributes()).toMatchObject({
        "gen_ai.response.model": "gemini-3.8-flash-001",
        "gen_ai.response.id": "resp-123",
      });
    });

    test("records no token or response attributes when the response carries none", async () => {
      mockResponse({ text: validText });

      await generateVertexContentWithZodSchema({
        client: mockGemini,
        systemInstruction: "Test",
        parts: "Test",
        schema,
      });

      expect(Object.keys(spanAttributes())).toEqual([]);
    });

    test("marks a response with no text as an empty_response", async () => {
      mockResponse({
        text: undefined,
        candidates: [{ finishReason: "SAFETY" }],
      });

      await expect(
        generateVertexContentWithZodSchema({
          client: mockGemini,
          systemInstruction: "Test",
          parts: "Test",
          schema,
        }),
      ).rejects.toThrow("Gemini returned a response with no text");

      expect(spanAttributes()).toMatchObject({
        "gen_ai.response.validation_error": "empty_response",
        "gen_ai.response.finish_reasons": ["SAFETY"],
      });
      expect(mockSpan.setStatus).toHaveBeenCalledWith({
        code: 2,
        message: "invalid_argument",
      });
    });

    test("marks malformed JSON as a json validation failure", async () => {
      mockResponse({ text: "not json" });

      await expect(
        generateVertexContentWithZodSchema({
          client: mockGemini,
          systemInstruction: "Test",
          parts: "Test",
          schema,
        }),
      ).rejects.toThrow();

      expect(spanAttributes()["gen_ai.response.validation_error"]).toBe("json");
    });

    test("marks a schema mismatch as a validation failure", async () => {
      mockResponse({ text: JSON.stringify({ wrongField: "x" }) });

      await expect(
        generateVertexContentWithZodSchema({
          client: mockGemini,
          systemInstruction: "Test",
          parts: "Test",
          schema,
        }),
      ).rejects.toThrow();

      expect(spanAttributes()["gen_ai.response.validation_error"]).toBe(
        "schema",
      );
    });

    test("never puts prompt or model output on the span", async () => {
      const prompt = "Client disclosed a relapse during the home visit";
      const output = "Client reported a relapse";
      mockResponse({ text: JSON.stringify({ test: output }) });

      await generateVertexContentWithZodSchema({
        client: mockGemini,
        systemInstruction: prompt,
        parts: prompt,
        schema,
        caller: "verification",
      });

      const recorded = JSON.stringify([
        spanAttributes(),
        vi.mocked(startSpan).mock.calls.map(([options]) => options),
      ]);
      expect(recorded).not.toContain(prompt);
      expect(recorded).not.toContain(output);
      expect(
        Object.keys(spanAttributes()).filter((key) =>
          /messages|prompt|content|transcript|instruction/.test(key),
        ),
      ).toEqual([]);
    });
  });

  describe("audioFilePart", () => {
    let getMetadataSpy: MockInstance;

    beforeEach(() => {
      vi.stubEnv("AUDIO_RECORDINGS_BUCKET_NAME", "test-audio-bucket");
      getMetadataSpy = vi.spyOn(File.prototype, "getMetadata");
    });

    afterEach(() => {
      getMetadataSpy.mockRestore();
      vi.unstubAllEnvs();
    });

    test("should return a gs:// file part with the object's content type", async () => {
      getMetadataSpy.mockResolvedValue([{ contentType: "audio/mp4" }]);

      const part = await audioFilePart(
        "test-audio-bucket",
        "US_XX/meetings/final.m4a",
      );

      expect(part).toEqual({
        fileData: {
          fileUri: "gs://test-audio-bucket/US_XX/meetings/final.m4a",
          mimeType: "audio/mp4",
        },
      });
    });

    test("should fall back to audio/mpeg when the object has no content type", async () => {
      getMetadataSpy.mockResolvedValue([{}]);

      const part = await audioFilePart("test-audio-bucket", "final.mp3");

      expect(part.fileData?.mimeType).toBe("audio/mpeg");
    });

    test("should reject a bucket other than the audio recordings bucket", async () => {
      await expect(
        audioFilePart("some-other-bucket", "final.m4a"),
      ).rejects.toThrow(
        "Requested audio from bucket some-other-bucket, expected test-audio-bucket",
      );
      expect(getMetadataSpy).not.toHaveBeenCalled();
    });
  });
});
