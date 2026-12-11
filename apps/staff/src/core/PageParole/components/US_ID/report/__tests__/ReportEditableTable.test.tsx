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

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import toast from "react-hot-toast";

import { ParoleBoardReportMode } from "../../../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import { ResolvedRow } from "../../../../../../ParoleStore/report/resolveSection";
import {
  FOOD_HANDLING_ID,
  FORKLIFT_ID,
  GONE_ID,
  newTraining,
  resolveTrainings,
  trainingColumns,
  TrainingFields,
  trainingsInput,
} from "../__fixtures__/trainings";
import { ReportEditableTable } from "../ReportEditableTable";
import { ReportRowValues } from "../reportRowValues";
import { Removal } from "../useRemoveWithUndo";

vi.mock("react-hot-toast", () => ({
  default: Object.assign(vi.fn(), { dismiss: vi.fn(), error: vi.fn() }),
}));

vi.mock("../../../../../../hooks/useIsMobile", () => ({
  default: () => ({ isMobile: false }),
}));

type Row = ResolvedRow<TrainingFields>;

const ROWS = resolveTrainings(trainingsInput);

function renderTable({
  mode = "EDIT",
  rows = ROWS,
  isMissing,
}: {
  mode?: ParoleBoardReportMode;
  rows?: ReadonlyArray<Row>;
  isMissing?: (field: keyof TrainingFields, rowId: string) => boolean;
} = {}) {
  const onSave =
    vi.fn<
      (
        row: Row,
        changes: Partial<ReportRowValues<TrainingFields>>,
      ) => Promise<void>
    >();
  onSave.mockResolvedValue(undefined);
  const onRevert =
    vi.fn<(row: Row, field: keyof TrainingFields) => Promise<void>>();
  onRevert.mockResolvedValue(undefined);
  const onRemove = vi.fn<(row: Row) => Removal>();
  onRemove.mockImplementation(() => ({
    done: Promise.resolve(),
    undo: vi.fn().mockResolvedValue(undefined),
  }));

  const table = (tableRows: ReadonlyArray<Row>) => (
    <ReportEditableTable
      mode={mode}
      rows={tableRows}
      columns={trainingColumns}
      itemName="Training"
      emptyState="No trainings on record in Atlas"
      addLabel="Add Training"
      newRow={newTraining}
      onSave={onSave}
      onRevert={onRevert}
      onRemove={onRemove}
      isMissing={isMissing}
    />
  );
  const { rerender } = render(table(rows));
  // Stands in for the report listener sending the section's rows again.
  const sendRows = (next: ReadonlyArray<Row>) => rerender(table(next));
  return { onSave, onRevert, onRemove, sendRows };
}

const rowFor = (name: string) =>
  screen.getByDisplayValue(name).closest("tr") as HTMLElement;

describe("ReportEditableTable", () => {
  beforeEach(() => {
    vi.mocked(toast).mockClear();
  });

  it("shows each row's controls in edit mode", () => {
    renderTable();

    expect(
      screen.getAllByRole("columnheader").map((header) => header.textContent),
    ).toEqual(["Date", "Training", "Status", "Required", ""]);
    const forklift = rowFor("Forklift Safety");
    expect(
      within(forklift).getByRole("button", { name: "Date: 03/09/2026" }),
    ).toBeInTheDocument();
    expect(
      within(forklift).getByRole("button", { name: "Status: Finished" }),
    ).toBeInTheDocument();
    expect(
      within(forklift).getByRole("checkbox", { name: "Required" }),
    ).toBeChecked();
    expect(
      screen.getAllByRole("button", { name: "Remove Training" }),
    ).toHaveLength(3);
  });

  it("marks values the PHI changed on rows from Atlas only", () => {
    renderTable();

    expect(
      within(rowFor("Forklift Safety")).getByText("Edited"),
    ).toBeInTheDocument();
    // Every value on a row the PHI added is theirs, so none is an edit.
    expect(
      within(rowFor("Resume Writing")).queryByText("Edited"),
    ).not.toBeInTheDocument();
  });

  it("saves a change with the row it belongs to", async () => {
    const user = userEvent.setup();
    const { onSave } = renderTable();

    await user.click(
      within(rowFor("Food Handling")).getByRole("checkbox", {
        name: "Required",
      }),
    );

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ id: FOOD_HANDLING_ID, status: "IN_ATLAS" }),
      { required: true },
    );
  });

  it("reverts a field on its row", async () => {
    const user = userEvent.setup();
    const { onRevert } = renderTable();

    await user.click(
      within(rowFor("Forklift Safety")).getByRole("button", {
        name: "Revert to Atlas version",
      }),
    );

    expect(onRevert).toHaveBeenCalledWith(
      expect.objectContaining({ id: FORKLIFT_ID }),
      "date",
    );
  });

  it("shows a row that dropped out of Atlas as text, under its saved label", () => {
    renderTable();

    const note = screen
      .getByText("No longer in Atlas. Your entries are saved.")
      .closest("tr") as HTMLElement;
    expect(within(note).getByText("Welding I")).toBeInTheDocument();
    const values = note.previousElementSibling as HTMLElement;
    expect(within(values).getByText("08/14/2025")).toBeInTheDocument();
    expect(within(values).queryByRole("button")).not.toBeInTheDocument();
  });

  it("removes a row that dropped out of Atlas from its note", async () => {
    const user = userEvent.setup();
    const { onRemove } = renderTable();

    await user.click(screen.getByRole("button", { name: "Remove Welding I" }));

    expect(onRemove).toHaveBeenCalledWith(
      expect.objectContaining({ id: GONE_ID, status: "NO_LONGER_IN_ATLAS" }),
    );
  });

  describe("removing a row", () => {
    it("removes it right away and offers Undo", async () => {
      const user = userEvent.setup();
      const { onRemove } = renderTable();

      await user.click(
        within(rowFor("Food Handling")).getByRole("button", {
          name: "Remove Training",
        }),
      );

      expect(onRemove).toHaveBeenCalledWith(
        expect.objectContaining({ id: FOOD_HANDLING_ID }),
      );
      expect(toast).toHaveBeenCalled();
    });

    it("first saves text still waiting on a pause in typing", async () => {
      const { onSave, onRemove } = renderTable();

      const box = screen.getByDisplayValue("Food Handling");
      fireEvent.focus(box);
      fireEvent.change(box, { target: { value: "Food Handling II" } });
      await act(async () =>
        fireEvent.click(
          within(box.closest("tr") as HTMLElement).getByRole("button", {
            name: "Remove Training",
          }),
        ),
      );

      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ id: FOOD_HANDLING_ID }),
        { name: "Food Handling II" },
      );
      expect(onSave.mock.invocationCallOrder[0]).toBeLessThan(
        onRemove.mock.invocationCallOrder[0],
      );
    });

    it("keeps the row when that text doesn't save", async () => {
      const { onSave, onRemove } = renderTable();
      onSave.mockRejectedValue(new Error("offline"));

      const box = screen.getByDisplayValue("Food Handling");
      fireEvent.focus(box);
      fireEvent.change(box, { target: { value: "Food Handling II" } });
      await act(async () =>
        fireEvent.click(
          within(box.closest("tr") as HTMLElement).getByRole("button", {
            name: "Remove Training",
          }),
        ),
      );

      expect(onRemove).not.toHaveBeenCalled();
    });

    it("waits for a save still in flight before removing the row", async () => {
      const user = userEvent.setup();
      const { onSave, onRemove } = renderTable();
      let finishSave = () => undefined as void;
      onSave.mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            finishSave = resolve;
          }),
      );

      const row = rowFor("Food Handling");
      await user.click(within(row).getByRole("checkbox", { name: "Required" }));
      await user.click(
        within(row).getByRole("button", { name: "Remove Training" }),
      );
      expect(onRemove).not.toHaveBeenCalled();

      await act(async () => finishSave());

      expect(onRemove).toHaveBeenCalledWith(
        expect.objectContaining({ id: FOOD_HANDLING_ID }),
      );
    });
  });

  describe("adding a row", () => {
    it("opens a blank row with focus in it, and saves nothing yet", async () => {
      const user = userEvent.setup();
      const { onSave } = renderTable();

      await user.click(screen.getByRole("button", { name: "Add Training" }));

      expect(
        screen.getAllByRole("button", { name: "Enter Date" }),
      ).toHaveLength(2);
      expect(document.activeElement).toBe(
        screen.getAllByRole("button", { name: "Enter Date" })[1],
      );
      expect(onSave).not.toHaveBeenCalled();
    });

    it("creates the row with its first value, and shows it once when it comes back", async () => {
      const user = userEvent.setup();
      const { onSave, sendRows } = renderTable();

      await user.click(screen.getByRole("button", { name: "Add Training" }));
      const checkboxes = screen.getAllByRole("checkbox", { name: "Required" });
      await user.click(checkboxes[checkboxes.length - 1]);

      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ status: "ADDED_BY_PHI" }),
        { required: true },
      );
      const added = onSave.mock.calls[0][0];
      await act(async () =>
        sendRows([
          ...ROWS,
          {
            ...added,
            fields: {
              ...added.fields,
              required: {
                ...added.fields.required,
                value: true,
                source: "PHI",
              },
            },
          },
        ]),
      );

      expect(
        screen.getAllByRole("button", { name: "Remove Training" }),
      ).toHaveLength(4);
    });

    it("closes a blank row whose only save failed, without removing anything", async () => {
      const user = userEvent.setup();
      const { onSave, onRemove } = renderTable();
      onSave.mockRejectedValueOnce(new Error("offline"));

      await user.click(screen.getByRole("button", { name: "Add Training" }));
      const checkboxes = screen.getAllByRole("checkbox", { name: "Required" });
      await user.click(checkboxes[checkboxes.length - 1]);
      const removeButtons = screen.getAllByRole("button", {
        name: "Remove Training",
      });
      await user.click(removeButtons[removeButtons.length - 1]);

      expect(
        screen.getAllByRole("button", { name: "Remove Training" }),
      ).toHaveLength(3);
      expect(onRemove).not.toHaveBeenCalled();
      expect(toast).not.toHaveBeenCalled();
    });

    it("closes a blank row without removing anything", async () => {
      const user = userEvent.setup();
      const { onRemove } = renderTable();

      await user.click(screen.getByRole("button", { name: "Add Training" }));
      const removeButtons = screen.getAllByRole("button", {
        name: "Remove Training",
      });
      await user.click(removeButtons[removeButtons.length - 1]);

      expect(
        screen.getAllByRole("button", { name: "Remove Training" }),
      ).toHaveLength(3);
      expect(onRemove).not.toHaveBeenCalled();
      expect(toast).not.toHaveBeenCalled();
    });
  });

  describe("row order", () => {
    const idsOf = (rows: ReadonlyArray<Row>) => rows.map((row) => row.id);
    const shownRowIds = () =>
      screen
        .getAllByRole("row")
        .map((row) => row.getAttribute("data-row-id"))
        .filter((id) => id !== null);

    it("keeps each row in place in edit mode when the rows come back in a new order", () => {
      const { sendRows } = renderTable();

      // As when a save changes the date the section sorts by.
      sendRows([...ROWS].reverse());

      expect(shownRowIds()).toEqual(idsOf(ROWS));
    });

    it("places a row that arrives later after the row it follows", () => {
      const [forklift, foodHandling, ...others] = ROWS;
      const { sendRows } = renderTable({ rows: [forklift, ...others] });

      // Food Handling arrives after Forklift Safety, which has moved last.
      sendRows([...others, forklift, foodHandling]);

      expect(shownRowIds()).toEqual(idsOf(ROWS));
    });

    it("keeps a row the PHI added at the bottom after it comes back", async () => {
      const user = userEvent.setup();
      const { onSave, sendRows } = renderTable();

      await user.click(screen.getByRole("button", { name: "Add Training" }));
      const checkboxes = screen.getAllByRole("checkbox", { name: "Required" });
      await user.click(checkboxes[checkboxes.length - 1]);
      const added = onSave.mock.calls[0][0];
      await act(async () => sendRows([added, ...ROWS]));

      expect(shownRowIds()).toEqual([...idsOf(ROWS), added.id]);
    });

    it("returns a row restored with Undo to its place", () => {
      const { sendRows } = renderTable();
      const foodHandling = ROWS.find((row) => row.id === FOOD_HANDLING_ID);
      const others = ROWS.filter((row) => row.id !== FOOD_HANDLING_ID);

      sendRows(others);
      sendRows([...others, foodHandling as Row]);

      expect(shownRowIds()).toEqual(idsOf(ROWS));
    });

    it("shows rows in the section's order in read mode", () => {
      const { sendRows } = renderTable({ mode: "READ" });

      sendRows([...ROWS].reverse());

      expect(shownRowIds()).toEqual(idsOf(ROWS).reverse());
    });
  });

  it("shows the empty state, and keeps Add, when there are no rows", () => {
    renderTable({ rows: [] });

    expect(
      screen.getByText("No trainings on record in Atlas"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Add Training" }),
    ).toBeInTheDocument();
  });

  it("shows every row as text in read mode, with no controls", () => {
    renderTable({ mode: "READ" });

    expect(screen.getByText("Forklift Safety")).toBeInTheDocument();
    expect(screen.getByText("Resume Writing")).toBeInTheDocument();
    expect(screen.getByText("Welding I")).toBeInTheDocument();
    expect(
      screen.queryByText("No longer in Atlas. Your entries are saved."),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("marks a row's required field Missing in the column that shows it, in read mode", () => {
    renderTable({
      mode: "READ",
      isMissing: (field, rowId) => field === "status" && rowId === FORKLIFT_ID,
    });

    const forklift = screen.getByText("Forklift Safety").closest("tr");
    expect(within(forklift as HTMLElement).getByText("Missing")).toBeVisible();
    expect(screen.getAllByText("Missing")).toHaveLength(1);
  });

  it("marks nothing Missing in edit mode", () => {
    renderTable({ isMissing: () => true });

    expect(screen.queryByText("Missing")).not.toBeInTheDocument();
  });
});
