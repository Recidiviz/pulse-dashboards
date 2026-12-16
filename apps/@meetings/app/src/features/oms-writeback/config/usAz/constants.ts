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

export const US_AZ_CONTACT_CODES = [
  "Attempt",
  "Collateral",
  "Contractor",
  "Email",
  "Employment",
  "Face to Face",
  "Jail/Court",
  "Mail",
  "Observation",
  "Offender",
  "Office",
  "Other",
  "Phone",
  "Residence",
  "School",
  "Text Message",
] as const;

export const US_AZ_NOTE_TYPES = [
  "Absconder",
  "Arrest",
  "Assessment",
  "Audit",
  "Case Transfer",
  "Contact Visit",
  "Electronic Monitor",
  "Employment",
  "Family Issues",
  "Field Visit",
  "Health / Medication",
  "ICOTS Progress",
  "Initial Intake",
  "Intake Audit",
  "Late Entry",
  "Legal Issue",
  "Next Report Date",
  "Offender Contact",
  "Office Visit",
  "Other",
  "Police Contact",
  "Programming",
  "Residence",
  "Restitution",
  "Sanction",
  "Search",
  "Significant Incident",
  "Sponsor",
  "Staffing",
  "STG",
  "Substance Abuse",
  "Travel Permit",
  "Urinalysis Test",
  "Verbal Reprimand",
  "Victim",
  "Violation",
  "Warrant",
] as const;

export type UsAzContactCode = (typeof US_AZ_CONTACT_CODES)[number];
export type UsAzNoteType = (typeof US_AZ_NOTE_TYPES)[number];

export const US_AZ_NOTE_CHARACTER_LIMIT = 1900;

export const US_AZ_STAFF_ID_TYPE = "US_AZ_PERSON_ID";
export const US_AZ_PERSON_EXTERNAL_ID_TYPE = "US_AZ_ADC_NUMBER";
