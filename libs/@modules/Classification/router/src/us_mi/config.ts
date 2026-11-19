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

import type { ClassificationStateConfig } from "../stateConfig";
import { US_MI_LEVELS, usMiFormDataV1 } from "./formData";

export const US_MI_FORM_SCHEMA_V1 = "US_MI_2026_V1";

export const usMiClassificationConfig: ClassificationStateConfig = {
  requiredRoute: "workflowsFacilities",
  levels: US_MI_LEVELS,
  maxTotalScore: 60,
  opportunities: {
    usMiInitialClassificationReview2026Policy: {
      classificationType: "INITIAL",
      formDataSchemas: { [US_MI_FORM_SCHEMA_V1]: usMiFormDataV1 },
    },
    usMiAnnualClassificationReview2026Policy: {
      classificationType: "ANNUAL",
      formDataSchemas: { [US_MI_FORM_SCHEMA_V1]: usMiFormDataV1 },
    },
    usMiCustodyLevelDowngrade2026Policy: {
      classificationType: "CUSTODY_LEVEL_DOWNGRADE",
      formDataSchemas: { [US_MI_FORM_SCHEMA_V1]: usMiFormDataV1 },
    },
    usMiSpecialCustodyLevelUpgrade2026Policy: {
      classificationType: "SPECIAL_CUSTODY_LEVEL_UPGRADE",
      formDataSchemas: { [US_MI_FORM_SCHEMA_V1]: usMiFormDataV1 },
    },
  },
  validate(input, formData) {
    if (input.totalScore === undefined) return "Total score is required";
    if (input.actualLevel !== formData["actualPlacementLevel"]) {
      return "Actual level does not match the form's actual placement level";
    }
    return undefined;
  },
};
