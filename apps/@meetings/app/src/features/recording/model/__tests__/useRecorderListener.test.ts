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

import { act, renderHook, waitFor } from "@testing-library/react-native";

import {
  createRecorderEvents,
  useRecorderListener,
} from "../useRecorderListener";

describe("createRecorderEvents", () => {
  beforeEach(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("calls each subscribed listener with the event's arguments", async () => {
    const events = createRecorderEvents();
    const first = jest.fn();
    const second = jest.fn();
    events.subscribe({ onStart: first });
    events.subscribe({ onStart: second });

    events.emitStart({ liveTranscription: true });

    expect(first).toHaveBeenCalledWith({ liveTranscription: true });
    expect(second).toHaveBeenCalledWith({ liveTranscription: true });
  });

  it("doesn't wait for async handlers to finish", () => {
    const events = createRecorderEvents();
    let connected = false;
    events.subscribe({
      onStart: async () => {
        await new Promise(() => undefined);
        connected = true;
      },
    });

    events.emitStart({});

    expect(connected).toBe(false);
  });

  it("keeps calling other listeners when one throws or rejects", async () => {
    const events = createRecorderEvents();
    const survivor = jest.fn();
    events.subscribe({
      onFinalize: () => {
        throw new Error("sync failure");
      },
    });
    events.subscribe({ onStart: () => Promise.reject(new Error("rejected")) });
    events.subscribe({ onFinalize: survivor, onStart: survivor });

    expect(() => events.emitStart({})).not.toThrow();
    expect(() => events.emitFinalize()).not.toThrow();

    expect(survivor).toHaveBeenCalledTimes(2);
    // The rejected onStart is logged once it settles.
    await waitFor(() => expect(console.error).toHaveBeenCalledTimes(2));
  });

  it("stops calling a listener once it unsubscribes", () => {
    const events = createRecorderEvents();
    const onDiscard = jest.fn();
    const unsubscribe = events.subscribe({ onDiscard });

    unsubscribe();
    events.emitDiscard();

    expect(onDiscard).not.toHaveBeenCalled();
  });

  it("calls onPause and onResume on each subscribed listener", () => {
    const events = createRecorderEvents();
    const listener = { onPause: jest.fn(), onResume: jest.fn() };
    events.subscribe(listener);

    events.emitPause();
    events.emitResume();

    expect(listener.onPause).toHaveBeenCalledTimes(1);
    expect(listener.onResume).toHaveBeenCalledTimes(1);
  });

  it("calls onPcmAudio with each chunk of audio", () => {
    const events = createRecorderEvents();
    const onPcmAudio = jest.fn();
    events.subscribe({ onPcmAudio });
    const pcm = new ArrayBuffer(4);

    events.emitPcmAudio(pcm);

    expect(onPcmAudio).toHaveBeenCalledWith(pcm);
  });
});

describe("useRecorderListener", () => {
  it("returns state the listener updates from recorder events", async () => {
    const events = createRecorderEvents();
    const { result } = renderHook(() =>
      useRecorderListener(events, 0, (setCount) => ({
        onStart: () => setCount((prev) => prev + 1),
      })),
    );

    expect(result.current).toBe(0);
    act(() => {
      events.emitStart({});
    });
    act(() => {
      events.emitStart({});
    });

    expect(result.current).toBe(2);
  });

  it("runs setup once, however many times the component renders", () => {
    const events = createRecorderEvents();
    const setup = jest.fn(() => ({}));
    const { rerender } = renderHook(() =>
      useRecorderListener(events, null, setup),
    );

    rerender({});
    rerender({});

    expect(setup).toHaveBeenCalledTimes(1);
  });

  it("discards and stops listening when the component unmounts", () => {
    const events = createRecorderEvents();
    const onDiscard = jest.fn();
    const onFinalize = jest.fn();
    const { unmount } = renderHook(() =>
      useRecorderListener(events, null, () => ({ onDiscard, onFinalize })),
    );

    unmount();
    events.emitFinalize();

    expect(onDiscard).toHaveBeenCalledTimes(1);
    expect(onFinalize).not.toHaveBeenCalled();
  });
});
