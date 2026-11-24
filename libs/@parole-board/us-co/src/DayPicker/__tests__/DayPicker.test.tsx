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
import { axe } from "jest-axe";
import { useState } from "react";

import type { CalendarMonthRef, CalendarWeekday } from "~@parole-board/common";

import { isAllowedDay } from "../../model/isAllowedDay";
import { DayPicker, type DayPickerProps } from "../DayPicker";

const SEPTEMBER_2026: CalendarMonthRef = { year: 2026, month: 9 };

const MONDAY_TO_FRIDAY: CalendarWeekday[] = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
];

const weekendsDisabled = (date: string) =>
  !isAllowedDay(date, MONDAY_TO_FRIDAY);

function ControlledDayPicker({
  initial = null,
  onChange,
  ...props
}: Partial<DayPickerProps> & { initial?: string | null }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <button type="button">Before</button>
      <DayPicker
        month={SEPTEMBER_2026}
        legend="Day"
        {...props}
        value={value}
        onChange={(date) => {
          setValue(date);
          onChange?.(date);
        }}
      />
    </>
  );
}

describe("DayPicker", () => {
  it.each([
    [{ year: 2026, month: 9 }, 30, "Wednesday, September 30"],
    [{ year: 2027, month: 2 }, 28, "Sunday, February 28"],
    [{ year: 2028, month: 2 }, 29, "Tuesday, February 29"],
  ])("shows one tile per day of %o", (month, count, lastName) => {
    render(<ControlledDayPicker month={month} />);

    const days = screen.getAllByRole("radio");
    expect(days).toHaveLength(count);
    expect(days.at(-1)).toHaveAccessibleName(lastName);
  });

  it("names each tile with the weekday, month and day while showing only the number", () => {
    render(<ControlledDayPicker />);

    const day = screen.getByRole("radio", { name: "Monday, September 14" });
    expect(day).toHaveAttribute("value", "2026-09-14");
    expect(screen.getByText("14")).toBeVisible();
    expect(screen.getByRole("radiogroup", { name: "Day" })).toBeInTheDocument();
  });

  it("names every tile with its own weekday", () => {
    render(<ControlledDayPicker />);

    for (const name of [
      "Tuesday, September 1",
      "Wednesday, September 2",
      "Thursday, September 3",
      "Friday, September 4",
      "Saturday, September 5",
      "Sunday, September 6",
      "Monday, September 7",
    ]) {
      expect(screen.getByRole("radio", { name })).toBeInTheDocument();
    }
  });

  it("shows the weekday headers Sunday to Saturday, hidden from screen readers", () => {
    render(<ControlledDayPicker />);

    const headers = screen.getByText("Sun").parentElement;
    expect(headers).toHaveAttribute("aria-hidden", "true");
    expect(
      Array.from(headers?.children ?? [], (header) => header.textContent),
    ).toEqual(["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]);
    expect(screen.queryByRole("columnheader")).not.toBeInTheDocument();
  });

  it.each([
    [{ year: 2026, month: 7 }, "Wednesday, July 1", "4"],
    [{ year: 2026, month: 9 }, "Tuesday, September 1", "3"],
    [{ year: 2026, month: 11 }, "Sunday, November 1", "1"],
  ])(
    "puts the 1st of %o under its weekday's header",
    (month, firstName, column) => {
      render(<ControlledDayPicker month={month} />);

      const first = screen
        .getByRole("radio", { name: firstName })
        .closest(".ds-radio");
      expect(first).toHaveStyle({ gridColumnStart: column });
      // The headers start on Sunday, so column 4 is "Wed".
      const headers = screen.getByText("Sun").parentElement?.children;
      expect(headers?.[Number(column) - 1]).toHaveTextContent(
        firstName.slice(0, 3),
      );
    },
  );

  it("names the group with a visible label when labelledBy is set", () => {
    render(
      <>
        <span id="day-label">Day of the hearing</span>
        <ControlledDayPicker labelledBy="day-label" />
      </>,
    );

    expect(
      screen.getByRole("radiogroup", { name: "Day of the hearing" }),
    ).toBeInTheDocument();
  });

  it("checks the day in value and reports a new choice as YYYY-MM-DD", async () => {
    const onChange = vi.fn();
    render(<ControlledDayPicker initial="2026-09-16" onChange={onChange} />);

    expect(
      screen.getByRole("radio", { name: "Wednesday, September 16" }),
    ).toBeChecked();

    await userEvent.click(
      screen.getByRole("radio", { name: "Friday, September 4" }),
    );

    expect(onChange).toHaveBeenCalledWith("2026-09-04");
    expect(
      screen.getByRole("radio", { name: "Friday, September 4" }),
    ).toBeChecked();
    expect(
      screen.getByRole("radio", { name: "Wednesday, September 16" }),
    ).not.toBeChecked();
  });

  it("checks nothing when value is null", () => {
    render(<ControlledDayPicker />);

    for (const day of screen.getAllByRole("radio")) {
      expect(day).not.toBeChecked();
    }
  });

  it("disables the days isDisabled rejects and only those", async () => {
    const onChange = vi.fn();
    render(
      <ControlledDayPicker isDisabled={weekendsDisabled} onChange={onChange} />,
    );

    // September 2026 has 4 Saturdays and 4 Sundays.
    const disabled = screen
      .getAllByRole("radio")
      .filter((day) => (day as HTMLInputElement).disabled);
    expect(disabled.map((day) => day.getAttribute("value"))).toEqual([
      "2026-09-05",
      "2026-09-06",
      "2026-09-12",
      "2026-09-13",
      "2026-09-19",
      "2026-09-20",
      "2026-09-26",
      "2026-09-27",
    ]);

    await userEvent.click(
      screen.getByRole("radio", { name: "Saturday, September 12" }),
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  it("disables every day when disabled is set", () => {
    render(<ControlledDayPicker initial="2026-09-16" disabled />);

    for (const day of screen.getAllByRole("radio")) {
      expect(day).toBeDisabled();
    }
    expect(
      screen.getByRole("radio", { name: "Wednesday, September 16" }),
    ).toBeChecked();
  });

  it("tabs to the chosen day and moves with the arrow keys, skipping disabled days", async () => {
    const onChange = vi.fn();
    render(
      <ControlledDayPicker
        initial="2026-09-11"
        isDisabled={weekendsDisabled}
        onChange={onChange}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Before" }));
    await userEvent.tab();
    expect(
      screen.getByRole("radio", { name: "Friday, September 11" }),
    ).toHaveFocus();

    // Friday the 11th to Monday the 14th, past the weekend.
    await userEvent.keyboard("{ArrowRight}");
    const monday = screen.getByRole("radio", { name: "Monday, September 14" });
    expect(monday).toHaveFocus();
    expect(monday).toBeChecked();
    expect(onChange).toHaveBeenLastCalledWith("2026-09-14");

    await userEvent.keyboard("{ArrowLeft}");
    expect(
      screen.getByRole("radio", { name: "Friday, September 11" }),
    ).toBeChecked();
  });

  it("has no axe violations", async () => {
    const { container } = render(
      <ControlledDayPicker
        initial="2026-09-14"
        isDisabled={weekendsDisabled}
      />,
    );

    expect(await axe(container)).toHaveNoViolations();
  });
});
