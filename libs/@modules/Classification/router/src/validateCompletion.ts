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

import { TRPCError } from "@trpc/server";

import type { CompleteInput } from "./schema";
import type { ClassificationStateConfig } from "./stateConfig";

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export interface ValidatedCompletion {
  classificationType: string;
  formData: Record<string, unknown>;
}

function badRequest(message: string): TRPCError {
  return new TRPCError({ code: "BAD_REQUEST", message });
}

/**
 * Checks a completed form against its state's config and returns the fields
 * the server sets from it. Throws BAD_REQUEST with a fixed message, never
 * echoing a submitted value.
 */
export function validateCompletion(
  config: ClassificationStateConfig,
  input: CompleteInput,
  now: Date,
): ValidatedCompletion {
  const opportunity = Object.hasOwn(config.opportunities, input.opportunityType)
    ? config.opportunities[input.opportunityType]
    : undefined;
  if (!opportunity) {
    throw badRequest("Unsupported opportunity type");
  }

  if (
    !config.levels.includes(input.calculatedLevel) ||
    !config.levels.includes(input.actualLevel)
  ) {
    throw badRequest("Unsupported level");
  }

  if (
    input.totalScore !== undefined &&
    config.maxTotalScore !== undefined &&
    input.totalScore > config.maxTotalScore
  ) {
    throw badRequest("Total score is out of range");
  }

  // The client sends its local calendar date as UTC midnight.
  const assessmentTime = input.assessmentDate.getTime();
  if (assessmentTime % ONE_DAY_MS !== 0) {
    throw badRequest("Assessment date must be a calendar date");
  }
  const todayUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  if (assessmentTime > todayUtc) {
    throw badRequest("Assessment date is in the future");
  }

  const schema = Object.hasOwn(
    opportunity.formDataSchemas,
    input.formSchemaVersion,
  )
    ? opportunity.formDataSchemas[input.formSchemaVersion]
    : undefined;
  if (!schema) {
    throw badRequest("Unsupported form schema version");
  }

  const parsed = schema.safeParse(input.formData);
  if (!parsed.success) {
    throw badRequest("Form data does not match its schema");
  }

  const stateError = config.validate?.(input, parsed.data);
  if (stateError !== undefined) {
    throw badRequest(stateError);
  }

  return {
    classificationType: opportunity.classificationType,
    formData: parsed.data,
  };
}
