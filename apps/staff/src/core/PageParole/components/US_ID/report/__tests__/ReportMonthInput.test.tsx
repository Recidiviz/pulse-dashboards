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

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ReportMonthInput } from "../ReportMonthInput";

describe("ReportMonthInput", () => {
  // The picker opens on the current year when no month is picked.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 10, 10));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows Enter Date until a month is picked, then saves the month as YYYY-MM", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ReportMonthInput value={null} onChange={onChange} label="Date" />);

    await user.click(screen.getByRole("button", { name: "Enter Date" }));
    await user.click(screen.getByText("Mar"));

    expect(onChange).toHaveBeenCalledWith("2026-03");
  });

  it("offers no month after maxDate's", async () => {
    const user = userEvent.setup();
    render(
      <ReportMonthInput
        value={null}
        onChange={vi.fn()}
        label="Date"
        maxDate={new Date(2026, 10, 10)}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Enter Date" }));

    expect(screen.getByText("Nov")).toHaveAttribute("aria-disabled", "false");
    expect(screen.getByText("Dec")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Next year" })).toBeDisabled();
  });

  it("shows the picked month, with no button to clear it", () => {
    render(
      <ReportMonthInput value="2015-03" onChange={vi.fn()} label="Date" />,
    );

    expect(
      screen.getByRole("button", { name: "Date: Mar 2015" }),
    ).toHaveTextContent("Mar 2015");
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });
});
