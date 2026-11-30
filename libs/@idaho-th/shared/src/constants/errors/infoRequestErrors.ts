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

/**
 * Messages the server throws for an info-request edit or a CM's reply. Shared
 * so the client can match on them without a server reword silently breaking
 * the mapping.
 */
export const INFO_REQUEST_ERRORS = {
  NOT_INFO_NEEDED: "Application is not in an information request state",
  OPEN_INFO_REQUEST_NOT_FOUND:
    "No open information request found for this application",
  MESSAGE_NOT_EDITABLE: "The information request can no longer be edited",
} as const;
