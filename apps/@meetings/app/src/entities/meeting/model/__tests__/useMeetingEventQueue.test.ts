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

import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Sentry from "@sentry/react-native";
import { waitFor } from "@testing-library/react-native";
import superjson from "superjson";

import {
  type MeetingEvent,
  MeetingEventType,
  migrateVersion1Event,
} from "../useMeetingEventQueue";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("@sentry/react-native", () => ({
  logger: { info: jest.fn() },
}));

const STORAGE_KEY = "meeting_events";

// The store hydrates when its module loads, so each test seeds storage first
// and then loads a fresh copy of the module.
const loadQueueModule = () => {
  jest.isolateModules(() => {
    require("../useMeetingEventQueue");
  });
};

describe("meeting event queue persistence", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it("converts a version-1 native queue's dates, keeps its ids as numbers, and rewrites it on load", async () => {
    // Above Number.MAX_SAFE_INTEGER, so it was already rounded when saved.
    const roundedId = 3111383482209170000;
    await AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        state: {
          eventsByUser: {
            "user-1": [
              {
                eventId: "event-1",
                createdAt: "2026-06-01T12:00:00.000Z",
                metadata: {
                  type: "created",
                  meetingId: "meeting-1",
                  personId: 12345,
                  startTime: "2026-06-01T12:00:00.000Z",
                },
              },
              {
                eventId: "event-2",
                createdAt: "2026-06-01T13:00:00.000Z",
                metadata: {
                  type: "ended",
                  meetingId: "meeting-2",
                  personId: roundedId,
                  endTime: "2026-06-01T13:00:00.000Z",
                  person: { personId: roundedId, fullName: "Test Person" },
                },
              },
            ],
          },
        },
        version: 1,
      }),
    );
    jest.mocked(Sentry.logger.info).mockClear();

    loadQueueModule();

    await waitFor(async () => {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      expect(JSON.parse(raw ?? "{}")).toHaveProperty("json");
    });
    const stored = superjson.parse<{
      state: { eventsByUser: Record<string, MeetingEvent[]> };
      version: number;
    }>((await AsyncStorage.getItem(STORAGE_KEY)) ?? "");
    expect(stored.version).toBe(2);
    const [created, ended] = stored.state.eventsByUser["user-1"] ?? [];
    expect(created?.createdAt).toBeInstanceOf(Date);
    expect(created?.metadata).toMatchObject({
      personId: 12345,
      startTime: new Date("2026-06-01T12:00:00.000Z"),
    });
    expect(ended?.metadata).toMatchObject({
      personId: roundedId,
      endTime: new Date("2026-06-01T13:00:00.000Z"),
      person: { personId: roundedId },
    });
    expect(Sentry.logger.info).toHaveBeenCalledWith("eventQueue.legacyFormat", {
      eventCount: 2,
    });
  });

  it("drops queues older than version 1", async () => {
    await AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        state: { events: [{ eventId: "event-1" }] },
        version: 0,
      }),
    );

    loadQueueModule();

    await waitFor(async () => {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      expect(JSON.parse(raw ?? "{}")).toHaveProperty("json");
    });
    const stored = superjson.parse<{
      state: { eventsByUser: Record<string, unknown[]> };
    }>((await AsyncStorage.getItem(STORAGE_KEY)) ?? "");
    expect(stored.state.eventsByUser).toEqual({});
  });
});

describe("migrateVersion1Event", () => {
  it("leaves values that are already Dates and bigints unchanged, as on web", () => {
    const event = {
      eventId: "event-1",
      createdAt: new Date("2026-06-01T12:00:00.000Z"),
      metadata: {
        type: MeetingEventType.Created,
        meetingId: "meeting-1",
        meetingType: null,
        personId: 3111383482209170123n,
        startTime: new Date("2026-06-01T12:00:00.000Z"),
      },
    } satisfies MeetingEvent;

    expect(migrateVersion1Event(event)).toEqual(event);
  });
});
