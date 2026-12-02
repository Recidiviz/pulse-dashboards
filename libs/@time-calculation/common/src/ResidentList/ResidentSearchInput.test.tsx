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

import { act, fireEvent, render, screen } from "@testing-library/react";

import { ResidentSearchInput } from "./ResidentSearchInput";

describe("ResidentSearchInput", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function type(text: string) {
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: text },
    });
  }

  it("does not search on mount", () => {
    const onSearch = vi.fn();
    render(
      <ResidentSearchInput label="Search residents" onSearch={onSearch} />,
    );

    act(() => {
      vi.runAllTimers();
    });

    expect(onSearch).not.toHaveBeenCalled();
  });

  it("searches once after a pause in typing", () => {
    const onSearch = vi.fn();
    render(
      <ResidentSearchInput label="Search residents" onSearch={onSearch} />,
    );

    type("Te");
    type("Test");
    act(() => {
      vi.runAllTimers();
    });

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledWith("Test");
  });

  it("does not search again when the trimmed text is unchanged", () => {
    const onSearch = vi.fn();
    render(
      <ResidentSearchInput label="Search residents" onSearch={onSearch} />,
    );

    type("Test");
    act(() => {
      vi.runAllTimers();
    });
    type("Test ");
    act(() => {
      vi.runAllTimers();
    });

    expect(onSearch).toHaveBeenCalledTimes(1);
  });
});
