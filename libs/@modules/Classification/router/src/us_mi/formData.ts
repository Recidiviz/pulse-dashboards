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

import { noNul } from "../schema";

// Women have no Level V, so their forms only use Levels I, II and IV.
export const US_MI_LEVELS = [
  "Level I",
  "Level II",
  "Level IV",
  "Level V",
] as const;

const level = z.enum(US_MI_LEVELS);
const label = noNul(z.string().min(1).max(500));
const longText = noNul(z.string().max(5000));
const prompt = noNul(z.string().min(1).max(5000));
// NUMBER questions have no cap, so a question or section can pass 100 points.
const points = z.number().finite();
const count = z.number().finite();
const multiplier = z.number().finite();

// A resident's full misconduct list can run to hundreds of entries.
const MAX_NOTE_JSON_LENGTH = 100_000;

/**
 * The COMS reference data shown under a question, as { kind, data }. Each kind
 * has its own shape, which the staff app parses when it shows the form.
 */
const savedNote = z
  .object({ kind: noNul(z.string().min(1).max(64)), data: z.unknown() })
  .strict()
  .refine((note) => {
    const json = JSON.stringify(note);
    // Postgres can't store a NUL character in a JSON string.
    return json.length <= MAX_NOTE_JSON_LENGTH && !json.includes("\\u0000");
  }, "Note is too large or contains a NUL character")
  .nullable();

// The headings the form prints with a question's notes.
const noteInfo = z
  .object({ header: label, secondary: label.optional(), notfound: label })
  .strict();

const questionBase = {
  id: noNul(z.string().min(1).max(64)),
  section: label,
  prompt,
  answer: longText,
  points,
  noteInfo: noteInfo.optional(),
};

const interval = z.object({ title: label, count, multiplier, points }).strict();

const question = z.discriminatedUnion("type", [
  z
    .object({
      ...questionBase,
      type: z.literal("SINGLE"),
      note: savedNote.optional(),
    })
    .strict(),
  z
    .object({
      ...questionBase,
      type: z.literal("NUMBER"),
      count,
      multiplier,
      countDescriptor: label.optional(),
      note: savedNote.optional(),
    })
    .strict(),
  z
    .object({
      ...questionBase,
      type: z.literal("MULTIPLE"),
      // One per time period, such as the current and previous incarceration.
      subsections: z
        .array(
          z
            .object({
              subtitle: label,
              intervals: z.array(interval).min(1).max(20),
              note: savedNote.optional(),
            })
            .strict(),
        )
        .min(1)
        .max(10),
    })
    .strict(),
]);

/**
 * The saved copy of a completed Michigan classification form. Questions carry
 * their wording, the chosen answer and its notes, so the read-only view prints
 * the form as it was completed even after the question copy changes.
 */
export const usMiFormDataV1 = z
  .object({
    formTitle: label,
    workUnit: label.optional(),
    // The resident's gender when the form was completed, which picks the level ranges.
    gender: noNul(z.string().min(1).max(64)).optional(),
    // The point ranges the form was scored against, which differ by gender.
    levelBreakdowns: z
      .array(z.object({ title: level, range: label }).strict())
      .min(1)
      .max(10),
    questions: z.array(question).min(1).max(100),
    sectionScores: z
      .array(z.object({ section: label, points }).strict())
      .max(10),
    // The current level as the form showed it, such as "Level II" or "Unknown".
    currentLevel: label.optional(),
    departureReason: label.optional(),
    trueSecurityLevel: level,
    waiverReason: label.optional(),
    actualPlacementLevel: level,
    // Labelled values from the form's summary table, in display order.
    summary: z.array(z.object({ label, value: longText }).strict()).max(30),
  })
  .strict();
