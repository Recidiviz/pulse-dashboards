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

import type { z } from "zod";

import type { CompleteInput } from "./schema";

/** How the module saves forms completed from one opportunity type. */
export interface ClassificationOpportunityConfig {
  classificationType: string;
  /** The formData schema for each formSchemaVersion this opportunity accepts. */
  formDataSchemas: Record<string, z.ZodType<Record<string, unknown>>>;
}

/** What one state's classifications look like. */
export interface ClassificationStateConfig {
  /** The staff route a state user needs to use the module, such as workflowsFacilities. */
  requiredRoute: string;
  /** Every level the state's calculated and actual levels can take. */
  levels: readonly string[];
  /** The highest total score a form can have, if the state caps it. */
  maxTotalScore?: number;
  /** Keyed by the staff app opportunity type. */
  opportunities: Record<string, ClassificationOpportunityConfig>;
  /**
   * Checks the state's own rules once formData matches its schema. Returns a
   * fixed error message, never a submitted value, or undefined when it passes.
   */
  validate?: (
    input: CompleteInput,
    formData: Record<string, unknown>,
  ) => string | undefined;
}
