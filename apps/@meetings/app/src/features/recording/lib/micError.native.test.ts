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

import { CodedError } from "expo";

import { getMicError } from "./micError.native";

describe("getMicError (native)", () => {
  it.each([
    ["PERMISSION_DENIED", "permission-denied"],
    ["ERROR", "in-use"],
    ["INITIALIZATION_FAILED", "in-use"],
    ["AUDIO_FOCUS_ERROR", "in-use"],
    ["START_FAILED", "in-use"],
    ["INVALID_CONFIG", "unknown"],
    ["FILE_CREATION_FAILED", "unknown"],
  ])("maps code %s to %s", (code, expected) => {
    expect(getMicError(new CodedError(code, "native failure")).type).toBe(
      expected,
    );
  });

  it("keeps the code and message for logging", () => {
    expect(
      getMicError(
        new CodedError("AUDIO_FOCUS_ERROR", "Failed to obtain audio focus"),
      ),
    ).toEqual({
      type: "in-use",
      code: "AUDIO_FOCUS_ERROR",
      message: "Failed to obtain audio focus",
    });
  });

  it("returns unknown for errors without a code", () => {
    expect(getMicError(new Error("setAudioModeAsync failed"))).toEqual({
      type: "unknown",
      code: undefined,
      message: "setAudioModeAsync failed",
    });
    expect(getMicError("not an error")).toMatchObject({
      type: "unknown",
      message: "not an error",
    });
  });
});
