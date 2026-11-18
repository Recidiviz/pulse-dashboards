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

/** Refuses a NUL character in the string, which Postgres can't store. */
export function noNul(schema: z.ZodString) {
  return schema.refine(
    (value) => !value.includes("\u0000"),
    "Contains a NUL character",
  );
}

const personExternalId = noNul(z.string().min(1).max(64));
const level = noNul(z.string().min(1).max(50));

export const listForResidentInput = z.object({ personExternalId }).strict();

export const getByIdInput = z.object({ id: z.string().cuid() }).strict();

// The state's config checks the opportunity type, levels and formData.
export const completeInput = z
  .object({
    idempotencyKey: z.string().uuid(),
    personExternalId,
    opportunityType: noNul(z.string().min(1).max(100)),
    assessmentDate: z.date(),
    calculatedLevel: level,
    actualLevel: level,
    totalScore: z.number().finite().optional(),
    formSchemaVersion: noNul(z.string().min(1).max(50)),
    formData: z.unknown(),
  })
  .strict();

export type CompleteInput = z.infer<typeof completeInput>;
