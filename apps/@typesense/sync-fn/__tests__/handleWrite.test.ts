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
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  vi,
} from "vitest";

const getDoc = vi.fn();
const upsert = vi.fn();
const update = vi.fn();

vi.mock("firebase-admin", () => ({
  initializeApp: vi.fn(),
  firestore: () => ({ doc: () => ({ get: getDoc }) }),
}));

vi.mock("firebase-functions/v2/firestore", () => ({
  onDocumentWritten: (_opts: unknown, handler: unknown) => handler,
}));

// Only the FACTORY is replaced: sync.ts reads real field lists from this module.
vi.mock("~@typesense/client", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  createTypesenseClientFromEnv: () => ({
    collections: () => ({
      documents: () => ({
        upsert,
        update,
        delete: vi.fn(),
      }),
    }),
  }),
}));

const { handleWrite, SYNC_FAILED_EVENT } = await import("../src/index");

/** The document as of ONE write, which is all the trigger carries. */
function event(path: string, data: Record<string, unknown> | null) {
  return {
    exists: data !== null,
    data: () => data ?? undefined,
    ref: { path },
  };
}

function firestoreHolds(data: Record<string, unknown> | null) {
  getDoc.mockResolvedValue({
    exists: data !== null,
    data: () => data ?? undefined,
  });
}

const OPP_PATH =
  "clientUpdatesV2/us_az_123/clientOpportunityUpdates/usAzTransferToAdminSupervision";

const DENIAL = { reasons: ["TEST"], updated: { by: "t@r.org" } };
const SNOOZE = { snoozeUntil: "2026-12-01", snoozedBy: "t@r.org" };

beforeEach(() => {
  vi.clearAllMocks();
});

describe("handleWrite", () => {
  it("writes what Firestore holds, not what a stale event carried", async () => {
    // The event predates the snooze, Firestore has it.
    firestoreHolds({
      denial: DENIAL,
      manualSnooze: SNOOZE,
      stateCode: "US_AZ",
    });

    await handleWrite(
      event(OPP_PATH, { denial: DENIAL, stateCode: "US_AZ" }),
      event(OPP_PATH, { denial: DENIAL, stateCode: "US_AZ" }),
    );

    expect(upsert).toHaveBeenCalledTimes(1);
    expect(upsert.mock.calls[0]?.[0]).toMatchObject({
      manualSnooze: SNOOZE,
      updateStatus: "DENIED",
      hasOfficerAction: true,
    });
  });

  it("leaves the same final state however the events are ordered", async () => {
    // Four deliveries of one officer action, shuffled.
    const settled = {
      denial: DENIAL,
      manualSnooze: SNOOZE,
      stateCode: "US_AZ",
    };
    firestoreHolds(settled);

    const payloads = [
      { denial: DENIAL, manualSnooze: SNOOZE, stateCode: "US_AZ" },
      { denial: DENIAL, stateCode: "US_AZ" },
      { stateCode: "US_AZ" },
      { denial: DENIAL, stateCode: "US_AZ" },
    ];
    for (const payload of payloads) {
      // An empty before, so the no-owned-field-changed gate drops none of them.
      // eslint-disable-next-line no-await-in-loop -- deliveries are sequential
      await handleWrite(event(OPP_PATH, {}), event(OPP_PATH, payload));
    }

    expect(upsert).toHaveBeenCalledTimes(4);
    for (const call of upsert.mock.calls) {
      expect(call[0]).toMatchObject({ manualSnooze: SNOOZE });
    }
  });

  it("deletes when the event carried a document Firestore no longer has", async () => {
    // Trusting the payload here would resurrect the record.
    firestoreHolds(null);

    await handleWrite(
      undefined,
      event(OPP_PATH, { denial: DENIAL, stateCode: "US_AZ" }),
    );

    expect(upsert).not.toHaveBeenCalled();
  });

  it("writes rather than deletes when a delete event is overtaken by a re-create", async () => {
    // Why the guard is not simply "skip when the event looks old".
    firestoreHolds({ denial: DENIAL, stateCode: "US_AZ" });

    await handleWrite(event(OPP_PATH, { stateCode: "US_AZ" }), undefined);

    expect(upsert).toHaveBeenCalledTimes(1);
    expect(upsert.mock.calls[0]?.[0]).toMatchObject({ denial: DENIAL });
  });

  it("patches a person document from Firestore too", async () => {
    // `patch` mode nulls absent fields, so a stale event CLEARS a newer value.
    firestoreHolds({ preferredName: "Sam" });

    await handleWrite(
      event("clientUpdatesV2/us_az_123", {}),
      event("clientUpdatesV2/us_az_123", {}),
    );

    expect(update).toHaveBeenCalledTimes(1);
    expect(update.mock.calls[0]?.[0]).toMatchObject({ preferredName: "Sam" });
  });
});

describe("handleWrite — a write that does not reach Typesense", () => {
  let errorSpy: MockInstance;

  beforeEach(() => {
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  // Runs when a test fails too, so a failure cannot leak a rejecting mock, the
  // console spy, or fake timers into the next test.
  afterEach(() => {
    errorSpy.mockRestore();
    upsert.mockReset();
    getDoc.mockReset();
    vi.useRealTimers();
  });

  function loggedFailures(): Array<Record<string, unknown>> {
    return errorSpy.mock.calls
      .map(([line]) => JSON.parse(String(line)) as Record<string, unknown>)
      .filter((entry) => entry["event"] === SYNC_FAILED_EVENT);
  }

  it("logs one failure event that names the collections but no document", async () => {
    firestoreHolds({ denial: DENIAL, stateCode: "US_AZ" });
    upsert.mockRejectedValue(
      Object.assign(new Error("Could not find a document with id: us_az_123"), {
        name: "ObjectNotFound",
        httpStatus: 404,
      }),
    );

    await expect(
      handleWrite(
        event(OPP_PATH, { stateCode: "US_AZ" }),
        event(OPP_PATH, { denial: DENIAL, stateCode: "US_AZ" }),
      ),
    ).rejects.toThrow();

    const failures = loggedFailures();
    expect(failures).toEqual([
      {
        severity: "ERROR",
        event: SYNC_FAILED_EVENT,
        reason: "sync_failed",
        change: "update",
        collections: "clientUpdatesV2/clientOpportunityUpdates",
        eventAgeSeconds: null,
        errorType: "ObjectNotFound",
        httpStatus: 404,
        message: "Could not find a document with id: <id>",
      },
    ]);
    expect(JSON.stringify(failures)).not.toMatch(/us_az_123/i);
  });

  it("reports how old the event is, so the alert can skip a failure a retry fixes", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-10T12:15:00Z"));
    firestoreHolds({ denial: DENIAL, stateCode: "US_AZ" });
    upsert.mockRejectedValue(new Error("503 Service Unavailable"));

    await expect(
      handleWrite(
        undefined,
        event(OPP_PATH, { denial: DENIAL, stateCode: "US_AZ" }),
        "2026-11-10T12:00:00Z",
      ),
    ).rejects.toThrow();

    expect(loggedFailures()[0]?.["eventAgeSeconds"]).toBe(900);
  });

  it("logs a failed Firestore read as a failure too", async () => {
    getDoc.mockRejectedValue(new Error("DEADLINE_EXCEEDED"));

    await expect(
      handleWrite(undefined, event(OPP_PATH, { stateCode: "US_AZ" })),
    ).rejects.toThrow("DEADLINE_EXCEEDED");

    expect(loggedFailures()).toMatchObject([
      { reason: "sync_failed", message: "DEADLINE_EXCEEDED" },
    ]);
  });

  it("logs a failure when the event carries no document", async () => {
    await handleWrite(undefined, undefined);

    expect(loggedFailures()).toMatchObject([{ reason: "no_event_data" }]);
  });
});
