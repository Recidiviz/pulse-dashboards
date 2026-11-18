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

import {
  additionalLangsEnum,
  en,
  EnglishTranslation,
  TranslationsOutput,
} from "./utils";

export const languageCodeSchema = en.or(additionalLangsEnum);

export type TranslationLanguage = z.infer<typeof languageCodeSchema>;

/**
 * Strips away region/dialect codes and validates that the result is a supported language.
 * Rather than throwing on an unsupported language, falls back to "en".
 *
 * For example, reduces both "es-US" and "es-MX" to "es"
 */
export function canonicalLanguageCode(code: string) {
  const [baseLanguage] = code.split("-");
  return languageCodeSchema.safeParse(baseLanguage).data ?? "en";
}

/**
 * English is the reference language in terms of which fields exist and
 * whether they are required.
 */
export type LocalizedTranslation<English extends EnglishTranslation> = Omit<
  English,
  "lang"
> & { lang: TranslationLanguage };

/**
 * Encapsulates three localization steps:
 * 1. Parsing raw translation data with Zod
 * 1. Select the specified language from the parsed data, falling back
 * to English if it doesn't exist
 * 1. Providing an English fallback for any field in the selected language
 * that doesn't exist
 */
export function localizeTranslation<English extends EnglishTranslation>(
  data: unknown,
  // this is equivalent to TranslationsSchema but based on the output types,
  // because Typescript can't infer the outputs correctly given the original Zod types
  schema: z.ZodType<TranslationsOutput<English>, z.ZodTypeDef, unknown>,
  lang: TranslationLanguage,
): LocalizedTranslation<English> {
  const [english, ...others] = schema.parse(data);

  if (lang === "en") return english;

  const requestedLanguage = others.find((t) => t.lang === lang);

  // filtering out explicit undefined values so that they fall back
  // to the english blob when we merge the objects below.
  // this preserves the expected shape of the final output at runtime;
  // without it the undefined values could clobber required strings and violate the type
  const definedValues = Object.fromEntries(
    Object.entries(requestedLanguage ?? {}).filter(
      ([, value]) => value !== undefined,
    ),
  );

  return { ...english, ...definedValues };
}

/**
 * Given an array of objects containing translations, applies
 * {@link localizeTranslation} to each one.
 * @returns a copy of the input array where each item's `translations` property
 * has been REPLACED with the localized output
 */
export function localizeTranslationsForAll<
  Item extends { translations: unknown },
  English extends EnglishTranslation,
>(
  data: Array<Item>,
  schema: z.ZodType<TranslationsOutput<English>, z.ZodTypeDef, unknown>,
  lang: TranslationLanguage,
): Array<
  Omit<Item, "translations"> & {
    translations: LocalizedTranslation<English>;
  }
> {
  return data.map((d) => ({
    ...d,
    translations: localizeTranslation(d.translations, schema, lang),
  }));
}
