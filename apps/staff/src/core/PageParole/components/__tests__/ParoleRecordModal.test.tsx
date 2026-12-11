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
import ReactModal from "react-modal";

import { ParoleRecordModal } from "../ParoleRecordModal";

beforeAll(() => {
  ReactModal.setAppElement(document.createElement("div"));
});

describe("ParoleRecordModal", () => {
  it("names the dialog by its title and closes from its close button", async () => {
    const user = userEvent.setup();
    const onRequestClose = vi.fn();
    render(
      <ParoleRecordModal
        isOpen
        title="Disciplinary Offense Report"
        onRequestClose={onRequestClose}
      >
        Refused a work assignment.
      </ParoleRecordModal>,
    );

    expect(
      screen.getByRole("dialog", { name: "Disciplinary Offense Report" }),
    ).toHaveTextContent("Refused a work assignment.");

    await user.click(screen.getByRole("button", { name: "Close" }));

    expect(onRequestClose).toHaveBeenCalled();
  });

  it("excludes the record from FullStory", () => {
    render(
      <ParoleRecordModal isOpen title="Case Note" onRequestClose={vi.fn()}>
        Resident reported to the office.
      </ParoleRecordModal>,
    );

    expect(screen.getByText("Resident reported to the office.")).toHaveClass(
      "fs-exclude",
    );
  });

  it("shows a footer when given one", () => {
    render(
      <ParoleRecordModal
        isOpen
        title="Selected Case Notes"
        onRequestClose={vi.fn()}
        footer={<button type="button">Done</button>}
      >
        Notes
      </ParoleRecordModal>,
    );

    expect(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Done" }),
    ).toBeInTheDocument();
  });
});
