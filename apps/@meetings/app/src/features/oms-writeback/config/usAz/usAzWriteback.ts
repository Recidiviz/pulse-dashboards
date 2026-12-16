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

import type { OmsContactNoteRequest } from "../../api/types";
import { formatContactNoteDateTime } from "../../lib/formatContactNoteDateTime";
import { getIdempotencyKey } from "../../lib/getIdempotencyKey";
import type {
  OmsExternalId,
  OmsPerson,
  OmsWriteContext,
} from "../../model/types";
import {
  US_AZ_PERSON_EXTERNAL_ID_TYPE,
  US_AZ_STAFF_ID_TYPE,
  type UsAzContactCode,
  type UsAzNoteType,
} from "./constants";
import type { UsAzFormValues } from "./schema";

export type UsAzContactNoteRequest = OmsContactNoteRequest & {
  stateCode: "US_AZ";
  contactCodes: UsAzContactCode[];
  noteType: UsAzNoteType;
  noteBody: string;
};

export function usAzPersonExternalId(person: OmsPerson): OmsExternalId {
  return {
    id: person.displayExternalId.id,
    type: US_AZ_PERSON_EXTERNAL_ID_TYPE,
  };
}

export function buildUsAzRequest(
  ctx: OmsWriteContext,
  values: UsAzFormValues,
): UsAzContactNoteRequest {
  if (!values.noteType) {
    throw new Error("A US_AZ contact note needs a note type");
  }
  const person = usAzPersonExternalId(ctx.person);
  return {
    stateCode: "US_AZ",
    personExternalId: person.id,
    personExternalIdType: person.type,
    staffId: ctx.staffExternalId,
    staffIdType: US_AZ_STAFF_ID_TYPE,
    contactNoteDateTime: formatContactNoteDateTime(ctx.meetingStartedAt),
    idempotencyKey: getIdempotencyKey(ctx.meetingId),
    contactCodes: values.contactCodes,
    noteType: values.noteType,
    noteBody: ctx.caseNote,
  };
}
