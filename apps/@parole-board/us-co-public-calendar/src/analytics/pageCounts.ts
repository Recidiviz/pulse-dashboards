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

import { AnalyticsBrowser } from "@segment/analytics-next";

/** Counts page views of Colorado's Parole Board public calendar. */
export interface PageCounts {
  /** Sends one page event naming month, such as "2026-11", or null. */
  page(month: string | null): void;
}

/** The Vite modes whose builds send page events to Segment. */
const SENDING_MODES = ["staging", "production"];

/**
 * Builds the page counter from the public site's Segment write key and the
 * Vite mode, set up as in Public Pathways' AnalyticsStore: analytics.js with
 * its default persistence and context, sending only in the staging and
 * production modes. Each page event is named after the page's path and
 * carries the month as a property. Without a write key, or in test mode,
 * analytics.js doesn't load at all.
 */
export function createPageCounts(
  writeKey: string | undefined,
  mode: string,
): PageCounts {
  const analytics = AnalyticsBrowser.load(
    { writeKey: writeKey ?? "disabled" },
    { disable: !writeKey || mode === "test" },
  );
  const sends = Boolean(writeKey) && SENDING_MODES.includes(mode);
  return {
    page: (month) => {
      if (!sends) return;
      void analytics.page(window.location.pathname, { month });
    },
  };
}
