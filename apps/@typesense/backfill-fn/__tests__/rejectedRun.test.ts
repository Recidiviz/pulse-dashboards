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

// Tests the response status and the log entries when a backfill rejects
// documents or composes the same id for two documents.

import type { Request, Response } from "express";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  vi,
} from "vitest";

import { backfill, COLLIDED_IDS_EVENT } from "../src/index";
import { REJECTED_DOCUMENTS_EVENT } from "../src/rejections";
import type { BackfillSummary } from "../src/types";

vi.mock("../src/backfill", () => ({ runBackfill: vi.fn() }));

const MISSING_OFFICER =
  "Field `officerId` has been declared in the schema, but is not found in the document.";

function cleanRun(): BackfillSummary {
  return {
    collections: [
      {
        name: "clients",
        pages: 1,
        scanned: 223,
        distinctIds: 223,
        imported: 223,
        failed: 0,
        rejections: [],
        deleted: 0,
      },
    ],
    totals: { scanned: 223, imported: 223, failed: 0, deleted: 0 },
  };
}

function rejectingRun(): BackfillSummary {
  return {
    collections: [
      {
        name: "clients",
        pages: 1,
        scanned: 223,
        distinctIds: 223,
        imported: 135,
        failed: 88,
        rejections: [
          { message: MISSING_OFFICER, field: "officerId", count: 88 },
        ],
        deleted: 0,
      },
    ],
    totals: { scanned: 223, imported: 135, failed: 88, deleted: 0 },
  };
}

function oneRejectedRun(): BackfillSummary {
  return {
    collections: [
      {
        name: "clients",
        pages: 1,
        scanned: 3000,
        distinctIds: 3000,
        imported: 2999,
        failed: 1,
        rejections: [
          { message: MISSING_OFFICER, field: "officerId", count: 1 },
        ],
        deleted: 0,
      },
    ],
    totals: { scanned: 3000, imported: 2999, failed: 1, deleted: 0 },
  };
}

function collidedRun(): BackfillSummary {
  return {
    collections: [
      {
        name: "clients",
        pages: 1,
        scanned: 223,
        distinctIds: 220,
        imported: 223,
        failed: 0,
        rejections: [],
        deleted: 0,
      },
      {
        name: "residents",
        pages: 1,
        scanned: 50,
        distinctIds: 50,
        imported: 50,
        failed: 0,
        rejections: [],
        deleted: 0,
      },
    ],
    totals: { scanned: 273, imported: 273, failed: 0, deleted: 0 },
  };
}

function collidedAndRejectingRun(): BackfillSummary {
  const run = rejectingRun();
  return {
    ...run,
    collections: run.collections.map((collection) => ({
      ...collection,
      distinctIds: collection.scanned - 1,
    })),
  };
}

function fakeRes() {
  const sent: { status?: number; body?: Record<string, unknown> } = {};
  const res = {
    status(code: number) {
      sent.status = code;
      return this;
    },
    json(body: unknown) {
      sent.body = body as Record<string, unknown>;
      return this;
    },
  } as unknown as Response;
  return { res, sent };
}

const req = { body: {} } as unknown as Request;

/** Returns the JSON log entries written to console.error, oldest first. */
function loggedEvents(
  spy: MockInstance<typeof console.error>,
): Array<Record<string, unknown>> {
  return spy.mock.calls
    .map(([first]) => first)
    .filter((line): line is string => typeof line === "string")
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as Record<string, unknown>];
      } catch {
        return [];
      }
    });
}

const savedCollections = process.env["COLLECTIONS_JSON"];
let errorSpy: MockInstance<typeof console.error>;

beforeEach(() => {
  process.env["COLLECTIONS_JSON"] = JSON.stringify([
    { name: "clients", fields: ["stateCode"] },
  ]);
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "info").mockImplementation(() => undefined);
});

afterEach(() => {
  if (savedCollections === undefined) delete process.env["COLLECTIONS_JSON"];
  else process.env["COLLECTIONS_JSON"] = savedCollections;
  vi.restoreAllMocks();
});

describe("a backfill that rejected documents", () => {
  it("answers 500, so the ETL's task is not recorded as a success", async () => {
    const { runBackfill } = await import("../src/backfill");
    vi.mocked(runBackfill).mockResolvedValue(rejectingRun());
    const { res, sent } = fakeRes();

    await backfill(req, res);

    expect(sent.status).toBe(500);
  });

  it("still returns the whole summary, so the caller can see what landed", async () => {
    const { runBackfill } = await import("../src/backfill");
    vi.mocked(runBackfill).mockResolvedValue(rejectingRun());
    const { res, sent } = fakeRes();

    await backfill(req, res);

    expect(sent.body).toMatchObject({
      totals: { scanned: 223, imported: 135, failed: 88, deleted: 0 },
      collections: [{ rejections: [{ field: "officerId", count: 88 }] }],
    });
  });

  it("writes one event entry naming the collection, the field and the counts", async () => {
    const { runBackfill } = await import("../src/backfill");
    vi.mocked(runBackfill).mockResolvedValue(rejectingRun());
    const { res } = fakeRes();

    await backfill(req, res);

    const events = loggedEvents(errorSpy).filter(
      (entry) => entry["event"] === REJECTED_DOCUMENTS_EVENT,
    );
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      severity: "ERROR",
      collections: [
        { name: "clients", scanned: 223, failed: 88, fields: ["officerId"] },
      ],
      totals: { failed: 88 },
    });
    expect(events[0]?.["message"]).toContain("officerId");
  });

  it("carries the state the run was scoped to, for routing the alert", async () => {
    const { runBackfill } = await import("../src/backfill");
    vi.mocked(runBackfill).mockResolvedValue(rejectingRun());
    const { res } = fakeRes();

    await backfill({ body: { stateCode: "US_NE" } } as Request, res);

    const [event] = loggedEvents(errorSpy).filter(
      (entry) => entry["event"] === REJECTED_DOCUMENTS_EVENT,
    );
    expect(event?.["stateCode"]).toBe("US_NE");
  });

  it("names no document, because a rejected document is a person record", async () => {
    const { runBackfill } = await import("../src/backfill");
    vi.mocked(runBackfill).mockResolvedValue(rejectingRun());
    const { res } = fakeRes();

    await backfill(req, res);

    const [event] = loggedEvents(errorSpy).filter(
      (entry) => entry["event"] === REJECTED_DOCUMENTS_EVENT,
    );
    expect(Object.keys(event ?? {}).sort()).toEqual([
      "collections",
      "event",
      "message",
      "severity",
      "stateCode",
      "totals",
    ]);
    expect(
      Object.keys(
        (event?.["collections"] as Array<Record<string, unknown>>)[0] ?? {},
      ).sort(),
    ).toEqual(["failed", "fields", "name", "reasons", "scanned"]);
  });
});

describe("a backfill that rejected one document", () => {
  it("answers 500 even though 2,999 of 3,000 documents landed", async () => {
    const { runBackfill } = await import("../src/backfill");
    vi.mocked(runBackfill).mockResolvedValue(oneRejectedRun());
    const { res, sent } = fakeRes();

    await backfill(req, res);

    expect(sent.status).toBe(500);
  });

  it("writes one event entry", async () => {
    const { runBackfill } = await import("../src/backfill");
    vi.mocked(runBackfill).mockResolvedValue(oneRejectedRun());
    const { res } = fakeRes();

    await backfill(req, res);

    const events = loggedEvents(errorSpy).filter(
      (entry) => entry["event"] === REJECTED_DOCUMENTS_EVENT,
    );
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      collections: [{ fields: ["officerId"] }],
      totals: { scanned: 3000, imported: 2999, failed: 1 },
    });
  });
});

describe("a backfill that rejected nothing", () => {
  it("answers 200", async () => {
    const { runBackfill } = await import("../src/backfill");
    vi.mocked(runBackfill).mockResolvedValue(cleanRun());
    const { res, sent } = fakeRes();

    await backfill(req, res);

    expect(sent.status).toBe(200);
  });

  it("writes no event entry", async () => {
    const { runBackfill } = await import("../src/backfill");
    vi.mocked(runBackfill).mockResolvedValue(cleanRun());
    const { res } = fakeRes();

    await backfill(req, res);

    expect(
      loggedEvents(errorSpy).filter(
        (entry) => entry["event"] === REJECTED_DOCUMENTS_EVENT,
      ),
    ).toHaveLength(0);
  });
});

describe("a backfill where two documents composed the same id", () => {
  it("answers 500 although Typesense rejected nothing", async () => {
    const { runBackfill } = await import("../src/backfill");
    vi.mocked(runBackfill).mockResolvedValue(collidedRun());
    const { res, sent } = fakeRes();

    await backfill(req, res);

    expect(sent.status).toBe(500);
  });

  it("writes one collision entry naming only the collections that collided", async () => {
    const { runBackfill } = await import("../src/backfill");
    vi.mocked(runBackfill).mockResolvedValue(collidedRun());
    const { res } = fakeRes();

    await backfill({ body: { stateCode: "US_NE" } } as Request, res);

    const events = loggedEvents(errorSpy);
    expect(
      events.filter((entry) => entry["event"] === REJECTED_DOCUMENTS_EVENT),
    ).toHaveLength(0);
    const collisions = events.filter(
      (entry) => entry["event"] === COLLIDED_IDS_EVENT,
    );
    expect(collisions).toHaveLength(1);
    expect(collisions[0]).toMatchObject({
      severity: "ERROR",
      stateCode: "US_NE",
      collections: [
        { name: "clients", scanned: 223, distinctIds: 220, overwritten: 3 },
      ],
    });
    expect(collisions[0]?.["message"]).toContain("clients (3 overwritten)");
  });

  it("writes both entries when the run also rejected documents", async () => {
    const { runBackfill } = await import("../src/backfill");
    vi.mocked(runBackfill).mockResolvedValue(collidedAndRejectingRun());
    const { res, sent } = fakeRes();

    await backfill(req, res);

    expect(sent.status).toBe(500);
    const events = loggedEvents(errorSpy).map((entry) => entry["event"]);
    expect(events).toEqual([REJECTED_DOCUMENTS_EVENT, COLLIDED_IDS_EVENT]);
  });
});
