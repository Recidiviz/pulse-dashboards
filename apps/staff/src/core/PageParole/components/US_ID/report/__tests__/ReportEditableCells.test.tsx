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
import userEvent from "@testing-library/user-event";

import { ResolvedField } from "../../../../../../ParoleStore/report/resolveSection";
import { AUTOSAVE_FAILED_MESSAGE } from "../constants";
import {
  ReportCheckboxCell,
  ReportDateCell,
  ReportMonthCell,
  ReportRowFlushContext,
  ReportSelectCell,
  ReportTextCell,
} from "../ReportEditableCells";
import { AUTOSAVE_DELAY_MS } from "../useAutosavedText";

function atlasField<Value>(value: Value | null): ResolvedField<Value> {
  return {
    value,
    source: "ATLAS",
    atlasValue: value,
    editedBy: null,
    editedAt: null,
  };
}

function phiField<Value>(
  value: Value | null,
  atlasValue: Value | null,
): ResolvedField<Value> {
  return {
    value,
    source: "PHI",
    atlasValue,
    editedBy: "phi@example.com",
    editedAt: new Date(2026, 10, 12),
  };
}

function callbacks() {
  return {
    onSave: vi.fn().mockResolvedValue(undefined),
    onRevert: vi.fn().mockResolvedValue(undefined),
  };
}

const describeName = (name: string | null) => name ?? "no name";

const STATUS_OPTIONS = [
  { value: "SCHEDULED", label: "Scheduled" },
  { value: "FINISHED", label: "Finished" },
] as const;

const describeStatus = (status: string | null) => status ?? "no status";

describe("ReportDateCell", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 10, 18));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("saves the day the PHI picks", async () => {
    const user = userEvent.setup();
    const { onSave, onRevert } = callbacks();
    render(
      <ReportDateCell
        field={atlasField("2026-03-02")}
        label="Date"
        onSave={onSave}
        onRevert={onRevert}
        marksEdits
        describeAtlas={(date) => date ?? "no date"}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Date: 03/02/2026" }));
    await user.click(screen.getByRole("gridcell", { name: /March 9th, 2026/ }));

    expect(onSave).toHaveBeenCalledWith("2026-03-09");
  });

  it("marks a date the PHI changed on a row from Atlas, and reverts it to Atlas's", async () => {
    const user = userEvent.setup();
    const { onSave } = callbacks();
    // Stays in flight, so the cell keeps showing the value it's saving.
    const onRevert = vi.fn(() => new Promise<void>(() => undefined));
    render(
      <ReportDateCell
        field={phiField("2026-03-09", "2026-03-02")}
        label="Date"
        onSave={onSave}
        onRevert={onRevert}
        marksEdits
        describeAtlas={(date) => date ?? "no date"}
      />,
    );

    expect(
      screen.getByRole("button", {
        name: "Edited. Changed by phi@example.com on November 12, 2026. Atlas shows 2026-03-02.",
      }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Revert to Atlas version" }),
    );

    expect(onRevert).toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Date: 03/02/2026" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Edited")).not.toBeInTheDocument();
  });

  it("doesn't mark values on a row the PHI added, which has nothing in Atlas", () => {
    const { onSave, onRevert } = callbacks();
    render(
      <ReportDateCell
        field={phiField("2026-03-09", null)}
        label="Date"
        onSave={onSave}
        onRevert={onRevert}
        marksEdits={false}
        describeAtlas={(date) => date ?? "no date"}
      />,
    );

    expect(screen.queryByText("Edited")).not.toBeInTheDocument();
  });
});

describe("ReportMonthCell", () => {
  it("saves the month the PHI picks, as YYYY-MM", async () => {
    const user = userEvent.setup();
    const { onSave, onRevert } = callbacks();
    render(
      <ReportMonthCell
        field={phiField("2023-10", null)}
        label="Last Use"
        onSave={onSave}
        onRevert={onRevert}
        marksEdits={false}
        describeAtlas={() => ""}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "Last Use: Oct 2023" }),
    );
    await user.click(screen.getByText("Mar"));

    expect(onSave).toHaveBeenCalledWith("2023-03");
  });
});

describe("ReportSelectCell", () => {
  it("saves a number option, such as an age", async () => {
    const user = userEvent.setup();
    const { onSave, onRevert } = callbacks();
    render(
      <ReportSelectCell
        field={phiField<number>(null, null)}
        label="Age of First Use"
        options={[15, 16].map((age) => ({ value: age, label: String(age) }))}
        onSave={onSave}
        onRevert={onRevert}
        marksEdits={false}
        describeAtlas={() => ""}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "Age of First Use: Select" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "16" }));

    expect(onSave).toHaveBeenCalledWith(16);
  });

  it("saves the option the PHI picks", async () => {
    const user = userEvent.setup();
    const { onSave, onRevert } = callbacks();
    render(
      <ReportSelectCell
        field={atlasField<"SCHEDULED" | "FINISHED">("SCHEDULED")}
        label="Status"
        options={STATUS_OPTIONS}
        onSave={onSave}
        onRevert={onRevert}
        marksEdits
        describeAtlas={describeStatus}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Status: Scheduled" }));
    await user.click(screen.getByRole("menuitem", { name: "Finished" }));

    expect(onSave).toHaveBeenCalledWith("FINISHED");
  });

  it("leaves a saved value unmarked when it doesn't count as an edit", () => {
    const { onSave, onRevert } = callbacks();
    render(
      <ReportSelectCell
        field={phiField<"SCHEDULED" | "FINISHED">("FINISHED", "FINISHED")}
        label="Status"
        options={STATUS_OPTIONS}
        onSave={onSave}
        onRevert={onRevert}
        marksEdits
        describeAtlas={describeStatus}
        isEdited={(field) => field.value !== field.atlasValue}
      />,
    );

    expect(screen.queryByText("Edited")).not.toBeInTheDocument();
  });

  it("shows what the column puts under the control", () => {
    const { onSave, onRevert } = callbacks();
    render(
      <ReportSelectCell
        field={atlasField<"SCHEDULED" | "FINISHED">("FINISHED")}
        label="Status"
        options={STATUS_OPTIONS}
        onSave={onSave}
        onRevert={onRevert}
        marksEdits
        describeAtlas={describeStatus}
      >
        Finished: Certified
      </ReportSelectCell>,
    );

    expect(screen.getByText("Finished: Certified")).toBeInTheDocument();
  });

  it("says when a pick doesn't save", async () => {
    const user = userEvent.setup();
    const { onRevert } = callbacks();
    render(
      <ReportSelectCell
        field={atlasField<"SCHEDULED" | "FINISHED">("SCHEDULED")}
        label="Status"
        options={STATUS_OPTIONS}
        onSave={vi.fn().mockRejectedValue(new Error("offline"))}
        onRevert={onRevert}
        marksEdits
        describeAtlas={describeStatus}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Status: Scheduled" }));
    await user.click(screen.getByRole("menuitem", { name: "Finished" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      AUTOSAVE_FAILED_MESSAGE,
    );
  });
});

describe("ReportCheckboxCell", () => {
  it("shows a missing value unchecked, and saves true when the PHI checks it", async () => {
    const user = userEvent.setup();
    const { onSave, onRevert } = callbacks();
    render(
      <ReportCheckboxCell
        field={atlasField<boolean>(null)}
        label="Required"
        onSave={onSave}
        onRevert={onRevert}
        marksEdits
        describeAtlas={(required) => String(required)}
      />,
    );

    const checkbox = screen.getByRole("checkbox", { name: "Required" });
    expect(checkbox).not.toBeChecked();

    await user.click(checkbox);

    expect(onSave).toHaveBeenCalledWith(true);
  });

  it("saves false when the PHI unchecks it", async () => {
    const user = userEvent.setup();
    const { onSave, onRevert } = callbacks();
    render(
      <ReportCheckboxCell
        field={atlasField(true)}
        label="Required"
        onSave={onSave}
        onRevert={onRevert}
        marksEdits
        describeAtlas={(required) => String(required)}
      />,
    );

    await user.click(screen.getByRole("checkbox", { name: "Required" }));

    expect(onSave).toHaveBeenCalledWith(false);
  });
});

describe("ReportTextCell", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("saves the text after a pause in typing", async () => {
    const { onSave, onRevert } = callbacks();
    render(
      <ReportTextCell
        field={atlasField("Forklift Safety")}
        label="Training"
        onSave={onSave}
        onRevert={onRevert}
        marksEdits
        describeAtlas={describeName}
        maxLength={100}
      />,
    );

    const box = screen.getByLabelText("Training");
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: "Forklift Safety II" } });
    expect(onSave).not.toHaveBeenCalled();

    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS));

    expect(onSave).toHaveBeenCalledWith("Forklift Safety II");
  });

  it("hands the row a flush that saves unsaved text right away", async () => {
    const { onSave, onRevert } = callbacks();
    const flushes: Array<() => Promise<void>> = [];
    const register = vi.fn((flush: () => Promise<void>) => {
      flushes.push(flush);
      return () => undefined;
    });
    render(
      <ReportRowFlushContext.Provider value={register}>
        <ReportTextCell
          field={atlasField("Forklift Safety")}
          label="Training"
          onSave={onSave}
          onRevert={onRevert}
          marksEdits
          describeAtlas={describeName}
          maxLength={100}
        />
      </ReportRowFlushContext.Provider>,
    );

    const box = screen.getByLabelText("Training");
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: "Forklift Safety II" } });
    await act(() => flushes[flushes.length - 1]());

    expect(onSave).toHaveBeenCalledWith("Forklift Safety II");
  });

  it("marks a name the PHI changed on a row from Atlas, and reverts it", () => {
    const { onSave, onRevert } = callbacks();
    render(
      <ReportTextCell
        field={phiField("Forklift Safety II", "Forklift Safety")}
        label="Training"
        onSave={onSave}
        onRevert={onRevert}
        marksEdits
        describeAtlas={describeName}
        maxLength={100}
      />,
    );

    expect(
      screen.getByRole("button", {
        name: "Edited. Changed by phi@example.com on November 12, 2026. Atlas shows Forklift Safety.",
      }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Revert to Atlas version" }),
    );

    expect(onRevert).toHaveBeenCalled();
  });

  it("says when a revert doesn't save", async () => {
    // findByRole waits on a real setTimeout, which fake timers would hold forever.
    vi.useRealTimers();
    const { onSave } = callbacks();
    render(
      <ReportTextCell
        field={phiField("Forklift Safety II", "Forklift Safety")}
        label="Training"
        onSave={onSave}
        onRevert={vi.fn().mockRejectedValue(new Error("offline"))}
        marksEdits
        describeAtlas={describeName}
        maxLength={100}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Revert to Atlas version" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      AUTOSAVE_FAILED_MESSAGE,
    );
  });
});
