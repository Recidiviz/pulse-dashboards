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

import {
  MAX_POLL_INTERVAL_MS,
  POLL_INTERVAL_MS,
  pollInterval,
} from "../polling";

/** A query whose last response came at the given times. */
function polledQuery(dataUpdatedAt = 0, errorUpdatedAt = 0) {
  return { state: { dataUpdatedAt, errorUpdatedAt } };
}

describe("pollInterval", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("waits POLL_INTERVAL_MS, up to 20% longer or shorter", () => {
    const random = vi.spyOn(Math, "random");

    random.mockReturnValue(0);
    expect(pollInterval(polledQuery(1_000))).toBe(POLL_INTERVAL_MS * 0.8);
    random.mockReturnValue(0.5);
    expect(pollInterval(polledQuery(1_000))).toBe(POLL_INTERVAL_MS);
    random.mockReturnValue(1);
    expect(pollInterval(polledQuery(1_000))).toBe(POLL_INTERVAL_MS * 1.2);
  });

  it("keeps the same wait until the query settles again", () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    const query = polledQuery(1_000);

    const first = pollInterval(query);
    random.mockReturnValue(1);
    expect(pollInterval(query)).toBe(first);
    expect(pollInterval(query)).toBe(first);

    query.state.dataUpdatedAt = 7_000;
    expect(pollInterval(query)).toBe(POLL_INTERVAL_MS * 1.2);
  });

  it("doubles the wait after each failed poll in a row, up to the cap, and resets on success", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const query = polledQuery(1_000);
    expect(pollInterval(query)).toBe(POLL_INTERVAL_MS);

    const waits = [2_000, 3_000, 4_000, 5_000, 6_000].map((failedAt) => {
      query.state.errorUpdatedAt = failedAt;
      return pollInterval(query);
    });
    expect(waits).toEqual([
      10_000,
      20_000,
      40_000,
      MAX_POLL_INTERVAL_MS,
      MAX_POLL_INTERVAL_MS,
    ]);

    query.state.dataUpdatedAt = 7_000;
    expect(pollInterval(query)).toBe(POLL_INTERVAL_MS);
  });

  it("never waits longer than the cap, jitter included", () => {
    vi.spyOn(Math, "random").mockReturnValue(1);
    const query = polledQuery(1_000);
    [2_000, 3_000, 4_000, 5_000].forEach((failedAt) => {
      query.state.errorUpdatedAt = failedAt;
      pollInterval(query);
    });

    expect(pollInterval(query)).toBe(MAX_POLL_INTERVAL_MS);
  });
});
