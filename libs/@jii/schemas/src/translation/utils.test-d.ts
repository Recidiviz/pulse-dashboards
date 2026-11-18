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

import { z } from "zod";

import { localizeTranslation } from "./publicUtils";
import {
  EnglishTranslation,
  makeTranslationsSchema,
  TranslationsOutput,
  TranslationsSchema,
} from "./utils";

// translation schemas can have required or optional strings
const testShape = {
  name: z.string(),
  note: z.string().optional(),
};

// The schema and output types are built independently in ./utils, so the tests
// compare them against hand-written types rather than deriving one from the other.
type TestEnglish = { lang: "en"; name: string; note?: string | undefined };

type TestParsed = z.infer<TranslationsSchema<typeof testShape>>;

describe("TranslationsSchema and TranslationsOutput", () => {
  test("the parsed English entry matches the expected English type", () => {
    expectTypeOf<TestParsed[0]>().toEqualTypeOf<TestEnglish>();
  });

  test("the parsed English entry satisfies EnglishTranslation", () => {
    expectTypeOf<TestParsed[0]>().toExtend<EnglishTranslation>();
  });

  test("parsed output is assignable to TranslationsOutput", () => {
    expectTypeOf<TestParsed>().toExtend<TranslationsOutput<TestEnglish>>();
  });

  test("TranslationsOutput is assignable to parsed output", () => {
    expectTypeOf<TranslationsOutput<TestEnglish>>().toExtend<TestParsed>();
  });

  test("passing output types to Zod (via localizeTranslation) is compatible with makeTranslationsSchema", () => {
    expectTypeOf(localizeTranslation<TestEnglish>).toBeCallableWith(
      null,
      makeTranslationsSchema(z.object(testShape)),
      "en",
    );
  });
});

test("a translation shape can't define its own lang property", () => {
  // @ts-expect-error lang is reserved for the translation's language
  makeTranslationsSchema(z.object({ name: z.string(), lang: z.string() }));
});
