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

import { US_AZ_CONTACT_CODES, US_AZ_NOTE_TYPES } from "./constants";

export const usAzFormSchema = z.object({
  contactCodes: z.array(z.enum(US_AZ_CONTACT_CODES)).min(1, "a contact code"),
  noteType: z
    .enum(US_AZ_NOTE_TYPES)
    .nullable()
    .refine((noteType) => noteType !== null, "note type"),
});

export type UsAzFormValues = z.input<typeof usAzFormSchema>;

export const US_AZ_DEFAULT_VALUES: UsAzFormValues = {
  contactCodes: [],
  noteType: null,
};
