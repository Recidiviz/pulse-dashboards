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

export const en = z.literal("en");
export const additionalLangsEnum = z.enum(["es"]);

// all translation objects are assignable to flat string mappings, for simplicity
type TranslationShape = Record<
  string,
  z.ZodString | z.ZodOptional<z.ZodString>
> & {
  // lang is a reserved property, it can't be part of this shape
  lang?: never;
};

/**
 * Given an object schema for translatable strings, creates a schema
 * for the canonical JSON structure used to represent it. The shape MUST
 * be a flat object of strings only (optional fields are allowed).
 *
 * Note that the schema requires an English translation. All other languages
 * are optional.
 */
export function makeTranslationsSchema<Shape extends TranslationShape>(
  schema: z.ZodObject<Shape>,
) {
  return z
    .tuple([
      schema.extend({
        lang: en,
      }),
    ])
    .rest(schema.partial().extend({ lang: additionalLangsEnum }));
}

export type TranslationsSchema<Shape extends TranslationShape> = ReturnType<
  typeof makeTranslationsSchema<Shape>
>;

/**
 * The English item from {@link TranslationsSchema} output should be assignable to this,
 * but a plain object is easier to build generic output types with downstream
 */
//
export type EnglishTranslation = { lang: "en" } & Record<
  string,
  string | undefined
>;

/**
 * Full {@link TranslationsSchema} output should be assignable to this,
 * but a plain object-based generic is more ergonomic to work with
 * once we have the output
 */
export type TranslationsOutput<English extends EnglishTranslation> = [
  English,
  ...Array<
    Partial<Omit<English, "lang">> & {
      lang: z.infer<typeof additionalLangsEnum>;
    }
  >,
];
