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

import { CaseNotesInput, ParoleReportCaseNoteTag } from "~datatypes";

import {
  caseNoteReportRow,
  IdentifiedCaseNote,
  resolveCaseNotes,
} from "../../../../../ParoleStore/report/caseNotes";
import { AUTOSAVE_FAILED_MESSAGE } from "../report/constants";
import {
  UsIdSelectedCaseNotes,
  UsIdSelectedCaseNotesModal,
} from "../UsIdSelectedCaseNotes";

beforeAll(() => {
  ReactModal.setAppElement(document.createElement("div"));
});

const note = (fields: Partial<IdentifiedCaseNote>): IdentifiedCaseNote => ({
  id: "0",
  externalId: "910001",
  type: "Supervision Notes",
  contactTypes: ["Positive"],
  contactTypeCodes: ["POS"],
  date: "2026-03-14",
  body: "Attended the scheduled office meeting.",
  ...fields,
});

const MEETING = note({});
const MISSED_SHIFT = note({
  externalId: "910002",
  type: "Facility Notes",
  contactTypes: ["Work History"],
  date: "2026-04-02",
  body: "Missed a scheduled work-release shift.",
});
const HOME_VISIT = note({
  externalId: "910003",
  date: "2025-09-03",
  body: "Home visit at the listed residence.",
});
// Tagged notes that have left the profile, as of TODAY.
const AGED_OUT = note({
  externalId: "909990",
  date: "2022-06-10",
  body: "Reviewed the case plan.",
});
const STRUCK_OUT = note({
  externalId: "909991",
  date: "2026-05-20",
  body: "Unit staff reported missed shifts.",
});

const TODAY = new Date(2026, 10, 24);

function tagged(
  ...tags: Array<[IdentifiedCaseNote, ParoleReportCaseNoteTag]>
): CaseNotesInput {
  return {
    rows: Object.fromEntries(
      tags.map(([taggedNote, tag]) => {
        const { id, ...row } = caseNoteReportRow(taggedNote);
        return [
          id,
          {
            ...row,
            fields: {
              tag: { value: tag, updatedBy: "phi@us_id.gov", updatedAt: TODAY },
            },
          },
        ];
      }),
    ),
  } as CaseNotesInput;
}

const section = (input: CaseNotesInput) =>
  resolveCaseNotes([MEETING, MISSED_SHIFT, HOME_VISIT], input);

const group = (name: string) => screen.getByRole("region", { name });

describe("UsIdSelectedCaseNotes", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(TODAY);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("groups tagged notes under Facility Notes, then Disciplinary Notes, newest first", () => {
    render(
      <UsIdSelectedCaseNotes
        section={section(
          tagged(
            [HOME_VISIT, "FACILITY"],
            [MEETING, "DISCIPLINARY"],
            [MISSED_SHIFT, "FACILITY"],
          ),
        )}
      />,
    );

    expect(
      screen
        .getAllByRole("region")
        .map((region) => region.getAttribute("aria-label")),
    ).toEqual(["Facility Notes", "Disciplinary Notes"]);
    expect(
      within(group("Facility Notes"))
        .getAllByRole("article")
        .map((card) => within(card).getByRole("paragraph").textContent),
    ).toEqual([
      "Missed a scheduled work-release shift.",
      "Home visit at the listed residence.",
    ]);
    expect(
      within(group("Disciplinary Notes")).getByText(
        "Attended the scheduled office meeting.",
      ),
    ).toBeInTheDocument();
  });

  it("names each note by its type and contact modes, and its date", () => {
    render(
      <UsIdSelectedCaseNotes
        section={section(tagged([MEETING, "FACILITY"]))}
      />,
    );

    expect(
      screen.getByText("Supervision Notes - Positive"),
    ).toBeInTheDocument();
    expect(screen.getByText("March 14, 2026")).toBeInTheDocument();
  });

  it("says when a group has no notes", () => {
    render(
      <UsIdSelectedCaseNotes
        section={section(tagged([MEETING, "FACILITY"]))}
      />,
    );

    expect(
      within(group("Disciplinary Notes")).getByText("No Disciplinary Notes"),
    ).toBeInTheDocument();
  });

  it("shows a note that aged out as usual, from its copy", () => {
    render(
      <UsIdSelectedCaseNotes
        section={section(tagged([AGED_OUT, "FACILITY"]))}
        onUntag={vi.fn()}
      />,
    );

    expect(screen.getByText("Reviewed the case plan.")).toBeInTheDocument();
    expect(screen.queryByText(/No longer in Atlas/)).not.toBeInTheDocument();
  });

  it("marks a note Atlas struck out, and removes its tag", async () => {
    vi.useRealTimers();
    const user = userEvent.setup();
    const onUntag = vi.fn().mockResolvedValue(undefined);
    render(
      <UsIdSelectedCaseNotes
        section={section(tagged([STRUCK_OUT, "DISCIPLINARY"]))}
        onUntag={onUntag}
      />,
    );

    expect(
      screen.getByText("No longer in Atlas. Your entries are saved."),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^Remove/ }));

    expect(onUntag).toHaveBeenCalledWith("909991");
  });

  it("says when removing a tag doesn't save", async () => {
    vi.useRealTimers();
    const user = userEvent.setup();
    render(
      <UsIdSelectedCaseNotes
        section={section(tagged([STRUCK_OUT, "DISCIPLINARY"]))}
        onUntag={vi.fn().mockRejectedValue(new Error("offline"))}
      />,
    );

    await user.click(screen.getByRole("button", { name: /^Remove/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      AUTOSAVE_FAILED_MESSAGE,
    );
  });

  it("marks a struck-out note with no Remove where the notes are read only", () => {
    render(
      <UsIdSelectedCaseNotes
        section={section(tagged([STRUCK_OUT, "DISCIPLINARY"]))}
      />,
    );

    expect(screen.getByText("No longer in Atlas")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("UsIdSelectedCaseNotesModal", () => {
  it("shows the grouped notes under its title, and closes", async () => {
    const user = userEvent.setup();
    const onRequestClose = vi.fn();
    render(
      <UsIdSelectedCaseNotesModal
        isOpen
        onRequestClose={onRequestClose}
        section={section(tagged([MEETING, "FACILITY"]))}
      />,
    );

    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: "Selected Case Notes" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("Attended the scheduled office meeting."),
    ).toBeInTheDocument();

    const [, closeButton] = within(dialog).getAllByRole("button", {
      name: "Close",
    });
    await user.click(closeButton);

    expect(onRequestClose).toHaveBeenCalled();
  });
});
