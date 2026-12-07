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
import { format, subDays } from "date-fns";
import ReactModal from "react-modal";

import { CaseNotesInput, ParoleCaseNote } from "~datatypes";

import { resolveCaseNotes } from "../../../../ParoleStore/report/caseNotes";
import {
  UsIdCaseNotesReport,
  UsIdCaseNotesSection,
} from "../US_ID/UsIdCaseNotesSection";

beforeAll(() => {
  ReactModal.setAppElement(document.createElement("div"));
});

/** Notes one day apart, newest (index 0) on 2026-03-01. */
function makeNotes(count: number): Array<ParoleCaseNote> {
  return Array.from({ length: count }, (_, i) => ({
    id: `n-${i}`,
    type: i % 2 === 0 ? "Supervision Notes" : "Parole Board Note",
    contactTypes: [],
    contactTypeCodes: [],
    date: format(subDays(new Date(2026, 2, 1), i), "yyyy-MM-dd"),
    body: `Body of note ${i}.`,
  }));
}

describe("UsIdCaseNotesSection", () => {
  // Pin "now" just after the newest fixture note, so the 3-year window is
  // fixed rather than drifting with the real clock.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 2, 2));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("says so in the caption when no notes are sent, with no second label", () => {
    render(<UsIdCaseNotesSection caseNotes={undefined} />);

    expect(
      screen.getByText("No case notes in the last 3 years"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Showing case notes/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Next page")).not.toBeInTheDocument();
  });

  it("drops notes older than the 3-year window", () => {
    const [recent] = makeNotes(1);
    const stale = {
      id: "old",
      type: "PSI",
      contactTypes: [],
      contactTypeCodes: [],
      date: "2022-01-01",
      body: "Body of a note from more than three years ago.",
    };

    render(<UsIdCaseNotesSection caseNotes={[recent, stale]} />);

    expect(screen.getByText("Body of note 0.")).toBeInTheDocument();
    expect(screen.queryByText(stale.body)).not.toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("falls back to the empty caption when every note is too old", () => {
    render(
      <UsIdCaseNotesSection
        caseNotes={[
          {
            id: "old",
            type: "PSI",
            contactTypes: [],
            contactTypeCodes: [],
            date: "2019-06-01",
            body: "Ancient.",
          },
        ]}
      />,
    );

    expect(
      screen.getByText("No case notes in the last 3 years"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Ancient.")).not.toBeInTheDocument();
  });

  it("shows the source's own note type, not a code", () => {
    render(<UsIdCaseNotesSection caseNotes={makeNotes(2)} />);

    // Scoped to the list: the type filter names every type too.
    const list = within(screen.getByTestId("us-id-case-notes-list"));
    expect(list.getByText("Supervision Notes")).toBeInTheDocument();
    expect(list.getByText("Parole Board Note")).toBeInTheDocument();
  });

  it("pages ten notes at a time and counts them as a range", () => {
    render(<UsIdCaseNotesSection caseNotes={makeNotes(32)} />);

    expect(screen.getByText("Body of note 0.")).toBeInTheDocument();
    expect(screen.queryByText("Body of note 10.")).not.toBeInTheDocument();
    expect(screen.getByText("1-10 of 32")).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Next page"));
    expect(screen.getByText("Body of note 10.")).toBeInTheDocument();
    expect(screen.getByText("11-20 of 32")).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Next page"));
    expect(screen.getByText("21-30 of 32")).toBeInTheDocument();

    // 32 notes leaves a short last page of 2.
    fireEvent.click(screen.getByLabelText("Last page"));
    expect(screen.getByText("Body of note 31.")).toBeInTheDocument();
    expect(screen.getByText("31-32 of 32")).toBeInTheDocument();
  });

  it("orders notes newest first regardless of the order sent", () => {
    const [newest, oldest] = makeNotes(2);
    render(<UsIdCaseNotesSection caseNotes={[oldest, newest]} />);

    const bodies = within(screen.getByTestId("us-id-case-notes-list"))
      .getAllByRole("button")
      .map((row) => row.textContent ?? "");
    expect(bodies[0]).toContain("Body of note 0.");
    expect(bodies[1]).toContain("Body of note 1.");
  });

  it("opens the clicked note in the modal", () => {
    render(<UsIdCaseNotesSection caseNotes={makeNotes(2)} />);

    fireEvent.click(screen.getByText("Body of note 1."));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Body of note 1.")).toBeInTheDocument();
    expect(within(dialog).getByText("Parole Board Note")).toBeInTheDocument();
  });

  it("narrows the list with the type filter's ONLY shortcut", () => {
    render(<UsIdCaseNotesSection caseNotes={makeNotes(30)} />);

    // 30 notes alternate type, so fifteen of each.
    expect(screen.getByText("1-10 of 30")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Filters/ }));

    // The type names the rows too, so scope to the filter's own option row.
    const notesList = screen.getByTestId("us-id-case-notes-list");
    const option = screen
      .getAllByText("Parole Board Note")
      .find((element) => !notesList.contains(element));
    if (!option) throw new Error("Expected a filter option for the type.");

    const row = option.closest("div[class]")?.parentElement;
    fireEvent.click(within(row as HTMLElement).getByText("ONLY"));

    expect(
      within(screen.getByTestId("us-id-case-notes-list")).queryByText(
        "Supervision Notes",
      ),
    ).not.toBeInTheDocument();
    expect(screen.getByText("1-10 of 15")).toBeInTheDocument();
  });

  describe("contact types", () => {
    const contactNotes: Array<ParoleCaseNote> = [
      {
        id: "c-0",
        type: "Supervision Notes",
        contactTypes: ["Face to Face", "Phone"],
        contactTypeCodes: [],
        date: "2026-03-01",
        body: "Body of face to face and phone note.",
      },
      {
        id: "c-1",
        type: "Supervision Notes",
        contactTypes: ["Phone"],
        contactTypeCodes: [],
        date: "2026-02-28",
        body: "Body of phone note.",
      },
      {
        id: "c-2",
        type: "Supervision Notes",
        contactTypes: [],
        contactTypeCodes: [],
        date: "2026-02-27",
        body: "Body of uncontacted note.",
      },
    ];

    /** Clicks ONLY on the option row in the filter menu, not the note rows. */
    function clickOnlyFor(optionLabel: string) {
      const notesList = screen.getByTestId("us-id-case-notes-list");
      const option = screen
        .getAllByText(optionLabel)
        .find((element) => !notesList.contains(element));
      if (!option) throw new Error(`Expected a filter option [${optionLabel}]`);
      const row = option.closest("div[class]")?.parentElement;
      fireEvent.click(within(row as HTMLElement).getByText("ONLY"));
    }

    it("joins the note type and contact types in the row label", () => {
      render(<UsIdCaseNotesSection caseNotes={contactNotes} />);

      const list = within(screen.getByTestId("us-id-case-notes-list"));
      expect(
        list.getByText("Supervision Notes - Face to Face, Phone"),
      ).toBeInTheDocument();
      expect(list.getByText("Supervision Notes - Phone")).toBeInTheDocument();
      expect(list.getByText("Supervision Notes")).toBeInTheDocument();
    });

    it("shows the contact type in the modal label", () => {
      render(<UsIdCaseNotesSection caseNotes={contactNotes} />);

      fireEvent.click(screen.getByText("Body of phone note."));

      expect(
        within(screen.getByRole("dialog")).getByText(
          "Supervision Notes - Phone",
        ),
      ).toBeInTheDocument();
    });

    it("offers a contact type group even when every note shares a note type", () => {
      render(<UsIdCaseNotesSection caseNotes={contactNotes} />);

      fireEvent.click(screen.getByRole("button", { name: /Filters/ }));

      expect(screen.getByText("Contact Type")).toBeInTheDocument();
      expect(screen.queryByText("Note Type")).not.toBeInTheDocument();
    });

    it("narrows to notes with the chosen contact type but keeps notes with none", () => {
      render(<UsIdCaseNotesSection caseNotes={contactNotes} />);

      fireEvent.click(screen.getByRole("button", { name: /Filters/ }));
      clickOnlyFor("Face to Face");

      expect(
        screen.getByText("Body of face to face and phone note."),
      ).toBeInTheDocument();
      expect(screen.queryByText("Body of phone note.")).not.toBeInTheDocument();
      expect(screen.getByText("Body of uncontacted note.")).toBeInTheDocument();
    });

    it("ignores the hidden note type group after clearing all filters", () => {
      render(<UsIdCaseNotesSection caseNotes={contactNotes} />);

      fireEvent.click(screen.getByRole("button", { name: /Filters/ }));
      fireEvent.click(screen.getByText("Clear all filters"));
      // The notes are all one note type, so Phone is a menu option only.
      fireEvent.click(screen.getByText("Phone"));

      expect(screen.getByText("Body of phone note.")).toBeInTheDocument();
      expect(
        screen.getByText("Body of face to face and phone note."),
      ).toBeInTheDocument();
    });
  });

  it("hides the type filter when every note shares a type", () => {
    const [onlyNote] = makeNotes(1);
    render(<UsIdCaseNotesSection caseNotes={[onlyNote]} />);

    expect(
      screen.queryByRole("button", { name: /Filters/ }),
    ).not.toBeInTheDocument();
  });

  it("toggles between clearing and selecting every type", () => {
    render(<UsIdCaseNotesSection caseNotes={makeNotes(4)} />);

    fireEvent.click(screen.getByRole("button", { name: /Filters/ }));

    // Everything starts selected, so the control offers to clear.
    fireEvent.click(screen.getByText("Clear all filters"));
    expect(
      screen.getByText("No case notes match the selected filters"),
    ).toBeInTheDocument();

    // With nothing selected it offers the reverse.
    fireEvent.click(screen.getByText("Select all filters"));
    expect(
      screen.queryByText("No case notes match the selected filters"),
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByTestId("us-id-case-notes-list")).getAllByRole(
        "button",
      ),
    ).toHaveLength(4);
  });

  describe("with the PHI report", () => {
    // Notes with Atlas note IDs, which the report keys tags on.
    const notes = makeNotes(3).map((note, i) => ({
      ...note,
      externalId: `91000${i}`,
    }));
    const tagged: CaseNotesInput = {
      rows: {
        "910001": {
          source: "ATLAS",
          fields: {
            tag: {
              value: "DISCIPLINARY",
              updatedBy: "phi@us_id.gov",
              updatedAt: new Date(2026, 1, 1),
            },
          },
        },
      },
    };

    function renderWithReport(mode: "EDIT" | "READ" = "EDIT") {
      const report: UsIdCaseNotesReport = {
        mode,
        section: resolveCaseNotes(notes, tagged),
        onTag: vi.fn().mockResolvedValue(undefined),
        onUntag: vi.fn().mockResolvedValue(undefined),
      };
      render(<UsIdCaseNotesSection caseNotes={notes} report={report} />);
      return report;
    }

    const rowFor = (body: string) =>
      screen.getByText(body).closest("button")?.parentElement as HTMLElement;

    it("asks the PHI to tag notes for the report", () => {
      renderWithReport();

      expect(screen.getByText("Recent Case Notes")).toBeInTheDocument();
      expect(
        screen.getByText(
          "Hover and select a category for notes you'd like to add to the report. Showing case notes from the last 3 years only.",
        ),
      ).toBeInTheDocument();
    });

    it("shows each note's tag from the report", () => {
      renderWithReport();

      expect(
        within(rowFor("Body of note 1.")).getByText("Disciplinary"),
      ).toBeInTheDocument();
      expect(
        within(rowFor("Body of note 0.")).queryByText("Disciplinary"),
      ).not.toBeInTheDocument();
    });

    it("tags a note with its Atlas note ID", () => {
      const { onTag } = renderWithReport();

      fireEvent.click(
        within(rowFor("Body of note 0.")).getByRole("button", {
          name: "Facility Notes",
        }),
      );

      expect(onTag).toHaveBeenCalledWith(
        expect.objectContaining({
          externalId: "910000",
          body: "Body of note 0.",
        }),
        "FACILITY",
      );
    });

    it("removes a note's tag when the PHI picks it again", () => {
      const { onUntag } = renderWithReport();

      fireEvent.click(
        within(rowFor("Body of note 1.")).getByRole("button", {
          name: "Disciplinary Notes",
        }),
      );

      expect(onUntag).toHaveBeenCalledWith("910001");
    });

    it("previews the tagged notes, grouped by tag", () => {
      renderWithReport();

      fireEvent.click(
        screen.getByRole("button", { name: "Preview Selected Notes" }),
      );

      const dialog = screen.getByRole("dialog");
      expect(
        within(dialog).getByRole("heading", { name: "Selected Case Notes" }),
      ).toBeInTheDocument();
      expect(
        within(
          within(dialog).getByRole("region", { name: "Disciplinary Notes" }),
        ).getByText("Body of note 1."),
      ).toBeInTheDocument();
    });

    it("offers no preview without the report", () => {
      render(<UsIdCaseNotesSection caseNotes={notes} />);

      expect(
        screen.queryByRole("button", { name: "Preview Selected Notes" }),
      ).not.toBeInTheDocument();
    });

    describe("keyword search", () => {
      // Notes with contact modes and Atlas's codes for them.
      const coded = makeNotes(12).map((note, i) => ({
        ...note,
        externalId: `92000${i}`,
        contactTypes: i === 0 ? ["Work History"] : ["Positive"],
        contactTypeCodes: i === 0 ? ["WRKHST"] : ["POS"],
        body: i === 0 ? "Missed a work-release shift." : note.body,
      }));

      function renderCoded() {
        render(
          <UsIdCaseNotesSection
            caseNotes={coded}
            report={{
              mode: "EDIT",
              section: resolveCaseNotes(coded, undefined),
              onTag: vi.fn(),
              onUntag: vi.fn(),
            }}
          />,
        );
      }

      const search = (text: string) =>
        fireEvent.change(screen.getByLabelText("Keyword search"), {
          target: { value: text },
        });

      it("narrows the list to notes matching the search, by text or contact mode", () => {
        renderCoded();

        search("work-release");
        expect(
          screen.getByText("Missed a work-release shift."),
        ).toBeInTheDocument();
        expect(screen.queryByText("Body of note 1.")).not.toBeInTheDocument();

        search("work history");
        expect(
          screen.getByText("Missed a work-release shift."),
        ).toBeInTheDocument();
        expect(screen.queryByText("Body of note 1.")).not.toBeInTheDocument();
      });

      it("doesn't match a contact-mode code, which the list doesn't show", () => {
        renderCoded();

        search("wrkhst");

        expect(
          screen.getByText("No case notes match the search"),
        ).toBeInTheDocument();
      });

      it("returns to the first page when the search changes", () => {
        renderCoded();

        fireEvent.click(screen.getByLabelText("Next page"));
        expect(screen.getByText("11-12 of 12")).toBeInTheDocument();

        search("body");
        expect(screen.getByText("1-10 of 11")).toBeInTheDocument();
      });

      it("says when nothing matches the search", () => {
        renderCoded();

        search("escape");

        expect(
          screen.getByText("No case notes match the search"),
        ).toBeInTheDocument();
      });

      it("has no search without the report", () => {
        render(<UsIdCaseNotesSection caseNotes={coded} />);

        expect(
          screen.queryByLabelText("Keyword search"),
        ).not.toBeInTheDocument();
      });
    });

    it("shows only the tagged notes, grouped by tag, in read mode", () => {
      renderWithReport("READ");

      expect(screen.getByText("Recent Case Notes")).toBeInTheDocument();
      const disciplinary = screen.getByRole("region", {
        name: "Disciplinary Notes",
      });
      expect(within(disciplinary).getByText("Body of note 1.")).toBeVisible();
      expect(screen.getByText("No Facility Notes")).toBeInTheDocument();
      expect(screen.queryByText("Body of note 0.")).not.toBeInTheDocument();
      expect(screen.queryByText("Body of note 2.")).not.toBeInTheDocument();
      expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
      expect(screen.queryByRole("button")).not.toBeInTheDocument();
    });

    it("marks the notes Missing in read mode when the report needs a tagged note", () => {
      render(
        <UsIdCaseNotesSection
          caseNotes={notes}
          report={{
            mode: "READ",
            section: resolveCaseNotes(notes, undefined),
            onTag: vi.fn(),
            onUntag: vi.fn(),
            tagMissing: true,
          }}
        />,
      );

      expect(screen.getByText("Missing")).toBeInTheDocument();
      expect(screen.queryByText("No Facility Notes")).not.toBeInTheDocument();
      expect(screen.queryByText("Body of note 0.")).not.toBeInTheDocument();
    });
  });
});
