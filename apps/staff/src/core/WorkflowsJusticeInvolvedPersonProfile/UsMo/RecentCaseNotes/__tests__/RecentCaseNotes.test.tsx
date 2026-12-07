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
import ReactModal from "react-modal";
import { Mock } from "vitest";

import { Client } from "../../../../../WorkflowsStore";
import { CaseNote } from "../../../../CaseNotes";
import {
  NOTES_PAGE_SIZE,
  RecentCaseNotes,
  RecentCaseNotesView,
  truncateNoteBody,
} from "..";
import { useRecentCaseNotes } from "../useRecentCaseNotes";

vi.mock("../useRecentCaseNotes", () => ({
  useRecentCaseNotes: vi.fn(),
}));

const useRecentCaseNotesMock = useRecentCaseNotes as Mock;

const mockClient = {} as Client;

const sampleNotes: CaseNote[] = [
  {
    id: "n-1",
    source: "MOSAGI - OFFICE VISIT",
    date: new Date("2026-04-15"),
    body: "First note body — office visit went well.",
  },
  {
    id: "n-2",
    source: "MOSAGI - HOME VISIT",
    date: new Date("2026-03-20"),
    body: "Second note body — home visit completed.",
  },
  {
    id: "n-3",
    source: "MOSAGI - PHONE",
    date: new Date("2026-02-08"),
    body: "Third note body — brief phone check-in.",
  },
];

beforeAll(() => {
  ReactModal.setAppElement(document.createElement("div"));
});

describe("RecentCaseNotes", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders 3 note rows when the hook returns 3 notes", () => {
    useRecentCaseNotesMock.mockReturnValue({
      notes: sampleNotes,
      isLoading: false,
    });

    render(<RecentCaseNotes client={mockClient} />);

    expect(
      screen.getByText("First note body — office visit went well."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Second note body — home visit completed."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Third note body — brief phone check-in."),
    ).toBeInTheDocument();
    expect(screen.getByText("MOSAGI - OFFICE VISIT")).toBeInTheDocument();
    expect(screen.getByText("MOSAGI - HOME VISIT")).toBeInTheDocument();
    expect(screen.getByText("MOSAGI - PHONE")).toBeInTheDocument();
  });

  it("renders the empty-state copy when the hook returns no notes", () => {
    useRecentCaseNotesMock.mockReturnValue({ notes: [], isLoading: false });

    render(<RecentCaseNotes client={mockClient} />);

    expect(screen.getByText("No recent case notes")).toBeInTheDocument();
  });

  it("uses the singular 'note' in the subtitle when there is one note", () => {
    useRecentCaseNotesMock.mockReturnValue({
      notes: sampleNotes.slice(0, 1),
      isLoading: false,
    });

    const { container } = render(<RecentCaseNotes client={mockClient} />);

    expect(container.textContent).toContain(
      "1 most recent case note. Go to ARB to see all.",
    );
  });

  it("uses the plural 'notes' in the subtitle when there are multiple notes", () => {
    useRecentCaseNotesMock.mockReturnValue({
      notes: sampleNotes.slice(0, 2),
      isLoading: false,
    });

    const { container } = render(<RecentCaseNotes client={mockClient} />);

    expect(container.textContent).toContain(
      "2 most recent case notes. Go to ARB to see all.",
    );
  });

  describe("pagination", () => {
    // 12 notes is 3 pages: 5, 5, then 2.
    const manyNotes: CaseNote[] = Array.from({ length: 12 }, (_, i) => ({
      id: `n-${i}`,
      source: "POV",
      date: new Date(2026, 3, 30 - i),
      body: `Note body ${i}`,
    }));

    const renderedBodies = () =>
      screen.getAllByText(/^Note body \d+$/).map((el) => el.textContent);

    beforeEach(() => {
      useRecentCaseNotesMock.mockReturnValue({
        notes: manyNotes,
        isLoading: false,
      });
    });

    it("shows the first page of notes and the page counter", () => {
      render(<RecentCaseNotes client={mockClient} />);

      expect(renderedBodies()).toEqual(
        manyNotes.slice(0, NOTES_PAGE_SIZE).map((note) => note.body),
      );
      expect(screen.getByText("1 of 3")).toBeInTheDocument();
      expect(screen.getByLabelText("First page")).toBeDisabled();
      expect(screen.getByLabelText("Previous page")).toBeDisabled();
    });

    it("moves to the next page", () => {
      render(<RecentCaseNotes client={mockClient} />);

      fireEvent.click(screen.getByLabelText("Next page"));

      expect(renderedBodies()).toEqual(
        manyNotes
          .slice(NOTES_PAGE_SIZE, NOTES_PAGE_SIZE * 2)
          .map((note) => note.body),
      );
      expect(screen.getByText("2 of 3")).toBeInTheDocument();
    });

    it("shows the remaining notes on the last page", () => {
      render(<RecentCaseNotes client={mockClient} />);

      fireEvent.click(screen.getByLabelText("Last page"));

      expect(renderedBodies()).toEqual(["Note body 10", "Note body 11"]);
      expect(screen.getByText("3 of 3")).toBeInTheDocument();
      expect(screen.getByLabelText("Next page")).toBeDisabled();
    });

    it("goes back to the first page when the client changes", () => {
      const clientA = { pseudonymizedId: "client-a" } as Client;
      const clientB = { pseudonymizedId: "client-b" } as Client;
      const { rerender } = render(<RecentCaseNotes client={clientA} />);

      fireEvent.click(screen.getByLabelText("Last page"));
      expect(screen.getByText("3 of 3")).toBeInTheDocument();

      rerender(<RecentCaseNotes client={clientB} />);

      expect(screen.getByText("1 of 3")).toBeInTheDocument();
      expect(renderedBodies()[0]).toBe("Note body 0");
    });

    it("shows the last remaining page when the notes list shrinks", () => {
      // Renders the view directly: the observer wrapper skips a rerender with
      // the same client, so a new mock return value would never be read.
      const { rerender } = render(<RecentCaseNotesView notes={manyNotes} />);
      fireEvent.click(screen.getByLabelText("Last page"));

      rerender(
        <RecentCaseNotesView notes={manyNotes.slice(0, NOTES_PAGE_SIZE + 1)} />,
      );

      expect(screen.getByText("2 of 2")).toBeInTheDocument();
      expect(renderedBodies()).toEqual(["Note body 5"]);
    });

    it("hides the controls when all notes fit on one page", () => {
      useRecentCaseNotesMock.mockReturnValue({
        notes: manyNotes.slice(0, NOTES_PAGE_SIZE),
        isLoading: false,
      });

      render(<RecentCaseNotes client={mockClient} />);

      expect(screen.queryByLabelText("Next page")).not.toBeInTheDocument();
    });
  });

  it("opens the modal showing the clicked note's body", () => {
    useRecentCaseNotesMock.mockReturnValue({
      notes: sampleNotes,
      isLoading: false,
    });

    render(<RecentCaseNotes client={mockClient} />);

    const firstRowBody = screen.getByText(
      "First note body — office visit went well.",
    );
    fireEvent.click(firstRowBody);

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Case Note")).toBeInTheDocument();
    expect(
      within(dialog).getByText("First note body — office visit went well."),
    ).toBeInTheDocument();
  });

  it("closes the modal when the Close button is clicked", () => {
    useRecentCaseNotesMock.mockReturnValue({
      notes: sampleNotes,
      isLoading: false,
    });

    render(<RecentCaseNotes client={mockClient} />);

    // Click first note row's preview body (which appears in both row + later
    // modal); before opening, there's exactly one match in the document.
    fireEvent.click(
      screen.getByText("First note body — office visit went well."),
    );

    // While open, the body appears in BOTH the row preview AND the modal.
    expect(
      screen.getAllByText("First note body — office visit went well."),
    ).toHaveLength(2);

    fireEvent.click(within(screen.getByRole("dialog")).getByLabelText("Close"));

    // After close, the body should appear only once — back in the row.
    expect(
      screen.getAllByText("First note body — office visit went well."),
    ).toHaveLength(1);
  });

  it("truncates a long note body to 50 words + ellipsis in the card row, but shows the full body in the modal", () => {
    // 70 words — over the 60-word threshold, so the row preview clips to 50.
    const longBody = Array.from({ length: 70 }, (_, i) => `word${i}`).join(" ");
    useRecentCaseNotesMock.mockReturnValue({
      notes: [{ id: "long", source: "POV", date: new Date(), body: longBody }],
      isLoading: false,
    });

    render(<RecentCaseNotes client={mockClient} />);

    const expectedPreview = `${Array.from({ length: 50 }, (_, i) => `word${i}`).join(" ")}…`;
    const rowPreview = screen.getByText(expectedPreview);
    expect(rowPreview).toBeInTheDocument();

    // Clicking opens the modal with the full, untruncated body.
    fireEvent.click(rowPreview);
    expect(
      within(screen.getByRole("dialog")).getByText(longBody),
    ).toBeInTheDocument();
  });
});

describe("truncateNoteBody", () => {
  const wordsOfLength = (n: number) =>
    Array.from({ length: n }, (_, i) => `w${i}`).join(" ");

  it("returns the body unchanged at exactly the 60-word threshold", () => {
    const body = wordsOfLength(60);
    expect(truncateNoteBody(body)).toBe(body);
  });

  it("returns the body unchanged when under the threshold", () => {
    const body = wordsOfLength(10);
    expect(truncateNoteBody(body)).toBe(body);
  });

  it("clips to 50 words + an ellipsis when over the threshold", () => {
    const result = truncateNoteBody(wordsOfLength(61));
    expect(result).toBe(`${wordsOfLength(50)}…`);
    // 50 words means 49 separating spaces.
    expect(result.replace("…", "").trim().split(/\s+/)).toHaveLength(50);
  });
});
