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
import { describe, expect, it } from "vitest";

import {
  HOUSING_APPLICATION_ERRORS,
  INFO_REQUEST_ERRORS,
} from "~@idaho-th/shared";

import {
  getEditInfoRequestErrorMessage,
  getStaffInfoReplyErrorMessage,
  isInfoRequestUnavailableError,
} from "../infoRequest.errors";

const trpcError = (code: string, message: string) =>
  Object.assign(new TRPCClientError(message), { data: { code } });

const REQUEST_CLOSED = "This info request has closed.";

describe("info request error messages", () => {
  it("explains an edit made after the CM replied", () => {
    const error = trpcError("BAD_REQUEST", INFO_REQUEST_ERRORS.NOT_INFO_NEEDED);
    expect(getEditInfoRequestErrorMessage(error)).toBe(REQUEST_CLOSED);
  });

  it("explains a reply to a request that is no longer open", () => {
    const error = trpcError(
      "NOT_FOUND",
      INFO_REQUEST_ERRORS.OPEN_INFO_REQUEST_NOT_FOUND,
    );
    expect(getStaffInfoReplyErrorMessage(error)).toBe(REQUEST_CLOSED);
  });

  it("keeps each action's fallback, with its draft promise", () => {
    expect(getEditInfoRequestErrorMessage(new Error("boom"))).toBe(
      "We couldn't save your edit. Your text is still here, so try again.",
    );
    expect(
      getStaffInfoReplyErrorMessage(trpcError("INTERNAL_SERVER_ERROR", "x")),
    ).toBe(
      "We couldn't send your reply. Your text is still here, so try again.",
    );
  });

  it("reports connectivity problems when there is no server code", () => {
    expect(
      getStaffInfoReplyErrorMessage(new TRPCClientError("fetch failed")),
    ).toBe("Unable to reach the server. Check your connection and try again.");
  });
});

describe("isInfoRequestUnavailableError", () => {
  it("is true when the request or the case has closed", () => {
    expect(
      isInfoRequestUnavailableError(
        trpcError("NOT_FOUND", INFO_REQUEST_ERRORS.OPEN_INFO_REQUEST_NOT_FOUND),
      ),
    ).toBe(true);
    expect(
      isInfoRequestUnavailableError(
        trpcError("BAD_REQUEST", HOUSING_APPLICATION_ERRORS.CASE_CLOSED),
      ),
    ).toBe(true);
  });

  it("is false when a retry can still work, so the draft stays", () => {
    expect(
      isInfoRequestUnavailableError(trpcError("INTERNAL_SERVER_ERROR", "x")),
    ).toBe(false);
    expect(
      isInfoRequestUnavailableError(new TRPCClientError("fetch failed")),
    ).toBe(false);
  });
});
