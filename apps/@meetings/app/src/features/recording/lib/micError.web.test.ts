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

import { getMicError } from "./micError.web";

describe("getMicError (web)", () => {
  it.each([
    ["NotAllowedError", "permission-denied"],
    ["PermissionDeniedError", "permission-denied"],
    ["SecurityError", "permission-denied"],
    ["NotReadableError", "in-use"],
    ["TrackStartError", "in-use"],
    ["NotFoundError", "not-found"],
    ["DevicesNotFoundError", "not-found"],
    ["AbortError", "unknown"],
    ["OverconstrainedError", "unknown"],
  ])("maps %s to %s", (name, expected) => {
    expect(getMicError(new DOMException("mic failure", name)).type).toBe(
      expected,
    );
  });

  it("keeps the name and message for logging", () => {
    expect(
      getMicError(
        new DOMException("Permission denied by system", "NotAllowedError"),
      ),
    ).toEqual({
      type: "permission-denied",
      name: "NotAllowedError",
      message: "Permission denied by system",
    });
  });

  it("returns unknown for non-mic errors", () => {
    expect(getMicError(new Error("encoder failed")).type).toBe("unknown");
    expect(getMicError(undefined)).toEqual({
      type: "unknown",
      name: undefined,
      message: "undefined",
    });
  });
});
