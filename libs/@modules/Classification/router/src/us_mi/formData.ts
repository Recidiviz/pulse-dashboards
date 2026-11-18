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

/**
 * The saved copy of a completed Michigan classification form. Questions carry
 * their wording and the chosen answer's label, so the read-only view shows
 * the form as it was completed even after the question copy changes.
 */
export const usMiFormDataV1 = z
  .object({
    questions: z
      .array(
        z
          .object({
            id: noNul(z.string().min(1).max(64)),
            section: label,
            prompt,
            answer: longText,
            points,
            notes: longText.optional(),
          })
          .strict(),
      )
      .min(1)
      .max(100),
    sectionScores: z
      .array(z.object({ section: label, points }).strict())
      .max(10),
    currentLevel: level.optional(),
    departureReason: label.optional(),
    trueSecurityLevel: level,
    waiverReason: label.optional(),
    actualPlacementLevel: level,
    // Labelled values from the form's summary table, in display order.
    summary: z.array(z.object({ label, value: longText }).strict()).max(30),
  })
  .strict();
