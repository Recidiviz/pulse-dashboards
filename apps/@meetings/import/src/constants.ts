// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2025 Recidiviz, Inc.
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

import {
  caseNoteInsightsImportSchema,
  clientImportSchema,
  residentImportSchema,
  staffImportSchema,
} from "~@meetings/import/models";
import { transformAndLoadCaseNoteInsightsSummaryData } from "~@meetings/import/utils/caseNoteInsights";
import { transformAndLoadClientData } from "~@meetings/import/utils/clients";
import { transformAndLoadResidentData } from "~@meetings/import/utils/residents";
import { transformAndLoadStaffData } from "~@meetings/import/utils/staff";

// See view_id from https://github.com/Recidiviz/recidiviz-data/blob/main/recidiviz/calculator/query/state/views/meetings/clients.py
export const CLIENTS_FILE_NAME = "clients.json";
// See view_id from https://github.com/Recidiviz/recidiviz-data/blob/main/recidiviz/calculator/query/state/views/meetings/residents.py
export const RESIDENTS_FILE_NAME = "residents.json";
// See view_id from https://github.com/Recidiviz/recidiviz-data/blob/main/recidiviz/calculator/query/state/views/meetings/staff.py
export const STAFF_FILE_NAME = "staff.json";
// See view_id from https://github.com/Recidiviz/recidiviz-data/blob/main/recidiviz/calculator/query/state/views/meetings/case_note_insights_employment_summary.py
export const CNI_EMPLOYMENT_FILE_NAME =
  "case_note_insights_employment_summary.json";
// See view_id from https://github.com/Recidiviz/recidiviz-data/blob/main/recidiviz/calculator/query/state/views/meetings/case_note_insights_housing_summary.py
export const CNI_HOUSING_FILE_NAME = "case_note_insights_housing_summary.json";
// See view_id from https://github.com/Recidiviz/recidiviz-data/blob/main/recidiviz/calculator/query/state/views/meetings/case_note_insights_payments_summary.py
export const CNI_PAYMENTS_FILE_NAME =
  "case_note_insights_payments_summary.json";

export const DEFAULT_IMPORT_FILE_NAMES = [
  CLIENTS_FILE_NAME,
  RESIDENTS_FILE_NAME,
  STAFF_FILE_NAME,
];

export const CNI_FILE_NAMES = [
  CNI_EMPLOYMENT_FILE_NAME,
  CNI_HOUSING_FILE_NAME,
  CNI_PAYMENTS_FILE_NAME,
];

export const CNI_ENABLED_STATE_CODES = ["US_CO", "US_ID"];

/**
 * Returns the files to be imported for a given state (you can override this manually
 * by passing a FILES override in the gcloud execute command).
 *
 * States in CNI_ENABLED_STATE_CODES also import the CNI files (CNI imports occur after
 * clients.json because each CNI summary references a Client row).
 */
export function getImportFileNames(stateCode: string) {
  if (CNI_ENABLED_STATE_CODES.includes(stateCode))
    return [...DEFAULT_IMPORT_FILE_NAMES, ...CNI_FILE_NAMES];
  return DEFAULT_IMPORT_FILE_NAMES;
}

export const FILE_NAME_TO_SCHEMA_AND_LOADER_FN = {
  [CLIENTS_FILE_NAME]: {
    schema: clientImportSchema,
    loaderFn: transformAndLoadClientData,
  },
  [RESIDENTS_FILE_NAME]: {
    schema: residentImportSchema,
    loaderFn: transformAndLoadResidentData,
  },
  [STAFF_FILE_NAME]: {
    schema: staffImportSchema,
    loaderFn: transformAndLoadStaffData,
  },
  [CNI_EMPLOYMENT_FILE_NAME]: {
    schema: caseNoteInsightsImportSchema,
    loaderFn: transformAndLoadCaseNoteInsightsSummaryData,
  },
  [CNI_HOUSING_FILE_NAME]: {
    schema: caseNoteInsightsImportSchema,
    loaderFn: transformAndLoadCaseNoteInsightsSummaryData,
  },
  [CNI_PAYMENTS_FILE_NAME]: {
    schema: caseNoteInsightsImportSchema,
    loaderFn: transformAndLoadCaseNoteInsightsSummaryData,
  },
};
