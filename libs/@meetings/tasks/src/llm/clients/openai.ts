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

import { startSpan } from "@sentry/node";
import { omit } from "lodash-es";
import OpenAI from "openai";
import { ChatCompletionMessageParam } from "openai/resources/chat/completions/completions";
import { ResponseFormatJSONSchema } from "openai/resources/shared";
import { ZodSchema } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";

import type { LlmCallMeta } from "~@meetings/tasks/llm/evaluation-store";
import {
  GEN_AI_PROVIDER,
  GenAiCaller,
  parseGenAiJson,
  recordGenAiValidationFailure,
  recordOpenAiCompletion,
} from "~@meetings/tasks/llm/metrics";

type StructuredOutputSchemaOptions = {
  strict: boolean;
  name: string;
};

export function zodToOpenAIStructuredOutputSchema(
  schema: ZodSchema,
  options: StructuredOutputSchemaOptions,
): ResponseFormatJSONSchema {
  const { strict = false, name = "schema" } = options;

  // Convert Zod schema to JSON Schema for structured outputs
  // Use "root" strategy to properly handle recursive schemas (e.g., MinuteItemSchema)
  const jsonSchemaRaw = zodToJsonSchema(schema, {
    $refStrategy: "root",
  });

  const openAISchema = {
    // Clean up the schema for OpenAI Structured Outputs
    ...omit(jsonSchemaRaw, ["$schema"]),
    // Ensure additionalProperties is false for strict mode
    additionalProperties: !strict,
  };

  return {
    type: "json_schema",
    json_schema: {
      name,
      strict,
      schema: openAISchema,
    },
  };
}

type ZodChatCompletionOptions<T extends ZodSchema> = {
  client: OpenAI;
  messages: Array<ChatCompletionMessageParam>;
  schema: T;
  model: string;
  /** Called once the provider responds, before the response is parsed. */
  onCall?: (call: LlmCallMeta) => void;
  caller?: GenAiCaller;
};

export async function completeChatWithZodSchema<T extends ZodSchema>({
  client,
  messages,
  schema,
  model,
  onCall,
  caller,
}: ZodChatCompletionOptions<T>): Promise<T["_output"]> {
  return startSpan(
    {
      op: "gen_ai.chat",
      name: `chat ${model}`,
      attributes: {
        "gen_ai.provider.name": GEN_AI_PROVIDER.OPENAI,
        "gen_ai.operation.name": "chat",
        "gen_ai.request.model": model,
        "meetings.llm.caller": caller ?? "unknown",
      },
    },
    async (span) => {
      const startedAt = Date.now();
      const completion = await client.chat.completions.create({
        model,
        messages,
        response_format: zodToOpenAIStructuredOutputSchema(schema, {
          strict: true,
          name: "extraction",
        }),
      });
      onCall?.({
        model: completion.model,
        inputTokens: completion.usage?.prompt_tokens,
        outputTokens: completion.usage?.completion_tokens,
        latencyMs: Date.now() - startedAt,
      });

      recordOpenAiCompletion(span, completion);

      const content = completion.choices[0]?.message?.content;
      if (!content) {
        recordGenAiValidationFailure(span, "empty_response");
        throw new Error("No response from OpenAI");
      }

      // Parse and validate with Zod
      return parseGenAiJson(span, schema, content);
    },
  );
}
