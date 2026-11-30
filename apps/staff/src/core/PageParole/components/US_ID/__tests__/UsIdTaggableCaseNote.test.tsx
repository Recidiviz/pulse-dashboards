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

import { ParoleReportCaseNoteTag } from "~datatypes";

import { ParoleBoardReportMode } from "../../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import { AUTOSAVE_FAILED_MESSAGE } from "../report/constants";
import { UsIdTaggableCaseNote } from "../UsIdTaggableCaseNote";

function renderNote({
  mode = "EDIT",
  tag = null,
  onSaveTag = vi.fn().mockResolvedValue(undefined),
  taggable = true,
}: {
  mode?: ParoleBoardReportMode;
  tag?: ParoleReportCaseNoteTag | null;
  onSaveTag?: (tag: ParoleReportCaseNoteTag | null) => Promise<void>;
  taggable?: boolean;
} = {}) {
  const onOpen = vi.fn();
  render(
    <UsIdTaggableCaseNote
      mode={mode}
      source="Supervision Notes - Positive"
      date={new Date(2026, 2, 14)}
      body="Attended the scheduled office meeting."
      tag={tag}
      onOpen={onOpen}
      onSaveTag={taggable ? onSaveTag : undefined}
    />,
  );
  return { onOpen, onSaveTag };
}

const chip = (name: string) => screen.getByRole("button", { name });

describe("UsIdTaggableCaseNote", () => {
  it("shows the note, and opens it in full when clicked", async () => {
    const user = userEvent.setup();
    const { onOpen } = renderNote();

    expect(
      screen.getByText("Supervision Notes - Positive"),
    ).toBeInTheDocument();
    expect(screen.getByText("March 14, 2026")).toBeInTheDocument();

    await user.click(
      screen.getByText("Attended the scheduled office meeting."),
    );

    expect(onOpen).toHaveBeenCalled();
  });

  it("tags an untagged note with the chip the PHI picks, showing it while it saves", async () => {
    const user = userEvent.setup();
    // Stays in flight, so the chip shows the tag being saved.
    const onSaveTag = vi.fn(() => new Promise<void>(() => undefined));
    renderNote({ onSaveTag });

    expect(chip("Facility Notes")).toHaveAttribute("aria-pressed", "false");

    await user.click(chip("Facility Notes"));

    expect(onSaveTag).toHaveBeenCalledWith("FACILITY");
    expect(chip("Facility Notes")).toHaveAttribute("aria-pressed", "true");
  });

  it("switches a tag to the other chip", async () => {
    const user = userEvent.setup();
    const { onSaveTag } = renderNote({ tag: "FACILITY" });

    await user.click(chip("Disciplinary Notes"));

    expect(onSaveTag).toHaveBeenCalledWith("DISCIPLINARY");
  });

  it("removes the tag when the PHI picks the selected chip", async () => {
    const user = userEvent.setup();
    const { onSaveTag } = renderNote({ tag: "FACILITY" });

    await user.click(chip("Facility Notes"));

    expect(onSaveTag).toHaveBeenCalledWith(null);
  });

  it("shows a tagged note's short label", () => {
    renderNote({ tag: "DISCIPLINARY" });

    expect(screen.getByText("Disciplinary")).toBeInTheDocument();
  });

  it("says when a tag doesn't save", async () => {
    const user = userEvent.setup();
    renderNote({ onSaveTag: vi.fn().mockRejectedValue(new Error("offline")) });

    await user.click(chip("Facility Notes"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      AUTOSAVE_FAILED_MESSAGE,
    );
  });

  it("shows the tag but no chips in read mode", () => {
    renderNote({ mode: "READ", tag: "FACILITY" });

    expect(screen.getByText("Facility")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Facility Notes" }),
    ).not.toBeInTheDocument();
  });

  it("offers no chips for a note that can't be tagged", () => {
    renderNote({ taggable: false });

    expect(
      screen.queryByRole("button", { name: "Facility Notes" }),
    ).not.toBeInTheDocument();
  });
});
