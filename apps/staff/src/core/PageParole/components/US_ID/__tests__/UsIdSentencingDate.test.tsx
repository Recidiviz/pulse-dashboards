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

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ResolvedField } from "../../../../../ParoleStore/report/resolveSection";
import {
  AUTOSAVE_FAILED_MESSAGE,
  MISSING_VALUE_TEXT,
} from "../report/constants";
import { UsIdSentencingDate } from "../UsIdSentencingDate";

const ATLAS_DATE: ResolvedField<string> = {
  value: "2022-11-17",
  source: "ATLAS",
  atlasValue: "2022-11-17",
  editedBy: null,
  editedAt: null,
};

const CORRECTED_DATE: ResolvedField<string> = {
  value: "2022-11-21",
  source: "PHI",
  atlasValue: "2022-11-17",
  editedBy: "phi@example.com",
  editedAt: new Date(2026, 10, 12),
};

function renderDate({
  mode = "EDIT",
  field = ATLAS_DATE,
  onSave = vi.fn().mockResolvedValue(undefined),
  onRevert = vi.fn().mockResolvedValue(undefined),
  missing = false,
}: {
  mode?: "EDIT" | "READ";
  field?: ResolvedField<string>;
  onSave?: (value: string | null) => Promise<void>;
  onRevert?: () => Promise<void>;
  missing?: boolean;
} = {}) {
  render(
    <UsIdSentencingDate
      mode={mode}
      field={field}
      onSave={onSave}
      onRevert={onRevert}
      missing={missing}
    />,
  );
  return { onSave, onRevert };
}

describe("UsIdSentencingDate", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 10, 18));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows Atlas's date, unmarked, until the PHI changes it", () => {
    renderDate();

    expect(
      screen.getByRole("button", {
        name: "Sentencing Date: November 17, 2022",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Edited")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Revert to Atlas" }),
    ).not.toBeInTheDocument();
  });

  it("starts empty when Atlas has no date, such as for an interstate compact sentence", () => {
    renderDate({ field: { ...ATLAS_DATE, value: null, atlasValue: null } });

    expect(
      screen.getByRole("button", { name: "Enter Sentencing Date" }),
    ).toHaveTextContent("Enter Date");
  });

  it("saves the day the PHI picks", async () => {
    const user = userEvent.setup();
    const { onSave } = renderDate();

    await user.click(
      screen.getByRole("button", {
        name: "Sentencing Date: November 17, 2022",
      }),
    );
    await user.click(
      screen.getByRole("gridcell", { name: /November 21st, 2022/ }),
    );

    expect(onSave).toHaveBeenCalledWith("2022-11-21");
  });

  it("marks a corrected date, says what Atlas has, and reverts it", async () => {
    const user = userEvent.setup();
    const { onRevert, onSave } = renderDate({ field: CORRECTED_DATE });

    expect(
      screen.getByRole("button", {
        name: "Sentencing Date: November 21, 2022",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Edited. Changed by phi@example.com on November 12, 2026. Atlas shows November 17, 2022.",
      }),
    ).toHaveTextContent("Edited");

    await user.click(screen.getByRole("button", { name: "Revert to Atlas" }));

    expect(onRevert).toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("clears the date to null rather than reverting it", async () => {
    const user = userEvent.setup();
    const { onRevert, onSave } = renderDate({ field: CORRECTED_DATE });

    await user.click(
      screen.getByRole("button", { name: "Clear Sentencing Date" }),
    );

    expect(onSave).toHaveBeenCalledWith(null);
    expect(onRevert).not.toHaveBeenCalled();
  });

  it("says when Atlas has no date for a date the PHI set", () => {
    renderDate({ field: { ...CORRECTED_DATE, atlasValue: null } });

    expect(
      screen.getByRole("button", { name: /Atlas shows no sentencing date\.$/ }),
    ).toBeInTheDocument();
  });

  it("shows an error when a save fails", async () => {
    const user = userEvent.setup();
    renderDate({ onSave: vi.fn().mockRejectedValue(new Error("offline")) });

    await user.click(
      screen.getByRole("button", { name: "Clear Sentencing Date" }),
    );

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        AUTOSAVE_FAILED_MESSAGE,
      ),
    );
  });

  it("shows an error when a revert fails", async () => {
    const user = userEvent.setup();
    renderDate({
      field: CORRECTED_DATE,
      onRevert: vi.fn().mockRejectedValue(new Error("offline")),
    });

    await user.click(screen.getByRole("button", { name: "Revert to Atlas" }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        AUTOSAVE_FAILED_MESSAGE,
      ),
    );
  });

  it("shows the date as plain text in read mode, without the marker", () => {
    renderDate({ mode: "READ", field: CORRECTED_DATE });

    expect(screen.getByText("November 21, 2022")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByText("Edited")).not.toBeInTheDocument();
  });

  it("shows a missing date in read mode", () => {
    renderDate({ mode: "READ", field: { ...ATLAS_DATE, value: null } });

    expect(screen.getByText(MISSING_VALUE_TEXT)).toBeInTheDocument();
  });

  it("marks a required date Missing in read mode", () => {
    renderDate({
      mode: "READ",
      field: { ...ATLAS_DATE, value: null },
      missing: true,
    });

    expect(screen.getByText("Missing")).toBeInTheDocument();
  });
});
