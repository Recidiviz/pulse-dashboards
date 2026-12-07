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

/**
 * How long an open month or month list waits after its last response before
 * it polls again, so editors see each other's changes within seconds (Spec D,
 * Edit conflicts). It's also how long a fetched month stays fresh, so a month
 * prefetched moments before it opens isn't fetched again, and regaining focus
 * refetches only a month older than this.
 */
export const POLL_INTERVAL_MS = 5_000;

/** The longest wait between polls while they keep failing. */
export const MAX_POLL_INTERVAL_MS = 60_000;

/** Each wait is up to 20% longer or shorter, so open tabs don't poll in step. */
const POLL_JITTER = 0.2;

/** The part of a React Query query's state the poll schedule reads. */
type PolledQuery = {
  state: { dataUpdatedAt: number; errorUpdatedAt: number };
};

/** The wait chosen after one response, and the failed polls in a row before it. */
type PollWait = { settledAt: number; failures: number; delay: number };

const waits = new WeakMap<PolledQuery, PollWait>();

/**
 * The refetchInterval for every polled calendar query. It waits
 * POLL_INTERVAL_MS, give or take 20%, and doubles the wait after each failed
 * poll in a row, up to MAX_POLL_INTERVAL_MS; the next success goes back to
 * POLL_INTERVAL_MS. A poll that fails keeps the cached data on screen.
 *
 * React Query restarts the interval whenever the query's state changes, so
 * the wait runs from the last response, a slow response never stacks polls,
 * and a write that stores the month pushes the next poll back. React Query
 * also calls this on every render and restarts the timer when the answer
 * changes, so the answer stays the same until the next response; a new
 * random wait per render would keep a busy screen from ever polling.
 */
export function pollInterval(query: PolledQuery): number {
  const { dataUpdatedAt, errorUpdatedAt } = query.state;
  const settledAt = Math.max(dataUpdatedAt, errorUpdatedAt);
  const previous = waits.get(query);
  if (previous?.settledAt === settledAt) return previous.delay;

  const failed = errorUpdatedAt > dataUpdatedAt;
  const failures = failed ? (previous?.failures ?? 0) + 1 : 0;
  const base = Math.min(POLL_INTERVAL_MS * 2 ** failures, MAX_POLL_INTERVAL_MS);
  const delay = Math.min(
    Math.round(base * (1 + POLL_JITTER * (2 * Math.random() - 1))),
    MAX_POLL_INTERVAL_MS,
  );
  waits.set(query, { settledAt, failures, delay });
  return delay;
}
