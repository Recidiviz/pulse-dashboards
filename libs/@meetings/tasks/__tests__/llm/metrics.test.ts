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

import type { Span } from "@sentry/node";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { z, ZodError } from "zod";

import {
  parseGenAiJson,
  recordGenAiResponse,
  recordGenAiUsage,
  recordGenAiValidationFailure,
  recordPipelineMetrics,
} from "~@meetings/tasks/llm/metrics";

const { setMeasurement } = vi.hoisted(() => ({
  setMeasurement: vi.fn(),
}));

vi.mock("@sentry/node", () => ({ setMeasurement }));

function createSpanStub() {
  const setAttribute = vi.fn();
  const setStatus = vi.fn();
  return {
    span: { setAttribute, setStatus } as unknown as Span,
    setAttribute,
    setStatus,
    attributes: () => Object.fromEntries(setAttribute.mock.calls),
  };
}

describe("LLM metrics", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("recordGenAiUsage", () => {
    test("records every token count it is given", () => {
      const { span, attributes } = createSpanStub();

      recordGenAiUsage(span, {
        inputTokens: 1200,
        outputTokens: 300,
        totalTokens: 1500,
        reasoningTokens: 250,
        cachedInputTokens: 800,
      });

      expect(attributes()).toEqual({
        "gen_ai.usage.input_tokens": 1200,
        "gen_ai.usage.output_tokens": 300,
        "gen_ai.usage.total_tokens": 1500,
        "gen_ai.usage.output_tokens.reasoning": 250,
        "gen_ai.usage.input_tokens.cached": 800,
      });
    });

    test("skips undefined fields rather than reporting them as zero", () => {
      const { span, attributes } = createSpanStub();

      recordGenAiUsage(span, { inputTokens: 10 });

      expect(attributes()).toEqual({ "gen_ai.usage.input_tokens": 10 });
    });

    test("records nothing when usage is absent entirely", () => {
      const { span, setAttribute } = createSpanStub();

      recordGenAiUsage(span, {});

      expect(setAttribute).not.toHaveBeenCalled();
    });
  });

  describe("recordGenAiResponse", () => {
    test("records response identifiers and a finish reason array", () => {
      const { span, attributes } = createSpanStub();

      recordGenAiResponse(span, {
        responseModel: "gpt-6-luna-reported-snapshot",
        responseId: "chatcmpl-123",
        requestId: "req-abc",
        finishReason: "stop",
      });

      expect(attributes()).toEqual({
        "gen_ai.response.model": "gpt-6-luna-reported-snapshot",
        "gen_ai.response.id": "chatcmpl-123",
        "meetings.llm.request_id": "req-abc",
        "gen_ai.response.finish_reasons": ["stop"],
      });
    });

    test("skips fields the provider does not return", () => {
      const { span, attributes } = createSpanStub();

      recordGenAiResponse(span, { finishReason: "STOP" });

      expect(attributes()).toEqual({
        "gen_ai.response.finish_reasons": ["STOP"],
      });
    });
  });

  describe("recordGenAiValidationFailure", () => {
    test("marks the span as invalid_argument rather than a call failure", () => {
      const { span, setAttribute, setStatus } = createSpanStub();

      recordGenAiValidationFailure(span, "empty_response");

      expect(setAttribute).toHaveBeenCalledWith(
        "gen_ai.response.validation_error",
        "empty_response",
      );
      expect(setStatus).toHaveBeenCalledWith({
        code: 2,
        message: "invalid_argument",
      });
    });

    test("records the paths of a ZodError but never its messages", () => {
      const { span, attributes } = createSpanStub();
      const schema = z.object({
        caseNote: z.string(),
        staffFeedback: z.object({ whatYouDidWell: z.array(z.string()) }),
      });
      const error = schema.safeParse({
        caseNote: 42,
        staffFeedback: { whatYouDidWell: "not an array" },
      }).error as ZodError;

      recordGenAiValidationFailure(span, "schema", error);

      const recorded = attributes();
      expect(recorded["gen_ai.response.validation_error.issue_count"]).toBe(2);
      expect(recorded["gen_ai.response.validation_error.paths"]).toEqual([
        "caseNote",
        "staffFeedback.whatYouDidWell",
      ]);
      const messages = error.issues.map((issue) => issue.message);
      expect(JSON.stringify(recorded)).not.toContain(messages[0]);
    });

    test("caps the recorded paths so a wildly wrong payload can't flood the span", () => {
      const { span, attributes } = createSpanStub();
      const shape = Object.fromEntries(
        Array.from({ length: 25 }, (_, i) => [`field${i}`, z.string()]),
      );
      const error = z.object(shape).safeParse({}).error as ZodError;

      recordGenAiValidationFailure(span, "schema", error);

      expect(attributes()["gen_ai.response.validation_error.issue_count"]).toBe(
        25,
      );
      expect(
        attributes()["gen_ai.response.validation_error.paths"],
      ).toHaveLength(10);
    });
  });

  describe("parseGenAiJson", () => {
    const schema = z.object({ task: z.string() });

    test("returns the parsed value and records nothing on success", () => {
      const { span, setAttribute } = createSpanStub();

      const result = parseGenAiJson(span, schema, '{"task":"call the client"}');

      expect(result).toEqual({ task: "call the client" });
      expect(setAttribute).not.toHaveBeenCalled();
    });

    test("distinguishes malformed JSON from a schema mismatch", () => {
      const jsonCase = createSpanStub();
      expect(() =>
        parseGenAiJson(jsonCase.span, schema, "not json {"),
      ).toThrow();
      expect(jsonCase.setAttribute).toHaveBeenCalledWith(
        "gen_ai.response.validation_error",
        "json",
      );

      const schemaCase = createSpanStub();
      expect(() =>
        parseGenAiJson(schemaCase.span, schema, '{"wrongField":"value"}'),
      ).toThrow();
      expect(schemaCase.setAttribute).toHaveBeenCalledWith(
        "gen_ai.response.validation_error",
        "schema",
      );
    });

    test("rethrows the original error untouched", () => {
      const { span } = createSpanStub();
      let thrown: unknown;

      try {
        parseGenAiJson(span, schema, '{"wrongField":"value"}');
      } catch (e) {
        thrown = e;
      }

      expect(thrown).toBeInstanceOf(ZodError);
      expect((thrown as ZodError).issues[0]?.path).toEqual(["task"]);
    });
  });

  describe("recordPipelineMetrics", () => {
    test("emits each scalar as both an attribute and a measurement", () => {
      const { span, attributes } = createSpanStub();

      recordPipelineMetrics(span, {
        outcome: "success",
        durationMs: 2400,
        draftingAttempts: 3,
        draftingCallFailures: 1,
        draftingValidationFailures: 2,
      });

      expect(attributes()).toEqual({
        "meetings.notetaking.pipeline.duration_ms": 2400,
        "meetings.notetaking.drafting.attempts": 3,
        "meetings.notetaking.drafting.call_failures": 1,
        "meetings.notetaking.drafting.validation_failures": 2,
        "meetings.notetaking.outcome": "success",
      });

      expect(setMeasurement).toHaveBeenCalledWith(
        "notetaking.pipeline.duration_ms",
        2400,
        "millisecond",
        span,
      );
      expect(setMeasurement).toHaveBeenCalledWith(
        "notetaking.drafting.attempts",
        3,
        "none",
        span,
      );
      expect(setMeasurement).toHaveBeenCalledWith(
        "notetaking.drafting.validation_failures",
        2,
        "none",
        span,
      );
    });

    test("records the error kind only on failure", () => {
      const { span, attributes } = createSpanStub();

      recordPipelineMetrics(span, {
        outcome: "failure",
        durationMs: 900,
        draftingAttempts: 1,
        draftingCallFailures: 1,
        draftingValidationFailures: 0,
        errorKind: "TranscriptValidationError",
      });

      expect(attributes()["meetings.notetaking.outcome"]).toBe("failure");
      expect(attributes()["meetings.notetaking.error_kind"]).toBe(
        "TranscriptValidationError",
      );
    });

    test("leaves per-step outcomes alone so it can't clobber them", () => {
      const { span, attributes } = createSpanStub();

      recordPipelineMetrics(span, {
        outcome: "success",
        durationMs: 10,
        draftingAttempts: 1,
        draftingCallFailures: 0,
        draftingValidationFailures: 0,
      });

      expect(attributes()).not.toHaveProperty(
        "meetings.notetaking.verification.succeeded",
      );
      expect(attributes()).not.toHaveProperty(
        "meetings.notetaking.extraction.valid",
      );
    });
  });
});
