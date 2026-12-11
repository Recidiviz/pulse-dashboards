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

import { PersonalHistoryInput } from "~datatypes";

import { resolvePersonalHistory } from "../../../../../ParoleStore/report/personalHistory";
import { MISSING_VALUE_TEXT } from "../report/constants";
import { AUTOSAVE_DELAY_MS } from "../report/useAutosavedText";
import { UsIdPersonalHistorySection } from "../UsIdPersonalHistorySection";

const EDUCATION_TEXT =
  "Left high school in the 11th grade.\n\nEarned a GED while incarcerated.";

const phiEdit = <T,>(value: T) => ({
  value,
  updatedBy: "phi@us_id.gov",
  updatedAt: new Date("2026-11-12T15:00:00Z"),
});

// Ids in the order the PHI added the rows, as newPhiRowId makes them.
const ALCOHOL_ID = "phi_1793800000000_a1b2c3d4";
const METH_ID = "phi_1793800060000_e5f6a7b8";

const SUBSTANCE_ROWS: PersonalHistoryInput["rows"] = {
  [METH_ID]: {
    source: "PHI",
    fields: { substance: phiEdit("Methamphetamine") },
  },
  [ALCOHOL_ID]: {
    source: "PHI",
    fields: {
      substance: phiEdit("Alcohol"),
      ageOfFirstUse: phiEdit(16),
      lastUse: phiEdit("2023-10"),
      heaviestUse: phiEdit("Most weekends"),
    },
  },
};

function renderSection({
  mode = "EDIT",
  input,
}: {
  mode?: "EDIT" | "READ";
  input?: PersonalHistoryInput;
}) {
  const onSave = vi.fn().mockResolvedValue(undefined);
  const onSaveSubstance = vi.fn().mockResolvedValue(undefined);
  const onRemoveSubstance = vi.fn(() => ({
    done: Promise.resolve(),
    undo: vi.fn().mockResolvedValue(undefined),
  }));
  render(
    <UsIdPersonalHistorySection
      mode={mode}
      history={resolvePersonalHistory(input)}
      onSave={onSave}
      onSaveSubstance={onSaveSubstance}
      onRemoveSubstance={onRemoveSubstance}
    />,
  );
  return { onSave, onSaveSubstance, onRemoveSubstance };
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

describe("UsIdPersonalHistorySection", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the five background boxes, then Resident's Comments, each with its label and limit", () => {
    renderSection({});

    const boxes = screen.getAllByRole("textbox");
    expect(boxes.map((box) => box.getAttribute("aria-label"))).toEqual([
      "Social History/Early Life",
      "Relationships/Children",
      "Education Background",
      "Occupational Background",
      "Military Background",
      "Resident's Comments",
    ]);
    expect(boxes.map((box) => box.getAttribute("maxLength"))).toEqual([
      "2500",
      "1500",
      "1000",
      "1000",
      "500",
      "1500",
    ]);
  });

  it("shows the PHI's saved text in its box and leaves the rest empty", () => {
    renderSection({
      input: { fields: { education: phiEdit(EDUCATION_TEXT) } },
    });

    expect(screen.getByLabelText("Education Background")).toHaveValue(
      EDUCATION_TEXT,
    );
    expect(screen.getByLabelText("Military Background")).toHaveValue("");
  });

  it("saves a box's text to its own field after a pause in typing", async () => {
    const { onSave } = renderSection({});

    const box = screen.getByLabelText("Resident's Comments");
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: "Wants to keep attending AA." } });
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS));

    expect(onSave).toHaveBeenCalledWith(
      "residentComments",
      "Wants to keep attending AA.",
    );
  });

  it("shows each substance row's values in its controls, in the order the PHI added them", () => {
    renderSection({ input: { rows: SUBSTANCE_ROWS } });

    const [alcohol, meth] = screen.getAllByRole("row").slice(1);
    expect(within(alcohol).getByLabelText("Substance")).toHaveValue("Alcohol");
    expect(
      within(alcohol).getByRole("button", { name: "Age of First Use: 16" }),
    ).toBeInTheDocument();
    expect(
      within(alcohol).getByRole("button", { name: "Last Use: Oct 2023" }),
    ).toBeInTheDocument();
    expect(within(alcohol).getByLabelText("Heaviest Use")).toHaveValue(
      "Most weekends",
    );
    expect(within(meth).getByLabelText("Substance")).toHaveValue(
      "Methamphetamine",
    );
    expect(within(meth).getByLabelText("Heaviest Use")).toHaveValue("");
  });

  it("adds a substance in a new row, with no Save button, and saves each value as the PHI enters it", async () => {
    const { onSaveSubstance } = renderSection({});
    expect(screen.getByText("No substance use entered")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();

    const substance = screen.getByLabelText("Substance");
    fireEvent.focus(substance);
    fireEvent.change(substance, { target: { value: "Alcohol" } });
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS));
    fireEvent.click(
      screen.getByRole("button", { name: "Age of First Use: Select" }),
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: "16" }));
    });

    const newRow = expect.objectContaining({
      id: expect.stringMatching(/^phi_\d{13}_/),
      status: "ADDED_BY_PHI",
    });
    expect(onSaveSubstance.mock.calls).toEqual([
      [newRow, { substance: "Alcohol" }],
      [newRow, { ageOfFirstUse: 16 }],
    ]);
    expect(onSaveSubstance.mock.calls[0][0].id).toBe(
      onSaveSubstance.mock.calls[1][0].id,
    );
  });

  it("removes a substance row", async () => {
    const { onRemoveSubstance } = renderSection({
      input: { rows: SUBSTANCE_ROWS },
    });

    await act(async () => {
      fireEvent.click(
        screen.getAllByRole("button", { name: "Remove Substance" })[1],
      );
    });

    expect(onRemoveSubstance).toHaveBeenCalledWith(
      expect.objectContaining({ id: METH_ID }),
    );
  });

  it("shows the substance rows as text, with no buttons, in read mode", () => {
    renderSection({ mode: "READ", input: { rows: SUBSTANCE_ROWS } });

    expect(tableRows()[0]).toEqual([
      "Alcohol",
      "16",
      "Oct 2023",
      "Most weekends",
    ]);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows the text, and the missing-value text for empty boxes, in read mode", () => {
    renderSection({
      mode: "READ",
      input: { fields: { education: phiEdit(EDUCATION_TEXT) } },
    });

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(
      screen.getByText(/Earned a GED while incarcerated/),
    ).toBeInTheDocument();
    expect(screen.getAllByText(MISSING_VALUE_TEXT)).toHaveLength(5);
  });
});
