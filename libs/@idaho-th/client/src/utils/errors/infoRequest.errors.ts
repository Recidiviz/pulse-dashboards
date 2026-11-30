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

import {
  HOUSING_APPLICATION_ERRORS as APPLICATION,
  INFO_REQUEST_ERRORS as SERVER,
} from "~@idaho-th/shared";

import {
  CASE_CLOSED_MESSAGE,
  NETWORK_ERROR_MESSAGE,
  NOT_SENT_TO_PROVIDERS_MESSAGE,
  TOO_MANY_REQUESTS_MESSAGE,
} from "./common.errors";

/**
 * The request was answered or closed meanwhile: the text no longer applies.
 * The thread says the same when it drops the edit or reply; one shared text
 * lets `toastError` show a rejected save and that notice as a single toast.
 */
export const INFO_REQUEST_CLOSED_MESSAGE = "This info request has closed.";

// Keyed by the exact messages thrown by the edit and reply procedures.
const BAD_REQUEST_MESSAGES: Record<string, string> = {
  [SERVER.NOT_INFO_NEEDED]: INFO_REQUEST_CLOSED_MESSAGE,
  [SERVER.MESSAGE_NOT_EDITABLE]: INFO_REQUEST_CLOSED_MESSAGE,
  [APPLICATION.NOT_SENT_TO_PROVIDERS]: NOT_SENT_TO_PROVIDERS_MESSAGE,
  [APPLICATION.CASE_CLOSED]: CASE_CLOSED_MESSAGE,
};

function getInfoRequestErrorMessage(
  error: unknown,
  defaultMessage: string,
): string {
  if (!(error instanceof TRPCClientError)) return defaultMessage;

  switch (error.data?.code) {
    case "BAD_REQUEST":
      return BAD_REQUEST_MESSAGES[error.message] ?? defaultMessage;
    case "NOT_FOUND":
      return error.message === SERVER.OPEN_INFO_REQUEST_NOT_FOUND
        ? INFO_REQUEST_CLOSED_MESSAGE
        : "This application is no longer available.";
    case "TOO_MANY_REQUESTS":
      return TOO_MANY_REQUESTS_MESSAGE;
    case undefined:
      return NETWORK_ERROR_MESSAGE;
    default:
      return defaultMessage;
  }
}

export function getEditInfoRequestErrorMessage(error: unknown): string {
  return getInfoRequestErrorMessage(
    error,
    "We couldn't save your edit. Your text is still here, so try again.",
  );
}

export function getStaffInfoReplyErrorMessage(error: unknown): string {
  return getInfoRequestErrorMessage(
    error,
    "We couldn't send your reply. Your text is still here, so try again.",
  );
}

/**
 * The edit or reply was refused because there is nothing left to edit or
 * answer, so retrying can't succeed and the composer should drop that mode.
 */
export function isInfoRequestUnavailableError(error: unknown): boolean {
  const message = getInfoRequestErrorMessage(error, "");
  return (
    message === INFO_REQUEST_CLOSED_MESSAGE || message === CASE_CLOSED_MESSAGE
  );
}
