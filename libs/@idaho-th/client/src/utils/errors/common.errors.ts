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

// User-facing error text shared by the per-API error mappers in this folder.

export const NETWORK_ERROR_MESSAGE =
  "Unable to reach the server. Check your connection and try again.";

export const TOO_MANY_REQUESTS_MESSAGE =
  "Too many attempts. Please wait a moment and try again.";

export const CASE_DRAFT_MESSAGE = "This application hasn't been submitted yet.";

export const NOT_SENT_TO_PROVIDERS_MESSAGE =
  "This application hasn't been sent to providers yet.";

export const CASE_CLOSED_MESSAGE =
  "This application is closed and can no longer be changed.";
