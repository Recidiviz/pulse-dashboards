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

import { renderHook } from "@testing-library/react-native";

import type { RecorderState } from "../recorderStates";
import { useRecordingControls } from "../useRecordingControls";

let mockRecording = {
  state: "idle" as RecorderState,
  pausable: false,
  resumable: false,
  durationReached: false,
};
let mockIsClosing = false;

jest.mock("../RecordingProvider", () => ({
  useAudioRecording: () => mockRecording,
}));

jest.mock("../activeMeetingStore", () => ({
  useActiveMeetingStore: () => ({ isClosing: mockIsClosing }),
}));

function render(state: RecorderState, overrides = {}) {
  mockRecording = {
    state,
    pausable: state === "recording",
    resumable: state === "paused",
    durationReached: false,
    ...overrides,
  };
  return renderHook(() => useRecordingControls()).result.current;
}

describe("useRecordingControls", () => {
  beforeEach(() => {
    mockIsClosing = false;
  });

  it("offers Pause and Stop while recording", () => {
    expect(render("recording")).toEqual({
      statusMessage: "Recording in progress",
      stopLabel: "Stop",
      showResume: false,
      resumeDisabled: true,
    });
  });

  it("offers an enabled Resume while paused", () => {
    expect(render("paused")).toEqual({
      statusMessage: "Recording paused",
      stopLabel: "Stop",
      showResume: true,
      resumeDisabled: false,
    });
  });

  it("offers a disabled Resume and Save Meeting after a recoverable error", () => {
    expect(render("recoverable_error")).toEqual({
      statusMessage: "Recording stopped",
      stopLabel: "Save Meeting",
      showResume: true,
      resumeDisabled: true,
    });
  });

  it("disables Resume once the duration limit is reached", () => {
    expect(render("paused", { durationReached: true }).resumeDisabled).toBe(
      true,
    );
  });

  it("disables Resume while the meeting is closing", () => {
    mockIsClosing = true;

    expect(render("paused").resumeDisabled).toBe(true);
  });
});
