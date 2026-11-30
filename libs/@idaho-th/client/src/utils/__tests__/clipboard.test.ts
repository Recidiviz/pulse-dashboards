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

import { afterEach, describe, expect, it, vi } from "vitest";

import { copyToClipboard } from "../clipboard";

const toastMock = vi.hoisted(() => {
  const fn = vi.fn() as ReturnType<typeof vi.fn> & {
    error: ReturnType<typeof vi.fn>;
  };
  fn.error = vi.fn();
  return fn;
});

vi.mock("react-hot-toast", () => ({ default: toastMock }));

describe("copyToClipboard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    toastMock.error.mockClear();
  });

  it("writes the text to the clipboard and resolves true", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });

    const result = await copyToClipboard("12345");

    expect(writeText).toHaveBeenCalledWith("12345");
    expect(result).toBe(true);
    expect(toastMock.error).not.toHaveBeenCalled();
  });

  it("shows a failure toast and resolves false when the clipboard write rejects", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("denied"));
    vi.stubGlobal("navigator", { clipboard: { writeText } });

    const result = await copyToClipboard("12345");

    expect(result).toBe(false);
    expect(toastMock.error).toHaveBeenCalledWith(
      "Failed to copy to clipboard.",
    );
  });
});
