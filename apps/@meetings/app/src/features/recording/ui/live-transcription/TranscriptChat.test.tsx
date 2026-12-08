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

import { render, screen } from "@testing-library/react-native";

import { TranscriptChat } from "./TranscriptChat";

describe("TranscriptChat", () => {
  it("prompts the user to start recording when idle", () => {
    render(<TranscriptChat turns={[]} status="idle" />);

    expect(screen.getByText("Off")).toBeTruthy();
    expect(
      screen.getByText(
        "Start a test recording and what you say will show up here.",
      ),
    ).toBeTruthy();
  });

  it("shows each turn, with a placeholder for one still transcribing", () => {
    render(
      <TranscriptChat
        status="listening"
        turns={[
          { id: "turn-0", text: "Testing one, two.", isFinal: true },
          { id: "chunk-1", text: "", isFinal: false },
        ]}
      />,
    );

    expect(screen.getByText("Listening")).toBeTruthy();
    expect(screen.getByText("Testing one, two.")).toBeTruthy();
    expect(screen.getByText("…")).toBeTruthy();
  });

  it("explains that playback still works when transcription fails", () => {
    render(<TranscriptChat turns={[]} status="error" />);

    expect(screen.getByText("Unavailable")).toBeTruthy();
    expect(
      screen.getByText(/Live transcription isn't working right now/),
    ).toBeTruthy();
  });
});
