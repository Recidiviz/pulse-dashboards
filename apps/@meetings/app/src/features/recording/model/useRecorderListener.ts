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

import type { EncodedPacket } from "mediabunny";
import { Dispatch, SetStateAction, useEffect, useState } from "react";

import type { StartRecordingOptions } from "./types";

/**
 * The purpose of this file is to support "useRecorderListener", which acts as an
 * API to support a sort of "plugin" interface for use with useRecorder. See its
 * docstring for more details/usage, or
 * https://app.notion.com/p/recidiviz/Meetings-Recorder-Plugins-4227889f4d19806f8326e57af804e940
 */

export type RecorderListener = {
  onStart?: (options: StartRecordingOptions) => void | Promise<void>;
  onEncodedPacket?: (
    packet: EncodedPacket,
    meta: EncodedAudioChunkMetadata | undefined,
  ) => void;
  onPcmAudio?: (pcm: ArrayBuffer) => void;
  onPause?: () => void;
  onResume?: () => void;
  onFinalize?: () => void;
  onDiscard?: () => void;
};

export type RecorderUnsubscriber = () => void;

export type RecorderEvents = {
  subscribe: (listener: RecorderListener) => RecorderUnsubscriber;
};

export type RecorderEventEmitter = RecorderEvents & {
  emitStart: (options: StartRecordingOptions) => void;
  emitEncodedPacket: (
    packet: EncodedPacket,
    meta: EncodedAudioChunkMetadata | undefined,
  ) => void;
  emitPcmAudio: (pcm: ArrayBuffer) => void;
  emitPause: () => void;
  emitResume: () => void;
  emitFinalize: () => void;
  emitDiscard: () => void;
};

function logListenerError(eventName: string, error: unknown) {
  console.error(`Recorder listener ${eventName} failed`, error);
}

function callListener(eventName: string, call: () => void) {
  try {
    call();
  } catch (error) {
    // Don't throw an error on plugin usage; recorder still needs to work
    logListenerError(eventName, error);
  }
}

async function startListener(
  listener: RecorderListener,
  options: StartRecordingOptions,
) {
  try {
    await listener.onStart?.(options);
  } catch (error) {
    logListenerError("onStart", error);
  }
}

export function createRecorderEvents(): RecorderEventEmitter {
  const listeners = new Set<RecorderListener>();

  function subscribe(listener: RecorderListener): RecorderUnsubscriber {
    listeners.add(listener);
    return function unsubscribe() {
      listeners.delete(listener);
    };
  }

  function emitStart(options: StartRecordingOptions) {
    for (const listener of listeners) {
      void startListener(listener, options);
    }
  }

  function emitEncodedPacket(
    packet: EncodedPacket,
    meta: EncodedAudioChunkMetadata | undefined,
  ) {
    for (const listener of listeners) {
      callListener("onEncodedPacket", () =>
        listener.onEncodedPacket?.(packet, meta),
      );
    }
  }

  function emitPcmAudio(pcm: ArrayBuffer) {
    for (const listener of listeners) {
      callListener("onPcmAudio", () => listener.onPcmAudio?.(pcm));
    }
  }

  function emitPause() {
    for (const listener of listeners) {
      callListener("onPause", () => listener.onPause?.());
    }
  }

  function emitResume() {
    for (const listener of listeners) {
      callListener("onResume", () => listener.onResume?.());
    }
  }

  function emitFinalize() {
    for (const listener of listeners) {
      callListener("onFinalize", () => listener.onFinalize?.());
    }
  }

  function emitDiscard() {
    for (const listener of listeners) {
      callListener("onDiscard", () => listener.onDiscard?.());
    }
  }

  return {
    subscribe,
    emitStart,
    emitEncodedPacket,
    emitPcmAudio,
    emitPause,
    emitResume,
    emitFinalize,
    emitDiscard,
  };
}

/**
 * Subscribes a listener to a recorder's events for as long as the component
 * is mounted, and returns the state the listener keeps.
 *
 * You pass in the "events" returned from useRecorder(), which are a collection of
 * lifecycle events the recorder(s) go through (start, stop, pause, etc).
 *
 * For example, a listener that counts recordings:
 *
 *   const count = useRecorderListener(recorder.events, 0, (setCount) => ({
 *     onStart: () => setCount((prev) => prev + 1),
 *   }));
 */
export function useRecorderListener<TState>(
  events: RecorderEvents,
  initialState: TState,
  setup: (setState: Dispatch<SetStateAction<TState>>) => RecorderListener,
): TState {
  const [state, setState] = useState(initialState);
  const [listener] = useState(() => setup(setState));

  useEffect(() => {
    const unsubscribe = events.subscribe(listener);
    return () => {
      unsubscribe();
      listener.onDiscard?.();
    };
  }, [events, listener]);

  return state;
}
