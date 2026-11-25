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

import { isCancelledError, matchQuery } from "@tanstack/react-query";
import { useLayoutEffect } from "react";

import type { CalendarTrpc } from "./client";
import { isEditorFacingCalendarError } from "./errors";

const handledQueryErrors = new WeakSet<object>();

/**
 * Whether error is a failed calendar admin query's error that
 * useReportCalendarQueryErrors has already handled, by reporting it or by
 * leaving it out as an error written for editors. An error boundary that
 * catches one doesn't report it again.
 */
export function isHandledCalendarQueryError(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && handledQueryErrors.has(error)
  );
}

/**
 * Sends each failed calendar admin query to reportError, with the same rule
 * mutations use: an error the server wrote for editors, such as NOT_FOUND or
 * PRECONDITION_FAILED, is the screen's to show and isn't reported. It listens
 * to the query cache, so a fetch that fails is reported once however many
 * components read it, and a failed background refetch or prefetch is
 * reported too, though no error boundary sees it. A fetch fails only after
 * its retries run out. reportError gets the error alone, never the query's
 * input. Cancelled fetches, such as the month fetch a write stops before it
 * goes out, aren't failures.
 *
 * The staff app's QueryClient also holds its other clients' queries, so
 * only queries under the calendar's admin path count. It subscribes in a
 * layout effect, during the commit that mounts it, so no query its children
 * start can fail before it listens.
 */
export function useReportCalendarQueryErrors(
  calendarTrpc: CalendarTrpc,
  reportError: ((error: unknown) => void) | undefined,
) {
  useLayoutEffect(() => {
    if (!reportError) return undefined;
    const { queryClient, querier } = calendarTrpc;
    const adminQueries = querier.admin.pathFilter();
    return queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== "updated" || event.action.type !== "error") return;
      const { error } = event.action;
      if (isCancelledError(error) || !matchQuery(adminQueries, event.query)) {
        return;
      }
      if (typeof error === "object" && error !== null) {
        handledQueryErrors.add(error);
      }
      if (!isEditorFacingCalendarError(error)) reportError(error);
    });
  }, [calendarTrpc, reportError]);
}
