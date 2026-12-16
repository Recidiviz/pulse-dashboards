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

/**
 * The fields case triage's insert_contact_note route needs for every state.
 * Each state adds its own fields, such as the note text, as defined by the
 * models in recidiviz-data's
 * recidiviz/case_triage/workflows/writeback/us_*_contact_note.py.
 */
export type OmsContactNoteRequest = {
  stateCode: string;
  personExternalId: string;
  personExternalIdType: string;
  staffId: string;
  staffIdType: string;
  /** ISO 8601 date-time. */
  contactNoteDateTime: string;
  /**
   * Identifies the note so getWritebackStatus can look it up. Case triage
   * rejects a second write with the same key while the first is in progress or
   * after it succeeds. Build it with getIdempotencyKey.
   */
  idempotencyKey: string;
};

export const writebackStatusSchema = z.object({
  status: z.enum(["IN_PROGRESS", "SUCCESS", "FAILURE"]),
  updatedAt: z.coerce.date(),
});

export type WritebackStatus = z.infer<typeof writebackStatusSchema>;

export interface WritebackClient {
  /**
   * Asks case triage to write a contact note to the state's OMS. Resolves once
   * case triage queues the note, before it reaches the OMS, so poll
   * getWritebackStatus for the result. Rejects with a WritebackRequestError.
   */
  postContactNote(request: OmsContactNoteRequest): Promise<void>;
  /**
   * Returns the status of the note sent with idempotencyKey, or null if case
   * triage has no note with that key from this officer. Rejects if the status
   * can't be read, which says nothing about whether the note was written.
   */
  getWritebackStatus(
    note: Pick<OmsContactNoteRequest, "stateCode" | "idempotencyKey">,
  ): Promise<WritebackStatus | null>;
}
