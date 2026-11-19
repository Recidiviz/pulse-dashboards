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

import { describe, expect, test } from "vitest";
import { z } from "zod";

import { zodToGeminiResponseSchema } from "~@meetings/tasks/llm/clients/gemini";
import { VerificationPayloadSchema } from "~@meetings/tasks/llm/schemas";

describe("Gemini Client", () => {
  describe("zodToGeminiResponseSchema", () => {
    test("should convert simple Zod schema to JSON schema format", () => {
      const schema = z.object({
        name: z.string(),
        age: z.number(),
      });

      const result = zodToGeminiResponseSchema(schema);

      expect(result).toBeDefined();
      expect((result as unknown as Record<string, unknown>)["type"]).toBe(
        "object",
      );
      expect(
        (result as unknown as Record<string, unknown>)["properties"],
      ).toBeDefined();
      expect(
        (
          (result as unknown as Record<string, unknown>)[
            "properties"
          ] as Record<string, unknown>
        )?.["name"],
      ).toBeDefined();
      expect(
        (
          (result as unknown as Record<string, unknown>)[
            "properties"
          ] as Record<string, unknown>
        )?.["age"],
      ).toBeDefined();
    });

    test("should convert complex nested schema", () => {
      const schema = z.object({
        items: z.array(
          z.object({
            id: z.string(),
            metadata: z.object({
              count: z.number(),
            }),
          }),
        ),
      });

      const result = zodToGeminiResponseSchema(schema);

      expect((result as unknown as Record<string, unknown>)["type"]).toBe(
        "object",
      );
      expect(
        (
          (result as unknown as Record<string, unknown>)[
            "properties"
          ] as Record<string, unknown>
        )?.["items"],
      ).toBeDefined();
    });

    test("should convert verification payload schema", () => {
      const result = zodToGeminiResponseSchema(VerificationPayloadSchema);

      expect(result).toBeDefined();
      expect((result as unknown as Record<string, unknown>)["type"]).toBe(
        "object",
      );
      const properties = (result as unknown as Record<string, unknown>)[
        "properties"
      ] as Record<string, unknown> | undefined;
      expect(properties?.["verifications"]).toBeDefined();
    });

    test("should preserve required fields", () => {
      const schema = z.object({
        required_field: z.string(),
        optional_field: z.string().optional(),
      });

      const result = zodToGeminiResponseSchema(schema);

      expect(
        (result as unknown as Record<string, unknown>)["required"],
      ).toContain("required_field");
      expect(
        (result as unknown as Record<string, unknown>)["required"],
      ).not.toContain("optional_field");
    });
  });
});
