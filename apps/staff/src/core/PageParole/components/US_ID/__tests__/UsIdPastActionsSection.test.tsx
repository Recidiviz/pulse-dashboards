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

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { PastActionsInput } from "~datatypes";

import { resolvePastActions } from "../../../../../ParoleStore/report/pastActions";
import { UsIdPastActionsSection } from "../UsIdPastActionsSection";

const phiValue = <T,>(value: T) => ({
  value,
  updatedBy: "phi@us_id.gov",
  updatedAt: new Date("2026-11-12T15:00:00Z"),
});

const DEFAULT_INPUT: PastActionsInput = {
  fields: {},
  rows: {
    phi_1234567891011_a1b2c3d4: {
      source: "PHI",
      fields: {
        date: phiValue("2012-03"),
        notes: phiValue("test note #1"),
      },
    },
    phi_1234567891012_e5f6a7b8: {
      source: "PHI",
      fields: {
        notes: phiValue("no date row test"),
      },
    },
    phi_1234567891013_abcd1234: {
      source: "PHI",
      fields: {
        date: phiValue("2023-04"),
      },
    },
  },
};

function renderSection({
  mode = "EDIT",
  input,
}: {
  mode?: "EDIT" | "READ";
  input?: PastActionsInput;
}) {
  const onSave = vi.fn().mockResolvedValue(undefined);
  const onRemove = vi.fn(() => ({
    done: Promise.resolve(),
    undo: vi.fn().mockResolvedValue(undefined),
  }));
  render(
    <UsIdPastActionsSection
      mode={mode}
      pastActions={resolvePastActions(input)}
      onSave={onSave}
      onRemove={onRemove}
    />,
  );
  return { onSave, onRemove };
}

// The text of each body row's cells, without the edit and remove buttons.
const tableRows = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole("cell")
        .map((cell) => cell.textContent)
        .filter(Boolean),
    );

describe("UsIdPastActionsSection", () => {
  it("shows an empty table", () => {
    renderSection({});

    expect(screen.getByText("Past Actions")).toBeInTheDocument();
    expect(screen.getByText("No past actions recorded")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add" })).toBeInTheDocument();
  });

  it("shows the past action rows", () => {
    renderSection({ input: DEFAULT_INPUT });

    expect(
      screen.getAllByRole("button", { name: "Edit Past Action" }),
    ).toHaveLength(3);
    expect(
      screen.getAllByRole("button", { name: "Remove Past Action" }),
    ).toHaveLength(3);

    expect(tableRows()).toEqual([
      ["Mar 2012", "test note #1"],
      ["Apr 2023", "----"],
      ["----", "no date row test"],
    ]);
  });

  it("calls the action's text Action", () => {
    renderSection({ input: DEFAULT_INPUT });

    expect(
      screen.getByRole("columnheader", { name: "Action" }),
    ).toBeInTheDocument();
  });

  it("adds an action via the modal & saves the values", async () => {
    const user = userEvent.setup();
    const { onSave } = renderSection({});

    await user.click(screen.getByRole("button", { name: "Add" }));
    const dialog = screen.getByRole("dialog", { name: "Add Past Action" });
    expect(
      within(dialog).getAllByRole("button", { name: /^Enter Date/ }),
    ).toHaveLength(1);
    await user.type(
      within(dialog).getByRole("textbox", { name: "Action" }),
      "Test Notes",
    );
    await user.click(within(dialog).getByRole("button", { name: "Add" }));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(expect.stringMatching(/^phi_\d{13}_/), {
      notes: "Test Notes",
    });
  });

  it("offers no month after the current one", async () => {
    const user = userEvent.setup();
    renderSection({});

    await user.click(screen.getByRole("button", { name: "Add" }));
    const dialog = screen.getByRole("dialog", { name: "Add Past Action" });
    await user.click(
      within(dialog).getByRole("button", { name: "Enter Date" }),
    );

    expect(screen.getByRole("button", { name: "Next year" })).toBeDisabled();
  });

  it("can edit rows with a new value", async () => {
    const user = userEvent.setup();
    const { onSave } = renderSection({ input: DEFAULT_INPUT });

    await user.click(
      screen.getAllByRole("button", { name: "Edit Past Action" })[0],
    );

    const dialog = screen.getByRole("dialog", { name: "Edit Past Action" });
    const input = within(dialog).getByRole("textbox", { name: "Action" });
    await user.clear(input);
    await user.type(input, "Test Notes");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(expect.stringMatching(/^phi_\d{13}_/), {
      notes: "Test Notes",
    });
  });

  it("can delete rows", async () => {
    const user = userEvent.setup();
    const { onRemove } = renderSection({ input: DEFAULT_INPUT });

    await user.click(
      screen.getAllByRole("button", { name: "Remove Past Action" })[0],
    );

    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledWith(
      expect.objectContaining({ id: "phi_1234567891011_a1b2c3d4" }),
    );
  });

  // read mode
  it("does not present edit controls when in read mode", () => {
    renderSection({ mode: "READ", input: DEFAULT_INPUT });

    expect(
      screen.queryByRole("button", { name: "Add" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Edit Past Action" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Remove Past Action" }),
    ).not.toBeInTheDocument();
  });
});
