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

import { waitFor } from "@testing-library/react";

import { createPageCounts } from "../pageCounts";

const WRITE_KEY = "test-write-key";

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * Stands in for Segment's servers: the CDN's source settings, with only the
 * Segment.io destination, and a 200 for every event. Returns the events the
 * page sent, parsed.
 */
function stubSegment() {
  const fetchMock = vi.fn(
    async (url: string | URL | Request, _init?: RequestInit) => {
      const href = url.toString();
      if (href.includes("cdn.segment.com")) {
        return jsonResponse({
          integrations: {
            "Segment.io": { apiKey: WRITE_KEY, apiHost: "api.segment.io/v1" },
          },
        });
      }
      return jsonResponse({ success: true });
    },
  );
  vi.stubGlobal("fetch", fetchMock);
  const sentEvents = () =>
    fetchMock.mock.calls
      .filter(([url]) => url.toString().includes("api.segment.io"))
      .map(
        ([, init]) => JSON.parse(String(init?.body)) as Record<string, unknown>,
      );
  return { fetchMock, sentEvents };
}

beforeEach(() => {
  window.history.replaceState(null, "", "/");
});

// analytics.js keeps its anonymous id in a cookie and local storage; clearing
// them keeps one test's id out of the next.
afterEach(() => {
  document.cookie
    .split(";")
    .map((cookie) => cookie.split("=")[0].trim())
    .filter(Boolean)
    .forEach((name) => {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
    });
  localStorage.clear();
});

/** Gives analytics.js time to send anything it was going to. */
async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 50));
}

describe.each(["staging", "production"])("in %s mode", (mode) => {
  test("sends a page event named after the path, carrying the month", async () => {
    const { sentEvents } = stubSegment();
    window.history.replaceState(null, "", "/2026-11");
    createPageCounts(WRITE_KEY, mode).page("2026-11");

    await waitFor(() => expect(sentEvents()).toHaveLength(1));
    const [event] = sentEvents();
    expect(event["type"]).toBe("page");
    expect(event["name"]).toBe("/2026-11");
    expect(event["properties"]).toMatchObject({
      month: "2026-11",
      path: "/2026-11",
    });
  });

  test("sends month null from the landing page", async () => {
    const { sentEvents } = stubSegment();
    createPageCounts(WRITE_KEY, mode).page(null);

    await waitFor(() => expect(sentEvents()).toHaveLength(1));
    const [event] = sentEvents();
    expect(event["name"]).toBe("/");
    expect(event["properties"]).toMatchObject({ month: null, path: "/" });
  });

  test("sends nothing without a write key", async () => {
    const { fetchMock } = stubSegment();
    createPageCounts(undefined, mode).page("2026-11");

    await settle();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

test("sends nothing in development mode", async () => {
  const { sentEvents } = stubSegment();
  createPageCounts(WRITE_KEY, "development").page("2026-11");

  await settle();
  expect(sentEvents()).toEqual([]);
});

test("sends nothing in test mode", async () => {
  const { fetchMock } = stubSegment();
  createPageCounts(WRITE_KEY, "test").page("2026-11");

  await settle();
  expect(fetchMock).not.toHaveBeenCalled();
});
