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

import { getCalendarErrorCode } from "~@parole-board/common";

/**
 * Breadcrumb categories whose data holds a URL: the page's address on
 * navigation, and each request's on fetch and xhr.
 */
const URL_BREADCRUMB_CATEGORIES = new Set(["navigation", "fetch", "xhr"]);

/**
 * Cuts an error report down to the error itself, as the page counts do. It
 * drops the request (the page URL, referrer and user agent), the user, any
 * browser, OS or device context, and the breadcrumbs that hold a URL, and
 * cuts the rest of the breadcrumbs to their category and message. The
 * exception, its stack trace, the release and the environment stay.
 */
export function scrubErrorReport<E extends Event>(event: E): E {
  delete event.request;
  delete event.user;
  if (event.contexts) {
    delete event.contexts["browser"];
    delete event.contexts["os"];
    delete event.contexts["device"];
  }
  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs
      .filter(
        ({ category }) => !category || !URL_BREADCRUMB_CATEGORIES.has(category),
      )
      .map(({ timestamp, level, category, message }) => ({
        timestamp,
        level,
        category,
        message,
      }));
  }
  return event;
}

/**
 * Sends the page's errors to Sentry when there's a DSN, scrubbed to the error
 * itself. It reports errors only, with no tracing, session replay or session
 * tracking, since a session carries the user agent. Outside production it
 * also logs each error to the console. Without a DSN it does nothing.
 */
export function initializeErrorReports(
  dsn: string | undefined,
  environment: string,
): void {
  if (!dsn) return;
  init({
    dsn,
    environment,
    sendDefaultPii: false,
    integrations: (defaults) =>
      defaults.filter(({ name }) => name !== "BrowserSession"),
    beforeSend: (event, hint) => {
      if (environment !== "production") {
        console.error(hint.originalException ?? hint.syntheticException);
      }
      return scrubErrorReport(event);
    },
  });
}

/**
 * Reports a failed Modules request. NOT_FOUND isn't reported, since a month
 * that's unpublished or doesn't exist is a normal answer.
 */
export function reportRequestError(error: unknown): void {
  if (getCalendarErrorCode(error) === "NOT_FOUND") return;
  captureException(error);
}
