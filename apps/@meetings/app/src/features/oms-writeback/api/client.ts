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

import { failureKindForStatus, WritebackRequestError } from "./errors";
import { type WritebackClient, writebackStatusSchema } from "./types";

/**
 * Returns a writeback client that calls case triage directly with a case
 * triage access token, as the staff app's APIStore.postExternalRequest does.
 */
export function createWritebackClient({
  baseUrl,
  getAccessToken,
}: {
  baseUrl: string;
  getAccessToken: () => Promise<string | undefined>;
}): WritebackClient {
  return {
    async postContactNote(request) {
      let accessToken;
      try {
        accessToken = await getAccessToken();
      } catch (error) {
        throw new WritebackRequestError("not_sent", undefined, {
          cause: error,
        });
      }
      if (!accessToken) {
        throw new WritebackRequestError("not_sent");
      }

      let response;
      try {
        response = await fetch(
          `${baseUrl}/workflows/external_request/${request.stateCode}/insert_contact_note`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(request),
          },
        );
      } catch (error) {
        throw new WritebackRequestError("unknown_outcome", undefined, {
          cause: error,
        });
      }

      if (!response.ok) {
        // The error leaves out the response body: case triage's validation
        // errors echo the request's fields, so it can hold case note text,
        // which must not reach Sentry.
        throw new WritebackRequestError(
          failureKindForStatus(response.status),
          response.status,
        );
      }
    },

    async getWritebackStatus({ stateCode, idempotencyKey }) {
      const accessToken = await getAccessToken();
      if (!accessToken) {
        throw new Error("Writeback status request failed: no access token");
      }

      const response = await fetch(
        `${baseUrl}/workflows/external_request/${stateCode}/contact_note_status/${idempotencyKey}`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
      );
      if (response.status === 404) return null;
      if (!response.ok) {
        throw new Error(
          `Writeback status request failed (HTTP ${response.status})`,
        );
      }
      return writebackStatusSchema.parse(await response.json());
    },
  };
}
