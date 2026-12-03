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

import * as Sentry from "@sentry/react-native";
import { useCallback } from "react";
import { useAuth0 } from "react-native-auth0";
import uuid from "react-native-uuid";
import { create } from "zustand";
import { persist } from "zustand/middleware";

import { Person, PersonType } from "~@meetings/app/shared/api";

import { createEventQueueStorage } from "../lib/meetingEventQueueStorage";
import type { RecordingSource } from "./useMeetingActions";

export type OfflineEvent =
  | CreateMeetingEvent
  | EndMeetingEvent
  | DiscardMeetingEvent
  | EditMeetingEvent;

export type MeetingEvent = {
  eventId: string;
  createdAt: Date;
  metadata: OfflineEvent;
};

export enum MeetingEventType {
  Created = "created",
  Ended = "ended",
  Discarded = "discarded",
  Edited = "edited",
}

type MeetingEventMetadata = {
  meetingId: string;
  type: MeetingEventType;
  personId?: bigint;
  personType?: PersonType;
};

export type CreateMeetingEvent = {
  meetingType: string | null;
  meetingTypeCategory?: string | null;
  startTime: Date;
  recordingSource?: RecordingSource;
  type: MeetingEventType.Created;
} & MeetingEventMetadata;

export type EndMeetingEvent = {
  endTime: Date;
  type: MeetingEventType.Ended;
  // Absent on events queued by builds that predate sending it.
  durationMs?: number;
  audioUri?: string;
  audioBlob?: Blob;
  userNotepadNotes?: string;
  person?: Person;
} & MeetingEventMetadata;

export type DiscardMeetingEvent = {
  type: MeetingEventType.Discarded;
} & MeetingEventMetadata;

export type EditMeetingEvent = {
  type: MeetingEventType.Edited;
  userNotepadNotes?: string;
  actionItems?: string[];
  caseNote?: string;
} & MeetingEventMetadata;

export type MeetingEventQueueState = {
  events: MeetingEvent[];
  enqueue: (metadata: OfflineEvent) => void;
  head: () => MeetingEvent["metadata"] | null;
  dequeue: () => MeetingEvent["metadata"] | null;
  getMeetingsFor: (personId: bigint, personType: PersonType) => MeetingEvent[];
  removeEventsOfType: (
    meetingId: string,
    type: MeetingEventType,
  ) => MeetingEvent[];
  clear: () => void;
  /**
   * Writes the queue to storage and resolves once the write finishes. The
   * persist middleware writes after every change but doesn't expose that
   * write, so callers about to leave the page (e.g. a web sign-out) call this
   * to make sure a just-enqueued event is saved.
   */
  flush: () => Promise<void>;
};

type MeetingEventQueueStoreState = {
  eventsByUser: Record<string, MeetingEvent[]>;
  enqueue: (userId: string, metadata: OfflineEvent) => void;
  head: (userId: string) => MeetingEvent["metadata"] | null;
  dequeue: (userId: string) => MeetingEvent["metadata"] | null;
  getMeetingsFor: (
    userId: string,
    personId: bigint,
    personType: PersonType,
  ) => MeetingEvent[];
  removeEventsOfType: (
    userId: string,
    meetingId: string,
    type: MeetingEventType,
  ) => MeetingEvent[];
  clear: (userId: string) => void;
  flush: () => Promise<void>;
};

type Version1State = Pick<MeetingEventQueueStoreState, "eventsByUser">;

// Version-1 queues on native were saved as plain JSON, so their Dates load as
// strings. Version-1 queues on web already hold Dates, so each conversion checks
// the type first. Person ids stay JS numbers; only the server can recover them.
export function migrateVersion1Event(event: MeetingEvent): MeetingEvent {
  const toDate = (value: unknown) =>
    typeof value === "string" ? new Date(value) : value;
  const metadata = event.metadata as Record<string, unknown>;
  return {
    ...event,
    createdAt: toDate(event.createdAt) as Date,
    metadata: {
      ...metadata,
      ...("startTime" in metadata && {
        startTime: toDate(metadata["startTime"]),
      }),
      ...("endTime" in metadata && { endTime: toDate(metadata["endTime"]) }),
    } as OfflineEvent,
  };
}

const STORE_NAME = "meeting_events";

const useMeetingEventQueueStore = create<MeetingEventQueueStoreState>()(
  persist(
    (set, get) => ({
      eventsByUser: {},
      enqueue: (userId, metadata) =>
        set((s) => ({
          eventsByUser: {
            ...s.eventsByUser,
            [userId]: [
              ...(s.eventsByUser[userId] ?? []),
              { eventId: uuid.v4(), createdAt: new Date(), metadata },
            ],
          },
        })),
      dequeue: (userId) => {
        const events = get().eventsByUser[userId] ?? [];
        if (events.length === 0) return null;

        const oldest = events.reduce((a, b) =>
          b.createdAt < a.createdAt ? b : a,
        );

        set((s) => ({
          eventsByUser: {
            ...s.eventsByUser,
            [userId]: (s.eventsByUser[userId] ?? []).filter(
              (e) => e.eventId !== oldest.eventId,
            ),
          },
        }));

        return oldest.metadata;
      },
      head: (userId) => {
        const events = get().eventsByUser[userId] ?? [];
        if (events.length === 0) return null;

        return events.reduce((a, b) => (b.createdAt < a.createdAt ? b : a))
          .metadata;
      },
      removeEventsOfType: (userId, meetingId, type) => {
        const events = get().eventsByUser[userId] ?? [];
        const removed = events.filter(
          (e) => e.metadata.meetingId === meetingId && e.metadata.type === type,
        );
        if (removed.length > 0) {
          set((s) => ({
            eventsByUser: {
              ...s.eventsByUser,
              [userId]: (s.eventsByUser[userId] ?? []).filter(
                (e) =>
                  !(
                    e.metadata.meetingId === meetingId &&
                    e.metadata.type === type
                  ),
              ),
            },
          }));
        }
        return removed;
      },
      getMeetingsFor: (userId, personId, personType) => {
        const events = get().eventsByUser[userId] ?? [];
        return events.filter(
          (e) =>
            e.metadata.personId === personId &&
            e.metadata.personType === personType,
        );
      },
      clear: (userId) =>
        set((s) => ({
          eventsByUser: { ...s.eventsByUser, [userId]: [] },
        })),
      flush: async () => {
        const { name, storage, partialize, version } =
          useMeetingEventQueueStore.persist.getOptions();
        if (!name || !storage || !partialize) {
          throw new Error(
            "Meeting event queue has no persist storage configured.",
          );
        }
        await storage.setItem(name, { state: partialize(get()), version });
      },
    }),
    {
      name: STORE_NAME,
      storage: createEventQueueStorage(),
      // Version 2 switched native storage to superjson. Migrating also makes
      // zustand write the queue back right after loading it, which saves old
      // native queues in the new format.
      version: 2,
      migrate: (persistedState, version) => {
        if (version !== 1) return { eventsByUser: {} };
        const { eventsByUser } = persistedState as Version1State;
        Sentry.logger.info("eventQueue.legacyFormat", {
          eventCount: Object.values(eventsByUser).flat().length,
        });
        return {
          eventsByUser: Object.fromEntries(
            Object.entries(eventsByUser).map(([userId, events]) => [
              userId,
              events.map(migrateVersion1Event),
            ]),
          ),
        };
      },
      partialize: (state) => ({ eventsByUser: state.eventsByUser }),
    },
  ),
);

/**
 * Returns the offline event queue scoped to the currently logged-in user.
 * Events enqueued by one user are never visible to another user on the same device.
 */
export function useMeetingEventQueue(): MeetingEventQueueState {
  const { user } = useAuth0();
  const email = user?.email;
  const userId = email ?? "";
  const store = useMeetingEventQueueStore();

  const enqueue = useCallback(
    (metadata: OfflineEvent) => store.enqueue(userId, metadata),
    [store, userId],
  );

  const head = useCallback(() => store.head(userId), [store, userId]);

  const dequeue = useCallback(() => store.dequeue(userId), [store, userId]);

  const getMeetingsFor = useCallback(
    (personId: bigint, personType: PersonType) =>
      store.getMeetingsFor(userId, personId, personType),
    [store, userId],
  );

  const removeEventsOfType = useCallback(
    (meetingId: string, type: MeetingEventType) =>
      store.removeEventsOfType(userId, meetingId, type),
    [store, userId],
  );

  const clear = useCallback(() => store.clear(userId), [store, userId]);

  return {
    events: store.eventsByUser[userId] ?? [],
    enqueue,
    head,
    dequeue,
    getMeetingsFor,
    removeEventsOfType,
    clear,
    flush: store.flush,
  };
}
