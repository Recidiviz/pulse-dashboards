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

import { fireEvent, render, screen, within } from "@testing-library/react";

import { calculationHistoryFixture } from "../fixtures";
import { CalculationHistorySection } from "./CalculationHistorySection";

function renderOpen(history = calculationHistoryFixture) {
  render(<CalculationHistorySection history={history} />);
  fireEvent.click(
    screen.getByRole("button", { name: /Recalculation history/ }),
  );
}

function entries() {
  return within(
    screen.getByRole("list", { name: "Recalculation history entries" }),
  ).getAllByRole("listitem");
}

function chip(name: string) {
  return within(
    screen.getByRole("group", { name: "Show entries of one kind" }),
  ).getByRole("button", { name });
}

describe("CalculationHistorySection", () => {
  it("stays folded until opened, and then lists every entry newest first", () => {
    render(<CalculationHistorySection history={calculationHistoryFixture} />);

    const toggle = screen.getByRole("button", {
      name: "Recalculation history 3 events",
    });
    expect(toggle).toHaveTextContent("Recalculation history 3 events");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("list")).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const rows = entries();
    expect(rows).toHaveLength(3);
    const first = within(rows[0]);
    expect(first.getByText("10/21/2026")).toBeInTheDocument();
    expect(first.getByText("Eligibility")).toBeInTheDocument();
    expect(
      first.getByText("Mandatory literacy met 10/21/2026"),
    ).toBeInTheDocument();
    expect(
      first.getByText("CSBD: Not eligible → 03/10/2030"),
    ).toBeInTheDocument();
    expect(first.getByText("Automatic")).toBeInTheDocument();
    const second = within(rows[1]);
    expect(second.getByText("C. Fixture")).toBeInTheDocument();
    expect(
      second.getByText("ERCD: 06/15/2030 → 05/26/2030 (−20 days)"),
    ).toBeInTheDocument();
  });

  it("offers a chip per kind the resident has, and narrows the list to one", () => {
    renderOpen();

    expect(chip("All")).toHaveAttribute("aria-pressed", "true");
    expect(chip("Eligibility")).toBeInTheDocument();
    expect(chip("Credits")).toBeInTheDocument();
    expect(chip("Sentence")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Discipline" })).toBeNull();

    fireEvent.click(chip("Credits"));
    expect(entries()).toHaveLength(1);
    expect(
      screen.getByText("20 days restored · ticket 26-000100"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Recalculation history 1 of 3 events",
      }),
    ).toBeInTheDocument();

    fireEvent.click(chip("All"));
    expect(entries()).toHaveLength(3);
  });

  it("narrows the list to the dates between From and To, and clears every filter at once", () => {
    renderOpen();

    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();

    // A From date before every entry keeps all three, but it is still a filter.
    fireEvent.change(screen.getByLabelText("From"), {
      target: { value: "2026-01-01" },
    });
    expect(entries()).toHaveLength(3);
    expect(
      screen.getByRole("button", {
        name: "Recalculation history 3 of 3 events",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Clear filters" }),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("From"), {
      target: { value: "2026-10-01" },
    });
    expect(entries()).toHaveLength(2);

    fireEvent.change(screen.getByLabelText("To"), {
      target: { value: "2026-10-01" },
    });
    expect(entries()).toHaveLength(1);
    expect(screen.getByText("10/01/2026")).toBeInTheDocument();

    fireEvent.click(chip("Sentence"));
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    expect(
      screen.getByText("No entries match these filters."),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(entries()).toHaveLength(3);
    expect(screen.getByLabelText("From")).toHaveValue("");
    expect(chip("All")).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
  });

  it("says when the resident has no history, with no filters", () => {
    renderOpen([]);

    expect(
      screen.getByRole("button", { name: "Recalculation history 0 events" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("No recalculation history yet."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
  });
});
