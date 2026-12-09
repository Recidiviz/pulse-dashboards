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

import { beforeEach, describe, expect, test, vi } from "vitest";
import { z } from "zod";

import {
  completeChatWithZodSchema,
  zodToOpenAIStructuredOutputSchema,
} from "~@meetings/tasks/llm/clients/openai";
import { ExtractionOutputSchema } from "~@meetings/tasks/llm/schemas";
import { mockOpenAI } from "~@meetings/tasks/test/setup";

const { mockSpan, startSpan, setMeasurement } = vi.hoisted(() => {
  const span = { setAttribute: vi.fn(), setStatus: vi.fn(), end: vi.fn() };
  return {
    mockSpan: span,
    startSpan: vi.fn(
      (_options: unknown, callback: (s: typeof span) => unknown) =>
        callback(span),
    ),
    setMeasurement: vi.fn(),
    getActiveSpan: vi.fn(() => span),
  };
});

vi.mock("@sentry/node", () => ({ startSpan, setMeasurement }));

const spanAttributes = () =>
  Object.fromEntries(mockSpan.setAttribute.mock.calls);

const completionWith = (
  content: string | null,
  extra: Record<string, unknown> = {},
) =>
  ({
    id: "test-completion",
    object: "chat.completion",
    created: Date.now(),
    model: "gpt-6-luna-reported-snapshot",
    choices: [
      {
        index: 0,
        message: { role: "assistant", content },
        finish_reason: "stop",
      },
    ],
    ...extra,
  }) as never;

describe("OpenAI Client", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("zodToOpenAIStructuredOutputSchema", () => {
    test("should convert simple Zod schema to OpenAI format", () => {
      const schema = z.object({
        name: z.string(),
        age: z.number(),
      });

      const result = zodToOpenAIStructuredOutputSchema(schema, {
        strict: false,
        name: "test_schema",
      });

      expect(result.type).toBe("json_schema");
      expect(result.json_schema?.name).toBe("test_schema");
      expect(result.json_schema?.strict).toBe(false);
      expect(result.json_schema?.schema).toBeDefined();
      expect(result.json_schema?.schema?.["additionalProperties"]).toBe(true);
    });

    test("should set additionalProperties to false for strict mode", () => {
      const schema = z.object({
        name: z.string(),
      });

      const result = zodToOpenAIStructuredOutputSchema(schema, {
        strict: true,
        name: "strict_schema",
      });

      expect(result.json_schema?.strict).toBe(true);
      expect(result.json_schema?.schema?.["additionalProperties"]).toBe(false);
    });

    test("should convert complex nested schema", () => {
      const result = zodToOpenAIStructuredOutputSchema(ExtractionOutputSchema, {
        strict: false,
        name: "extraction",
      });

      expect(result.json_schema?.name).toBe("extraction");
      expect(result.json_schema?.schema).toBeDefined();
      expect(result.json_schema?.schema?.["properties"]).toBeDefined();
    });

    test("should remove $schema and definitions from output", () => {
      const schema = z.object({
        id: z.string(),
      });

      const result = zodToOpenAIStructuredOutputSchema(schema, {
        strict: false,
        name: "test",
      });

      expect(result.json_schema?.schema).not.toHaveProperty("$schema");
      expect(result.json_schema?.schema).not.toHaveProperty("definitions");
    });
  });

  describe("completeChatWithZodSchema", () => {
    test("should successfully complete chat with valid response", async () => {
      const schema = z.object({
        actionItems: z.array(z.object({ task: z.string() })),
      });

      const mockResponse = {
        actionItems: [{ task: "Complete application" }],
      };

      vi.mocked(mockOpenAI.chat.completions.create).mockResolvedValueOnce({
        id: "test-completion",
        object: "chat.completion",
        created: Date.now(),
        model: "gpt-5",
        choices: [
          {
            index: 0,
            message: {
              role: "assistant",
              content: JSON.stringify(mockResponse),
            },
            finish_reason: "stop",
          },
        ],
        usage: { prompt_tokens: 120, completion_tokens: 30 },
      } as never);

      const messages = [
        { role: "system" as const, content: "You are a helpful assistant" },
        { role: "user" as const, content: "Extract action items" },
      ];

      const onCall = vi.fn();
      const result = await completeChatWithZodSchema({
        client: mockOpenAI,
        model: "gpt-6-luna",
        messages,
        schema,
        onCall,
      });

      expect(result).toEqual(mockResponse);
      expect(onCall).toHaveBeenCalledWith({
        model: "gpt-5",
        inputTokens: 120,
        outputTokens: 30,
        latencyMs: expect.any(Number),
      });
      expect(mockOpenAI.chat.completions.create).toHaveBeenCalledWith(
        expect.objectContaining({
          model: "gpt-6-luna",
          messages,
        }),
      );
    });

    test("should use structured output format", async () => {
      const schema = ExtractionOutputSchema;

      vi.mocked(mockOpenAI.chat.completions.create).mockResolvedValueOnce({
        id: "test-completion",
        object: "chat.completion",
        created: Date.now(),
        choices: [
          {
            index: 0,
            message: {
              role: "assistant",
              content: JSON.stringify({
                actionItems: [],
                entities: [],
              }),
            },
            finish_reason: "stop",
          },
        ],
      } as never);

      await completeChatWithZodSchema({
        client: mockOpenAI,
        model: "gpt-6-luna",
        messages: [{ role: "user", content: "Test" }],
        schema,
      });

      expect(mockOpenAI.chat.completions.create).toHaveBeenCalledWith(
        expect.objectContaining({
          response_format: expect.objectContaining({
            type: "json_schema",
            json_schema: expect.objectContaining({
              name: "extraction",
              strict: true,
            }),
          }),
        }),
      );
    });

    test("should use strict mode so every schema property is required", async () => {
      // Regression test for OBT-37714: with strict mode off, the model could
      // silently omit a field (e.g. `entities`), which threw a ZodError and
      // discarded an otherwise-valid extraction. Strict mode's constrained
      // decoding guarantees every property is present in the model output, so
      // every property (recursively) must appear in the JSON schema's
      // `required` array or OpenAI will reject the request.
      const assertAllPropertiesRequired = (schema: unknown): void => {
        if (typeof schema !== "object" || schema === null) return;
        const node = schema as Record<string, unknown>;

        if (node["type"] === "object" && node["properties"]) {
          const properties = node["properties"] as Record<string, unknown>;
          const required = (node["required"] as string[] | undefined) ?? [];
          for (const key of Object.keys(properties)) {
            expect(required).toContain(key);
          }
          Object.values(properties).forEach(assertAllPropertiesRequired);
        }

        if (node["type"] === "array" && node["items"]) {
          assertAllPropertiesRequired(node["items"]);
        }
      };

      vi.mocked(mockOpenAI.chat.completions.create).mockResolvedValueOnce({
        id: "test-completion",
        object: "chat.completion",
        created: Date.now(),
        choices: [
          {
            index: 0,
            message: {
              role: "assistant",
              content: JSON.stringify({
                actionItems: [],
                entities: [],
              }),
            },
            finish_reason: "stop",
          },
        ],
      } as never);

      await completeChatWithZodSchema({
        client: mockOpenAI,
        model: "gpt-6-luna",
        messages: [{ role: "user", content: "Test" }],
        schema: ExtractionOutputSchema,
      });

      const callArg = vi.mocked(mockOpenAI.chat.completions.create).mock
        .calls[0]?.[0] as {
        response_format: { json_schema: { schema: unknown } };
      };
      assertAllPropertiesRequired(callArg.response_format.json_schema.schema);
    });

    test("should throw error when no response content", async () => {
      vi.mocked(mockOpenAI.chat.completions.create).mockResolvedValueOnce({
        id: "test-completion",
        object: "chat.completion",
        created: Date.now(),
        choices: [
          {
            index: 0,
            message: {
              role: "assistant",
              content: null,
            },
            finish_reason: "stop",
          },
        ],
      } as never);

      const schema = z.object({ test: z.string() });

      await expect(
        completeChatWithZodSchema({
          client: mockOpenAI,
          model: "gpt-6-luna",
          messages: [{ role: "user", content: "Test" }],
          schema,
        }),
      ).rejects.toThrow("No response from OpenAI");
    });

    test("should validate response against Zod schema", async () => {
      const schema = z.object({
        requiredField: z.string(),
      });

      // Mock response missing required field
      vi.mocked(mockOpenAI.chat.completions.create).mockResolvedValueOnce({
        id: "test-completion",
        object: "chat.completion",
        created: Date.now(),
        choices: [
          {
            index: 0,
            message: {
              role: "assistant",
              content: JSON.stringify({ wrongField: "value" }),
            },
            finish_reason: "stop",
          },
        ],
      } as never);

      await expect(
        completeChatWithZodSchema({
          client: mockOpenAI,
          model: "gpt-6-luna",
          messages: [{ role: "user", content: "Test" }],
          schema,
        }),
      ).rejects.toThrow();
    });

    test("should handle complex extraction schema", async () => {
      const mockExtraction = {
        actionItems: [
          {
            assignee: "Client",
            task: "Submit proof of residence",
            deadline: "2025-01-20",
            context: null,
            evidenceQuotes: [],
          },
        ],
        entities: [
          {
            value: "SAGE Program",
            entityKind: "Program",
          },
        ],
      };

      vi.mocked(mockOpenAI.chat.completions.create).mockResolvedValueOnce({
        id: "test-completion",
        object: "chat.completion",
        created: Date.now(),
        choices: [
          {
            index: 0,
            message: {
              role: "assistant",
              content: JSON.stringify(mockExtraction),
            },
            finish_reason: "stop",
          },
        ],
      } as never);

      const result = await completeChatWithZodSchema({
        client: mockOpenAI,
        model: "gpt-6-luna",
        messages: [
          { role: "system", content: "Extract from transcript" },
          { role: "user", content: "Transcript text here" },
        ],
        schema: ExtractionOutputSchema,
      });

      expect(result).toEqual(mockExtraction);
      expect(result.actionItems).toHaveLength(1);
      expect(result.actionItems[0]?.assignee).toBe("Client");
    });

    test("should throw on invalid JSON in response", async () => {
      vi.mocked(mockOpenAI.chat.completions.create).mockResolvedValueOnce({
        id: "test-completion",
        object: "chat.completion",
        created: Date.now(),
        choices: [
          {
            index: 0,
            message: {
              role: "assistant",
              content: "invalid json {",
            },
            finish_reason: "stop",
          },
        ],
      } as never);

      const schema = z.object({ test: z.string() });
      const onCall = vi.fn();

      await expect(
        completeChatWithZodSchema({
          client: mockOpenAI,
          model: "gpt-6-luna",
          messages: [{ role: "user", content: "Test" }],
          schema,
          onCall,
        }),
      ).rejects.toThrow();
      // The call is still recorded when its output can't be parsed
      expect(onCall).toHaveBeenCalledOnce();
    });
  });

  describe("Sentry instrumentation", () => {
    const schema = z.object({ task: z.string() });
    const validContent = JSON.stringify({ task: "Bring proof of employment" });

    test("opens a gen_ai.chat span named for the model", async () => {
      vi.mocked(mockOpenAI.chat.completions.create).mockResolvedValueOnce(
        completionWith(validContent),
      );

      await completeChatWithZodSchema({
        client: mockOpenAI,
        messages: [{ role: "user", content: "Test" }],
        schema,
        model: "gpt-6-luna",
        caller: "extraction",
      });

      expect(startSpan).toHaveBeenCalledWith(
        expect.objectContaining({
          op: "gen_ai.chat",
          name: "chat gpt-6-luna",
          attributes: expect.objectContaining({
            "gen_ai.provider.name": "openai",
            "gen_ai.operation.name": "chat",
            "gen_ai.request.model": "gpt-6-luna",
            "meetings.llm.caller": "extraction",
          }),
        }),
        expect.any(Function),
      );
    });

    test("labels an unlabeled call site as unknown", async () => {
      vi.mocked(mockOpenAI.chat.completions.create).mockResolvedValueOnce(
        completionWith(validContent),
      );

      await completeChatWithZodSchema({
        client: mockOpenAI,
        messages: [{ role: "user", content: "Test" }],
        schema,
        model: "gpt-6-luna",
      });

      expect(startSpan).toHaveBeenCalledWith(
        expect.objectContaining({
          attributes: expect.objectContaining({
            "meetings.llm.caller": "unknown",
          }),
        }),
        expect.any(Function),
      );
    });

    test("a model override drives both the request and the span name", async () => {
      vi.mocked(mockOpenAI.chat.completions.create).mockResolvedValueOnce(
        completionWith(validContent),
      );

      await completeChatWithZodSchema({
        client: mockOpenAI,
        messages: [{ role: "user", content: "Test" }],
        schema,
        model: "gpt-5",
      });

      expect(mockOpenAI.chat.completions.create).toHaveBeenCalledWith(
        expect.objectContaining({ model: "gpt-5" }),
      );
      expect(startSpan).toHaveBeenCalledWith(
        expect.objectContaining({ name: "chat gpt-5" }),
        expect.any(Function),
      );
    });

    test("records token usage including reasoning tokens", async () => {
      vi.mocked(mockOpenAI.chat.completions.create).mockResolvedValueOnce(
        completionWith(validContent, {
          usage: {
            prompt_tokens: 4200,
            completion_tokens: 800,
            total_tokens: 5000,
            completion_tokens_details: { reasoning_tokens: 512 },
            prompt_tokens_details: { cached_tokens: 3000 },
          },
        }),
      );

      await completeChatWithZodSchema({
        client: mockOpenAI,
        messages: [{ role: "user", content: "Test" }],
        schema,
        model: "gpt-6-luna",
        caller: "drafting",
      });

      expect(spanAttributes()).toMatchObject({
        "gen_ai.usage.input_tokens": 4200,
        "gen_ai.usage.output_tokens": 800,
        "gen_ai.usage.total_tokens": 5000,
        "gen_ai.usage.output_tokens.reasoning": 512,
        "gen_ai.usage.input_tokens.cached": 3000,
        "gen_ai.response.model": "gpt-6-luna-reported-snapshot",
      });
    });

    test("records no token attributes when the response carries no usage", async () => {
      vi.mocked(mockOpenAI.chat.completions.create).mockResolvedValueOnce(
        completionWith(validContent),
      );

      await completeChatWithZodSchema({
        client: mockOpenAI,
        messages: [{ role: "user", content: "Test" }],
        schema,
        model: "gpt-6-luna",
      });

      expect(Object.keys(spanAttributes())).not.toContain(
        "gen_ai.usage.total_tokens",
      );
    });

    test("reports token spend even when the completion has no content", async () => {
      vi.mocked(mockOpenAI.chat.completions.create).mockResolvedValueOnce(
        completionWith(null, {
          usage: {
            prompt_tokens: 4200,
            completion_tokens: 900,
            total_tokens: 5100,
            completion_tokens_details: { reasoning_tokens: 900 },
          },
        }),
      );

      await expect(
        completeChatWithZodSchema({
          client: mockOpenAI,
          messages: [{ role: "user", content: "Test" }],
          schema,
          model: "gpt-6-luna",
        }),
      ).rejects.toThrow("No response from OpenAI");

      expect(spanAttributes()).toMatchObject({
        "gen_ai.usage.total_tokens": 5100,
        "gen_ai.response.validation_error": "empty_response",
      });
    });

    test("marks a schema mismatch as a validation failure, not a call failure", async () => {
      vi.mocked(mockOpenAI.chat.completions.create).mockResolvedValueOnce(
        completionWith(JSON.stringify({ wrongField: "value" })),
      );

      await expect(
        completeChatWithZodSchema({
          client: mockOpenAI,
          messages: [{ role: "user", content: "Test" }],
          schema,
          model: "gpt-6-luna",
        }),
      ).rejects.toThrow();

      expect(spanAttributes()["gen_ai.response.validation_error"]).toBe(
        "schema",
      );
      expect(mockSpan.setStatus).toHaveBeenCalledWith({
        code: 2,
        message: "invalid_argument",
      });
    });

    test("marks malformed JSON as a json validation failure", async () => {
      vi.mocked(mockOpenAI.chat.completions.create).mockResolvedValueOnce(
        completionWith("invalid json {"),
      );

      await expect(
        completeChatWithZodSchema({
          client: mockOpenAI,
          messages: [{ role: "user", content: "Test" }],
          schema,
          model: "gpt-6-luna",
        }),
      ).rejects.toThrow();

      expect(spanAttributes()["gen_ai.response.validation_error"]).toBe("json");
    });

    test("never puts prompt or model output on the span", async () => {
      const prompt = "Client disclosed a relapse during the home visit";
      const output = "Client reported a relapse";
      vi.mocked(mockOpenAI.chat.completions.create).mockResolvedValueOnce(
        completionWith(JSON.stringify({ task: output })),
      );

      await completeChatWithZodSchema({
        client: mockOpenAI,
        messages: [{ role: "user", content: prompt }],
        schema,
        model: "gpt-6-luna",
        caller: "drafting",
      });

      const recorded = JSON.stringify([
        spanAttributes(),
        vi.mocked(startSpan).mock.calls.map(([options]) => options),
      ]);
      expect(recorded).not.toContain(prompt);
      expect(recorded).not.toContain(output);
      expect(
        Object.keys(spanAttributes()).filter((key) =>
          /messages|prompt|content|transcript/.test(key),
        ),
      ).toEqual([]);
    });
  });
});
