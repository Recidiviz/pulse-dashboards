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

import { defineOmsWritebackConfig } from "../defineOmsWritebackConfig";
import { US_AZ_NOTE_CHARACTER_LIMIT, US_AZ_STAFF_ID_TYPE } from "./constants";
import { US_AZ_DEFAULT_VALUES, usAzFormSchema } from "./schema";
import { UsAzForm } from "./UsAzForm";
import { buildUsAzRequest, usAzPersonExternalId } from "./usAzWriteback";

export const usAzConfig = defineOmsWritebackConfig({
  omsName: "ACIS",
  experience: "fast",
  noteCharacterLimit: US_AZ_NOTE_CHARACTER_LIMIT,
  personExternalId: usAzPersonExternalId,
  staffIdType: US_AZ_STAFF_ID_TYPE,
  schema: usAzFormSchema,
  defaultValues: US_AZ_DEFAULT_VALUES,
  Form: UsAzForm,
  buildRequest: buildUsAzRequest,
});
