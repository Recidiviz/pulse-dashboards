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

import { localizeTranslation, localizeTranslationsForAll } from "./publicUtils";
import { makeTranslationsSchema } from "./utils";

const schema = makeTranslationsSchema(
  z.object({
    name: z.string(),
    description: z.string(),
    note: z.string().optional(),
  }),
);

const englishWithoutNote = {
  lang: "en",
  name: "Job training",
  description: "Learn a trade",
};

const english = { ...englishWithoutNote, note: "Weekdays only" };

const spanishWithoutNote = {
  lang: "es",
  name: "Capacitación laboral",
  description: "Aprende un oficio",
};

const spanish = { ...spanishWithoutNote, note: "Solo entre semana" };

describe("localizeTranslation", () => {
  it("returns the English translation when lang is en", () => {
    expect(localizeTranslation([english, spanish], schema, "en")).toEqual(
      english,
    );
  });

  it("returns the Spanish translation when lang is es", () => {
    expect(localizeTranslation([english, spanish], schema, "es")).toEqual(
      spanish,
    );
  });

  it("falls back to English for fields missing from the Spanish translation", () => {
    const partialSpanish = { lang: "es", name: "Capacitación laboral" };

    expect(
      localizeTranslation([english, partialSpanish], schema, "es"),
    ).toEqual({
      lang: "es",
      name: "Capacitación laboral",
      description: "Learn a trade",
      note: "Weekdays only",
    });
  });

  it("falls back to English for fields explicitly undefined in the Spanish translation", () => {
    const spanishWithUndefined = {
      lang: "es",
      name: "Capacitación laboral",
      description: undefined,
    };

    expect(
      localizeTranslation([english, spanishWithUndefined], schema, "es"),
    ).toMatchObject({
      name: "Capacitación laboral",
      description: "Learn a trade",
    });
  });

  it("falls back to English entirely when there is no Spanish translation", () => {
    expect(localizeTranslation([english], schema, "es")).toEqual(english);
  });

  it("uses a Spanish value for an optional field English leaves out", () => {
    expect(
      localizeTranslation([englishWithoutNote, spanish], schema, "es"),
    ).toEqual(spanish);
  });

  it("omits an optional field that neither language provides", () => {
    const result = localizeTranslation(
      [englishWithoutNote, spanishWithoutNote],
      schema,
      "es",
    );

    expect(result).toEqual(spanishWithoutNote);
    expect(result).not.toHaveProperty("note");
  });

  it("throws when the English translation is not first", () => {
    expect(() =>
      localizeTranslation([spanish, english], schema, "es"),
    ).toThrow();
  });

  it("throws when the English translation is missing a required field", () => {
    const incompleteEnglish = { lang: "en", name: "Job training" };

    expect(() =>
      localizeTranslation([incompleteEnglish, spanish], schema, "en"),
    ).toThrow();
  });
});

describe("localizeTranslationsForAll", () => {
  it("localizes each item's translations and keeps its other fields", () => {
    const items = [
      { id: 1, translations: [english, spanish] },
      { id: 2, translations: [{ ...english, name: "GED prep" }] },
    ];

    expect(localizeTranslationsForAll(items, schema, "es")).toEqual([
      { id: 1, translations: spanish },
      { id: 2, translations: { ...english, name: "GED prep" } },
    ]);
  });
});
