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

import { HOUSING_APPLICATION_ERRORS } from "~@idaho-th/shared";

import { CASE_CLOSED_MESSAGE } from "../common.errors";
import { getPostMessageErrorMessage } from "../messages.errors";

const trpcError = (code: string, message: string) =>
  Object.assign(new TRPCClientError(message), { data: { code } });

const SEND_FALLBACK =
  "We couldn't send your message. Your text is still here, so try again.";

describe("getPostMessageErrorMessage", () => {
  it("explains a thread that has not opened yet", () => {
    const error = trpcError(
      "BAD_REQUEST",
      HOUSING_APPLICATION_ERRORS.NOT_SENT_TO_PROVIDERS,
    );
    expect(getPostMessageErrorMessage(error)).toBe(
      "Messages open once this application is sent to providers.",
    );
  });

  it("explains a broadcast with no provider left to receive it", () => {
    const error = trpcError(
      "BAD_REQUEST",
      HOUSING_APPLICATION_ERRORS.NO_ACTIVE_PROVIDERS,
    );
    expect(getPostMessageErrorMessage(error)).toBe(
      "No provider is still considering this application, so there's no one to send this to.",
    );
  });

  it("explains a broadcast refused on a closed case", () => {
    const error = trpcError(
      "BAD_REQUEST",
      HOUSING_APPLICATION_ERRORS.CASE_CLOSED,
    );
    expect(getPostMessageErrorMessage(error)).toBe(CASE_CLOSED_MESSAGE);
  });

  it("falls back for unknown bad-request messages, keeping the draft promise", () => {
    expect(getPostMessageErrorMessage(trpcError("BAD_REQUEST", "x"))).toBe(
      SEND_FALLBACK,
    );
  });

  it("explains a conversation that is gone", () => {
    expect(getPostMessageErrorMessage(trpcError("NOT_FOUND", "x"))).toBe(
      "This conversation is no longer available.",
    );
  });

  it("reports connectivity problems when there is no server code", () => {
    expect(
      getPostMessageErrorMessage(new TRPCClientError("fetch failed")),
    ).toBe("Unable to reach the server. Check your connection and try again.");
  });

  it("uses the fallback for server failures and non-tRPC errors", () => {
    expect(
      getPostMessageErrorMessage(trpcError("INTERNAL_SERVER_ERROR", "x")),
    ).toBe(SEND_FALLBACK);
    expect(getPostMessageErrorMessage(new Error("boom"))).toBe(SEND_FALLBACK);
  });
});
