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
import { format } from "date-fns";

import {
  formatAssessmentDate,
  isNotFoundError,
  shouldRetryClassificationQuery,
} from "../api";

function trpcError(code: string, httpStatus: number) {
  return new TRPCClientError(code, {
    result: { error: { code: -1, message: code, data: { code, httpStatus } } },
  });
}

describe("formatAssessmentDate", () => {
  const originalTz = process.env.TZ;

  afterEach(() => {
    process.env.TZ = originalTz;
  });

  test("shows the UTC calendar date west of UTC", () => {
    process.env.TZ = "America/Detroit";
    const assessmentDate = new Date(Date.UTC(2026, 2, 1));

    // UTC midnight is still the day before in Detroit.
    expect(format(assessmentDate, "MMM d, yyyy")).toBe("Feb 28, 2026");
    expect(formatAssessmentDate(assessmentDate)).toBe("Mar 1, 2026");
  });
});

describe("shouldRetryClassificationQuery", () => {
  test.each([
    ["NOT_FOUND", 404],
    ["BAD_REQUEST", 400],
    ["FORBIDDEN", 403],
  ])("doesn't retry %s", (code, httpStatus) => {
    expect(shouldRetryClassificationQuery(0, trpcError(code, httpStatus))).toBe(
      false,
    );
  });

  test("retries a server error up to three times", () => {
    const error = trpcError("INTERNAL_SERVER_ERROR", 500);
    expect(shouldRetryClassificationQuery(2, error)).toBe(true);
    expect(shouldRetryClassificationQuery(3, error)).toBe(false);
  });

  test("retries a network failure", () => {
    expect(
      shouldRetryClassificationQuery(0, new TRPCClientError("Failed to fetch")),
    ).toBe(true);
    expect(shouldRetryClassificationQuery(0, new Error("network"))).toBe(true);
  });
});

describe("isNotFoundError", () => {
  test("matches only the NOT_FOUND code", () => {
    expect(isNotFoundError(trpcError("NOT_FOUND", 404))).toBe(true);
    expect(isNotFoundError(trpcError("FORBIDDEN", 403))).toBe(false);
    expect(isNotFoundError(new Error("NOT_FOUND"))).toBe(false);
  });
});
