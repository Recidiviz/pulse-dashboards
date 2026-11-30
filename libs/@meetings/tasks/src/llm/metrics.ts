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
 * Sentry instrumentation for the LLM pipeline.
 *
 * Attributes follow the OpenTelemetry `gen_ai.*` semantic conventions.
 *
 * Prompts, transcripts, and model output must never be attached to a span -
 * the equivalent of the integrations' `recordInputs` / `recordOutputs: false`.
 */

import type {
  GenerateContentResponse,
  GenerateContentResponseUsageMetadata,
} from "@google/genai";
import { setMeasurement, type Span } from "@sentry/node";
import type { ChatCompletion } from "openai/resources/chat/completions";
import { ZodError, ZodSchema } from "zod";

const SPAN_STATUS_ERROR = 2 as const;

/**
 * Which provider a call went to, as OpenTelemetry `gen_ai.provider.name` codes.
 * Nothing validates them - they only need to stay consistent so the Sentry
 * UI can group by provider.
 */
export const GEN_AI_PROVIDER = {
  OPENAI: "openai",
  VERTEX_AI: "gcp.vertex_ai",
} as const;

/** Which pipeline step made the call. */
export type GenAiCaller =
  | "extraction"
  | "drafting"
  | "verification"
  | "evaluator.transcript_comparison"
  | "evaluator.case_note"
  | "evaluator.action_items"
  | "evaluator.overall"
  | "evaluator.transcript_quality";

type GenAiTokenUsage = {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  /** OpenAI `completion_tokens_details.reasoning_tokens` / Gemini `thoughtsTokenCount`. */
  reasoningTokens?: number;
  /** OpenAI `prompt_tokens_details.cached_tokens` / Gemini `cachedContentTokenCount`. */
  cachedInputTokens?: number;
};

type GenAiResponseInfo = {
  responseModel?: string;
  responseId?: string;
  requestId?: string;
  finishReason?: string;
};

type GenAiValidationErrorKind = "json" | "schema" | "empty_response";

function setIfDefined(
  span: Span,
  key: string,
  value: string | number | boolean | undefined,
) {
  if (value !== undefined) {
    span.setAttribute(key, value);
  }
}

export function recordGenAiUsage(span: Span, usage: GenAiTokenUsage): void {
  setIfDefined(span, "gen_ai.usage.input_tokens", usage.inputTokens);
  setIfDefined(span, "gen_ai.usage.output_tokens", usage.outputTokens);
  setIfDefined(span, "gen_ai.usage.total_tokens", usage.totalTokens);
  setIfDefined(
    span,
    "gen_ai.usage.output_tokens.reasoning",
    usage.reasoningTokens,
  );
  setIfDefined(
    span,
    "gen_ai.usage.input_tokens.cached",
    usage.cachedInputTokens,
  );
}

export function recordGenAiResponse(
  span: Span,
  { responseModel, responseId, requestId, finishReason }: GenAiResponseInfo,
): void {
  setIfDefined(span, "gen_ai.response.model", responseModel);
  setIfDefined(span, "gen_ai.response.id", responseId);
  setIfDefined(span, "meetings.llm.request_id", requestId);
  if (finishReason !== undefined) {
    span.setAttribute("gen_ai.response.finish_reasons", [finishReason]);
  }
}

export function recordOpenAiCompletion(
  span: Span,
  completion: ChatCompletion & { _request_id?: string | null },
) {
  const usage = completion.usage;
  recordGenAiUsage(span, {
    inputTokens: usage?.prompt_tokens,
    outputTokens: usage?.completion_tokens,
    totalTokens: usage?.total_tokens,
    reasoningTokens: usage?.completion_tokens_details?.reasoning_tokens,
    cachedInputTokens: usage?.prompt_tokens_details?.cached_tokens,
  });
  recordGenAiResponse(span, {
    responseModel: completion.model,
    responseId: completion.id,
    requestId: completion._request_id ?? undefined,
    finishReason: completion.choices[0]?.finish_reason,
  });
}

// The total includes thinking tokens, which candidatesTokenCount leaves out
export function vertexOutputTokens(
  usage?: GenerateContentResponseUsageMetadata,
) {
  return usage?.totalTokenCount !== undefined
    ? usage.totalTokenCount - (usage.promptTokenCount ?? 0)
    : undefined;
}

export function recordVertexResponse(
  span: Span,
  response: GenerateContentResponse,
) {
  const usage = response.usageMetadata;
  recordGenAiUsage(span, {
    inputTokens: usage?.promptTokenCount,
    outputTokens: vertexOutputTokens(usage),
    totalTokens: usage?.totalTokenCount,
    reasoningTokens: usage?.thoughtsTokenCount,
    cachedInputTokens: usage?.cachedContentTokenCount,
  });
  recordGenAiResponse(span, {
    responseModel: response.modelVersion,
    responseId: response.responseId,
    finishReason: response.candidates?.[0]?.finishReason,
  });
}

/**
 * Marks the span as a bad model reply rather than a failed API call
 */
export function recordGenAiValidationFailure(
  span: Span,
  kind: GenAiValidationErrorKind,
  error?: unknown,
): void {
  span.setAttribute("gen_ai.response.validation_error", kind);

  if (error instanceof ZodError) {
    span.setAttribute(
      "gen_ai.response.validation_error.issue_count",
      error.issues.length,
    );
    // Only the paths - our own schema keys. Zod embeds received values in some
    // issue messages, which would leak model output onto the span.
    span.setAttribute(
      "gen_ai.response.validation_error.paths",
      error.issues
        .slice(0, 10)
        .map((issue) => issue.path.join(".") || "<root>"),
    );
  }

  span.setStatus({ code: SPAN_STATUS_ERROR, message: "invalid_argument" });
}

export function parseGenAiJson<T extends ZodSchema>(
  span: Span,
  schema: T,
  content: string,
): T["_output"] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch (e) {
    recordGenAiValidationFailure(span, "json", e);
    throw e;
  }

  try {
    return schema.parse(parsed);
  } catch (e) {
    recordGenAiValidationFailure(span, "schema", e);
    throw e;
  }
}

type NotetakingPipelineMetrics = {
  outcome: "success" | "failure";
  durationMs: number;
  draftingAttempts: number;
  draftingCallFailures: number;
  draftingValidationFailures: number;
  errorKind?: string;
};

export function recordPipelineMetrics(
  span: Span,
  metrics: NotetakingPipelineMetrics,
): void {
  const measurements = {
    "notetaking.pipeline.duration_ms": metrics.durationMs,
    "notetaking.drafting.attempts": metrics.draftingAttempts,
    "notetaking.drafting.call_failures": metrics.draftingCallFailures,
    "notetaking.drafting.validation_failures":
      metrics.draftingValidationFailures,
  };

  for (const [name, value] of Object.entries(measurements)) {
    span.setAttribute(`meetings.${name}`, value);
    setMeasurement(
      name,
      value,
      name.endsWith("duration_ms") ? "millisecond" : "none",
      span,
    );
  }

  span.setAttribute("meetings.notetaking.outcome", metrics.outcome);
  setIfDefined(span, "meetings.notetaking.error_kind", metrics.errorKind);
}
