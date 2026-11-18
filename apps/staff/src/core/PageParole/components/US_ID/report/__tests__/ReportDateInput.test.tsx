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

import { ReportDateInput } from "../ReportDateInput";

describe("ReportDateInput", () => {
  // The picker opens on the current month when no date is picked.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 10, 10));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows Enter Date until a day is picked, then saves the day as YYYY-MM-DD", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ReportDateInput value={null} onChange={onChange} label="Date" />);

    await user.click(screen.getByRole("button", { name: "Enter Date" }));
    await user.click(screen.getByLabelText(/Choose .*November 18.*, 2026/));

    expect(onChange).toHaveBeenCalledWith("2026-11-18");
  });

  it("shows the picked date as MM/DD/YYYY, and clears it to null", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ReportDateInput value="2025-02-18" onChange={onChange} label="Date" />,
    );

    expect(
      screen.getByRole("button", { name: "Date: 02/18/2025" }),
    ).toHaveTextContent("02/18/2025");
    await user.click(screen.getByRole("button", { name: "Clear Date" }));

    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("has no clear button while disabled", () => {
    render(
      <ReportDateInput
        value="2025-02-18"
        onChange={vi.fn()}
        label="Date"
        disabled
      />,
    );

    expect(
      screen.queryByRole("button", { name: "Clear Date" }),
    ).not.toBeInTheDocument();
  });

  it("shows the picked date in the format it's given", () => {
    render(
      <ReportDateInput
        value="2022-11-17"
        onChange={vi.fn()}
        label="Sentencing Date"
        dateFormat="MMMM d, yyyy"
      />,
    );

    expect(
      screen.getByRole("button", {
        name: "Sentencing Date: November 17, 2022",
      }),
    ).toHaveTextContent("November 17, 2022");
  });
});
