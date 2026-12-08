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
  MAX_TURNS,
  STREAMING_CONNECT_TIMEOUT_MS,
  STREAMING_TERMINATE_TIMEOUT_MS,
} from "../../config";
import { openAssemblyAiStream, updateTurns } from "./assemblyaiSocket";
import { AssemblyAiStreamOptions, StreamingTurnEvent } from "./types";

class FakeWebSocket {
  static readonly OPEN = 1;
  static latest: FakeWebSocket;

  readyState = FakeWebSocket.OPEN;
  binaryType = "";
  sent: unknown[] = [];
  onmessage?: (event: { data: string }) => void;
  onerror?: () => void;
  onclose?: (event: { code: number }) => void;

  constructor(readonly url: string) {
    FakeWebSocket.latest = this;
  }

  send(data: unknown) {
    this.sent.push(data);
  }

  close = jest.fn(() => {
    this.readyState = 3;
  });

  receive(message: object) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
}

function turnEvent(
  overrides: Partial<StreamingTurnEvent> = {},
): StreamingTurnEvent {
  return {
    type: "Turn",
    turn_order: 0,
    transcript: "testing one",
    end_of_turn: false,
    turn_is_formatted: false,
    ...overrides,
  };
}

const originalWebSocket = global.WebSocket;

function options(
  overrides: Partial<AssemblyAiStreamOptions> = {},
): AssemblyAiStreamOptions {
  return {
    token: "temp-token",
    encoding: "pcm_s16le",
    sampleRate: 44100,
    onTurns: jest.fn(),
    onError: jest.fn(),
    ...overrides,
  };
}

async function openedStream(overrides: Partial<AssemblyAiStreamOptions> = {}) {
  const opening = openAssemblyAiStream(options(overrides));
  const socket = FakeWebSocket.latest;
  socket.receive({ type: "Begin" });
  return { stream: await opening, socket };
}

describe("openAssemblyAiStream", () => {
  beforeEach(() => {
    global.WebSocket = FakeWebSocket as unknown as typeof WebSocket;
  });

  afterEach(() => {
    global.WebSocket = originalWebSocket;
    jest.useRealTimers();
  });

  it("connects with the session settings and resolves once it begins", async () => {
    const { socket } = await openedStream();
    const url = new URL(socket.url);

    expect(url.origin + url.pathname).toBe(
      "wss://streaming.assemblyai.com/v3/ws",
    );
    expect(url.searchParams.get("token")).toBe("temp-token");
    expect(url.searchParams.get("encoding")).toBe("pcm_s16le");
    expect(url.searchParams.get("sample_rate")).toBe("44100");
    expect(url.searchParams.get("format_turns")).toBe("true");
    expect(socket.binaryType).toBe("arraybuffer");
  });

  it("leaves out the sample rate when none is given", async () => {
    const { socket } = await openedStream({
      encoding: "aac",
      sampleRate: undefined,
    });

    expect(new URL(socket.url).searchParams.has("sample_rate")).toBe(false);
  });

  it("calls onTurns with every turn so far as each one changes", async () => {
    const onTurns = jest.fn();
    const { socket } = await openedStream({ onTurns });

    socket.receive(turnEvent({ turn_order: 0, transcript: "Hello there." }));
    socket.receive(turnEvent({ turn_order: 1, transcript: "how are" }));

    expect(onTurns).toHaveBeenLastCalledWith([
      { id: "turn-0", text: "Hello there.", isFinal: false },
      { id: "turn-1", text: "how are", isFinal: false },
    ]);
  });

  it("rejects when the connection fails before the session begins", async () => {
    const onError = jest.fn();
    const opening = openAssemblyAiStream(options({ onError }));

    FakeWebSocket.latest.receive({ error: "Unauthorized" });

    await expect(opening).rejects.toThrow("Unauthorized");
    expect(onError).not.toHaveBeenCalled();
  });

  it("gives up and disconnects when the session never begins", async () => {
    jest.useFakeTimers();
    const opening = openAssemblyAiStream(options());
    const socket = FakeWebSocket.latest;

    jest.advanceTimersByTime(STREAMING_CONNECT_TIMEOUT_MS);

    await expect(opening).rejects.toThrow("took too long to begin");
    expect(socket.close).toHaveBeenCalled();
  });

  it("calls onError when the session closes abnormally after it began", async () => {
    const onError = jest.fn();
    const { socket } = await openedStream({ onError });

    socket.onclose?.({ code: 3005 });

    expect(onError).toHaveBeenCalled();
  });

  it("closes the socket with the normal closure code", async () => {
    const { stream, socket } = await openedStream();

    const closing = stream.close();
    socket.receive({ type: "Termination" });
    await closing;

    expect(socket.close).toHaveBeenCalledWith(1000);
  });

  it("sends audio only while the socket is open", async () => {
    const { stream, socket } = await openedStream();
    const audio = new ArrayBuffer(4);

    stream.sendAudio(audio);
    socket.readyState = 3;
    stream.sendAudio(audio);

    expect(socket.sent).toEqual([audio]);
  });

  it("asks AssemblyAI to terminate and waits for it before disconnecting", async () => {
    const { stream, socket } = await openedStream();

    const closing = stream.close();
    expect(socket.sent).toEqual([JSON.stringify({ type: "Terminate" })]);
    expect(socket.close).not.toHaveBeenCalled();

    socket.receive({ type: "Termination" });
    await closing;

    expect(socket.close).toHaveBeenCalled();
  });

  it("disconnects anyway when AssemblyAI never confirms termination", async () => {
    jest.useFakeTimers();
    const { stream, socket } = await openedStream();

    const closing = stream.close();
    jest.advanceTimersByTime(STREAMING_TERMINATE_TIMEOUT_MS);
    await closing;

    expect(socket.close).toHaveBeenCalled();
  });
});

describe("updateTurns", () => {
  it("adds a new partial turn", () => {
    expect(updateTurns([], turnEvent())).toEqual([
      { id: "turn-0", text: "testing one", isFinal: false },
    ]);
  });

  it("ignores a new turn with no words yet", () => {
    expect(updateTurns([], turnEvent({ transcript: "" }))).toEqual([]);
  });

  it("replaces a turn's text as it grows and finalizes it once formatted", () => {
    let turns = updateTurns([], turnEvent());
    turns = updateTurns(
      turns,
      turnEvent({ transcript: "testing one two", end_of_turn: true }),
    );
    expect(turns).toEqual([
      { id: "turn-0", text: "testing one two", isFinal: false },
    ]);

    turns = updateTurns(
      turns,
      turnEvent({
        transcript: "Testing one, two.",
        end_of_turn: true,
        turn_is_formatted: true,
      }),
    );
    expect(turns).toEqual([
      { id: "turn-0", text: "Testing one, two.", isFinal: true },
    ]);
  });

  it("keeps a final turn when a stale message for it arrives", () => {
    const turns = [{ id: "turn-0", text: "Testing one, two.", isFinal: true }];

    expect(updateTurns(turns, turnEvent())).toBe(turns);
  });

  it("appends later turns after earlier ones", () => {
    const turns = updateTurns(
      [{ id: "turn-0", text: "Testing one, two.", isFinal: true }],
      turnEvent({ turn_order: 1, transcript: "can you hear me" }),
    );

    expect(turns.map((t) => t.id)).toEqual(["turn-0", "turn-1"]);
  });

  it("keeps only the most recent turns", () => {
    let turns = updateTurns([], turnEvent());
    for (let i = 1; i <= MAX_TURNS; i++) {
      turns = updateTurns(turns, turnEvent({ turn_order: i }));
    }

    expect(turns).toHaveLength(MAX_TURNS);
    expect(turns[0].id).toBe("turn-1");
  });
});
