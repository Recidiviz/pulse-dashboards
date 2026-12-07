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

import { ParsedRecord } from "../../../utils/types";
import { dateStringSchema, toTitleCase } from "../../../utils/zod";
import { opportunitySchemaBase } from "../../utils/opportunitySchemaBase";

export const usMiSupervisionLevelDowngradeReferralRecordSchemaForSupervisionLevelFormatter =
  (fmt: (raw: string) => string = (s) => s) => {
    const eligibilityCriteriaBase = z
      .object({
        supervisionLevelHigherThanAssessmentLevel: z.object({
          latestAssessmentDate: dateStringSchema.nullable(),
          assessmentLevel: z.string().transform(toTitleCase).nullable(),
          supervisionLevel: z.string().transform(fmt),
        }),
      })
      .passthrough();
    // TODO(MI-7815): Remove the legacy format once `recidiviz-data#102592` lands & deploys
    const legacy = eligibilityCriteriaBase.extend({
      usMiNotPastInitialClassificationReviewDate: z.object({
        eligibleDate: dateStringSchema,
      }),
    });
    const updated = eligibilityCriteriaBase.extend({
      usMiNotPastInitialSupervisionClassificationReviewDate: z.object({
        eligibleDate: dateStringSchema,
      }),
    });

    return opportunitySchemaBase.extend({
      eligibleCriteria: legacy.or(updated),
      metadata: z.object({ eligibleDate: dateStringSchema }),
    });
  };

export type UsMiSupervisionLevelDowngradeReferralRecord = ParsedRecord<
  ReturnType<
    typeof usMiSupervisionLevelDowngradeReferralRecordSchemaForSupervisionLevelFormatter
  >
>;
