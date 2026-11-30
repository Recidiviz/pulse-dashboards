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

import { TRPCClientError } from "@trpc/client";

import { HOUSING_APPLICATION_ERRORS as SERVER } from "~@idaho-th/shared";

import {
  CASE_CLOSED_MESSAGE,
  CASE_DRAFT_MESSAGE,
  NETWORK_ERROR_MESSAGE,
  TOO_MANY_REQUESTS_MESSAGE,
} from "./common.errors";

const SEND_DEFAULT_MESSAGE =
  "We couldn't send your message. Your text is still here, so try again.";

export const MARK_READ_ERROR_MESSAGE =
  "We couldn't mark these messages as read. They'll show as new until you open them again.";

// Keyed by the exact messages thrown by the postMessage and postBroadcast procedures.
const BAD_REQUEST_MESSAGES: Record<string, string> = {
  [SERVER.NOT_SENT_TO_PROVIDERS]:
    "Messages open once this application is sent to providers.",
  [SERVER.CASE_DRAFT]: CASE_DRAFT_MESSAGE,
  [SERVER.CASE_CLOSED]: CASE_CLOSED_MESSAGE,
  [SERVER.NO_ACTIVE_PROVIDERS]:
    "No provider is still considering this application, so there's no one to send this to.",
};

export function getPostMessageErrorMessage(error: unknown): string {
  if (!(error instanceof TRPCClientError)) return SEND_DEFAULT_MESSAGE;

  switch (error.data?.code) {
    case "BAD_REQUEST":
      return BAD_REQUEST_MESSAGES[error.message] ?? SEND_DEFAULT_MESSAGE;
    case "NOT_FOUND":
      return "This conversation is no longer available.";
    case "TOO_MANY_REQUESTS":
      return TOO_MANY_REQUESTS_MESSAGE;
    case undefined:
      return NETWORK_ERROR_MESSAGE;
    default:
      return SEND_DEFAULT_MESSAGE;
  }
}
