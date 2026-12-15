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

import { captureException, type Event, init } from "@sentry/react";

import { calendarApiError } from "~@parole-board/common/fixtures";

import {
  initializeErrorReports,
  reportRequestError,
  scrubErrorReport,
} from "../errorReports";

vi.mock("@sentry/react", () => ({
  init: vi.fn(),
  captureException: vi.fn(),
}));

const DSN = "https://examplePublicKey@o0.ingest.sentry.io/0";

/** An error report as the browser SDK builds it, with synthetic values. */
function browserErrorReport(): Event {
  return {
    exception: {
      values: [
        {
          type: "TypeError",
          value: "Cannot read properties of undefined",
          stacktrace: {
            frames: [{ filename: "/assets/index.js", function: "MonthPage" }],
          },
        },
      ],
    },
    release: "test-release",
    environment: "staging",
    request: {
      url: "https://calendar.example.org/2026-11?ref=mail",
      headers: {
        "User-Agent": "Mozilla/5.0 (Test)",
        Referer: "https://mail.example.org/",
      },
    },
    user: { ip_address: "203.0.113.7" },
    contexts: {
      browser: { name: "Chrome", user_agent: "Mozilla/5.0 (Test)" },
      os: { name: "Mac OS" },
      device: { family: "Mac" },
      react: { version: "18.3.1" },
    },
    breadcrumbs: [
      {
        category: "navigation",
        data: { from: "/2026-11", to: "/2026-12" },
      },
      {
        category: "fetch",
        data: { url: "https://modules.example.org/x", method: "GET" },
      },
      { category: "xhr", data: { url: "https://cdn.example.org/y" } },
      {
        category: "console",
        level: "warning",
        message: "Something slow",
        timestamp: 1,
        data: { arguments: ["https://calendar.example.org/2026-11"] },
      },
    ],
  };
}

describe("initializeErrorReports", () => {
  it("does nothing without a DSN", () => {
    initializeErrorReports(undefined, "production");
    initializeErrorReports("", "production");

    expect(init).not.toHaveBeenCalled();
  });

  it("reports errors only, with no default PII or session tracking", () => {
    initializeErrorReports(DSN, "production");

    expect(init).toHaveBeenCalledTimes(1);
    const options = vi.mocked(init).mock.calls[0][0];
    expect(options).toMatchObject({
      dsn: DSN,
      environment: "production",
      sendDefaultPii: false,
    });
    expect(options).not.toHaveProperty("tracesSampleRate");

    const integrations = options?.integrations;
    if (typeof integrations !== "function") {
      throw new Error("Expected integrations to filter the defaults");
    }
    const kept = integrations([
      { name: "BrowserSession" },
      { name: "GlobalHandlers" },
    ]).map(({ name }) => name);
    expect(kept).toEqual(["GlobalHandlers"]);
  });
});

describe("scrubErrorReport", () => {
  it("drops the request, user, browser contexts and URL breadcrumbs", () => {
    const scrubbed = scrubErrorReport(browserErrorReport());

    expect(scrubbed.request).toBeUndefined();
    expect(scrubbed.user).toBeUndefined();
    expect(scrubbed.contexts).toEqual({ react: { version: "18.3.1" } });
    expect(scrubbed.breadcrumbs).toEqual([
      {
        category: "console",
        level: "warning",
        message: "Something slow",
        timestamp: 1,
      },
    ]);
  });

  it("keeps the exception, release and environment", () => {
    const report = browserErrorReport();
    const { exception } = report;

    const scrubbed = scrubErrorReport(report);

    expect(scrubbed.exception).toEqual(exception);
    expect(scrubbed.release).toBe("test-release");
    expect(scrubbed.environment).toBe("staging");
  });
});

describe("reportRequestError", () => {
  it("reports a failed request", () => {
    const error = calendarApiError("INTERNAL_SERVER_ERROR", "Server down");

    reportRequestError(error);

    expect(captureException).toHaveBeenCalledWith(error);
  });

  it("skips NOT_FOUND, an unpublished or unknown month", () => {
    reportRequestError(calendarApiError("NOT_FOUND", "Month not found"));

    expect(captureException).not.toHaveBeenCalled();
  });
});
