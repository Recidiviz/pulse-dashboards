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

import { CriminalHistoryInput } from "~datatypes";

import { resolveCriminalHistory } from "../../../../../ParoleStore/report/criminalHistory";
import { MISSING_VALUE_TEXT } from "../report/constants";
import { AUTOSAVE_DELAY_MS } from "../report/useAutosavedText";
import { UsIdCriminalHistorySection } from "../UsIdCriminalHistorySection";

const phiEdit = <T,>(value: T) => ({
  value,
  updatedBy: "phi@us_id.gov",
  updatedAt: new Date("2026-11-16T15:00:00Z"),
});

// Ids in the order the PHI added the rows, as newPhiRowId makes them.
const ROBBERY_ID = "phi_1793800000000_a1b2c3d4";
const ESCAPE_ID = "phi_1793800060000_e5f6a7b8";
const THEFT_ID = "phi_1793800120000_c9d0e1f2";

const ROBBERY_CRIME = "1) Robbery (F)\n2) Unlawful Possession of a Firearm (F)";
const COMMENT = "The prosecutor's office opposes parole at this time.";

const CASES: CriminalHistoryInput["rows"] = {
  [ROBBERY_ID]: {
    source: "PHI",
    fields: {
      date: phiEdit("2025-02-18"),
      jurisdictionAndCaseNumber: phiEdit("Canyon County, Idaho\nCR25-08-1142"),
      crime: phiEdit(ROBBERY_CRIME),
      disposition: phiEdit("1) 10 years\n2) 5 years fixed, concurrent"),
    },
  },
  [ESCAPE_ID]: {
    source: "PHI",
    fields: { crime: phiEdit("Escape (F)") },
  },
  [THEFT_ID]: {
    source: "PHI",
    fields: {
      date: phiEdit("2011-06-30"),
      crime: phiEdit("Petit Theft"),
      disposition: phiEdit("Fines and fees"),
    },
  },
};

function renderSection({
  mode = "EDIT",
  input,
}: {
  mode?: "EDIT" | "READ";
  input?: CriminalHistoryInput;
}) {
  const onSaveText = vi.fn().mockResolvedValue(undefined);
  const onSaveProsecutorContact = vi.fn().mockResolvedValue(undefined);
  const onSaveCase = vi.fn().mockResolvedValue(undefined);
  const onRemoveCase = vi.fn(() => ({
    done: Promise.resolve(),
    undo: vi.fn().mockResolvedValue(undefined),
  }));
  render(
    <UsIdCriminalHistorySection
      mode={mode}
      history={resolveCriminalHistory(input)}
      onSaveText={onSaveText}
      onSaveProsecutorContact={onSaveProsecutorContact}
      onSaveCase={onSaveCase}
      onRemoveCase={onRemoveCase}
    />,
  );
  return { onSaveText, onSaveProsecutorContact, onSaveCase, onRemoveCase };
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

const commentBox = () =>
  screen.queryByRole("textbox", { name: "Prosecutor's comment" });

describe("UsIdCriminalHistorySection", () => {
  it("shows the empty table, the Detainers box, and the prosecutor's options before the PHI enters anything", () => {
    renderSection({});

    expect(screen.getByText("No criminal history entered")).toBeInTheDocument();
    expect(
      screen.getByLabelText("Detainers/Warrants/No Contact Orders"),
    ).toHaveAttribute("maxLength", "1000");
    expect(
      within(
        screen.getByRole("radiogroup", { name: "Prosecutor's Comments" }),
      ).getAllByRole("radio"),
    ).toHaveLength(3);
    expect(screen.queryByRole("radio", { checked: true })).toBeNull();
    expect(commentBox()).not.toBeInTheDocument();
  });

  it("tells the PHI how to mark a crime's severity in edit mode", () => {
    renderSection({});

    expect(
      screen.getByText(
        "Use (F) to denote felonies and (U) to denote crimes with unknown severity. Everything else will be considered a misdemeanor.",
      ),
    ).toBeInTheDocument();
  });

  it("explains the severity marks to a reader in read mode", () => {
    renderSection({ mode: "READ" });

    expect(
      screen.getByText(
        "Crimes listed below are misdemeanors, unless noted with a (F) for felony or (U) for an unknown severity.",
      ),
    ).toBeInTheDocument();
  });

  it("shows the cases oldest date first, with the PHI's line breaks", () => {
    renderSection({ input: { rows: CASES } });

    expect(tableRows()).toEqual([
      ["06/30/2011", MISSING_VALUE_TEXT, "Petit Theft", "Fines and fees"],
      [
        "02/18/2025",
        "Canyon County, Idaho\nCR25-08-1142",
        ROBBERY_CRIME,
        "1) 10 years\n2) 5 years fixed, concurrent",
      ],
      [
        MISSING_VALUE_TEXT,
        MISSING_VALUE_TEXT,
        "Escape (F)",
        MISSING_VALUE_TEXT,
      ],
    ]);
  });

  it("adds a case in a modal and saves its values together", async () => {
    const user = userEvent.setup();
    const { onSaveCase } = renderSection({});

    await user.click(screen.getByRole("button", { name: "Add" }));
    const dialog = screen.getByRole("dialog", { name: "Add Case" });
    // One date per case.
    expect(
      within(dialog).getAllByRole("button", { name: /^Enter Date/ }),
    ).toHaveLength(1);
    await user.type(
      within(dialog).getByRole("textbox", { name: "Crime" }),
      "Escape (F)",
    );
    await user.type(
      within(dialog).getByRole("textbox", {
        name: "Jurisdiction / Case number",
      }),
      "Ada County, Idaho",
    );
    await user.click(within(dialog).getByRole("button", { name: "Add" }));

    expect(onSaveCase).toHaveBeenCalledTimes(1);
    expect(onSaveCase).toHaveBeenCalledWith(
      expect.stringMatching(/^phi_\d{13}_/),
      { crime: "Escape (F)", jurisdictionAndCaseNumber: "Ada County, Idaho" },
    );
  });

  it("removes a case", () => {
    const { onRemoveCase } = renderSection({ input: { rows: CASES } });

    fireEvent.click(screen.getAllByRole("button", { name: "Remove Case" })[2]);

    expect(onRemoveCase).toHaveBeenCalledWith(
      expect.objectContaining({ id: ESCAPE_ID }),
    );
  });

  it("saves the answer the PHI picks about the prosecutor's office", () => {
    const { onSaveProsecutorContact } = renderSection({});

    fireEvent.click(
      screen.getByRole("radio", {
        name: "Prosecutor's office was not contacted in this case",
      }),
    );

    expect(onSaveProsecutorContact).toHaveBeenCalledWith("NOT_CONTACTED");
  });

  it("shows the saved comment directly below the answer that the office commented", () => {
    renderSection({
      input: {
        fields: {
          prosecutorContact: phiEdit("CONTACTED_WITH_COMMENT"),
          prosecutorComment: phiEdit(COMMENT),
        },
      },
    });

    const box = commentBox() as HTMLElement;
    expect(box).toHaveValue(COMMENT);
    expect(box).toHaveAttribute("maxLength", "1500");
    const [, commented, noResponse] = screen.getAllByRole("radio");
    expect(
      commented.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      box.compareDocumentPosition(noResponse) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("hides a saved comment while the PHI has picked another answer", () => {
    renderSection({
      input: {
        fields: {
          prosecutorContact: phiEdit("CONTACTED_NO_RESPONSE"),
          prosecutorComment: phiEdit(COMMENT),
        },
      },
    });

    expect(commentBox()).not.toBeInTheDocument();
  });

  describe("as the PHI types", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it("saves the Detainers box after a pause in typing", async () => {
      const { onSaveText } = renderSection({});

      const box = screen.getByLabelText("Detainers/Warrants/No Contact Orders");
      fireEvent.focus(box);
      fireEvent.change(box, {
        target: { value: "No contact order with the victim through 2030." },
      });
      await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS));

      expect(onSaveText).toHaveBeenCalledWith(
        "detainersWarrantsNoContactOrders",
        "No contact order with the victim through 2030.",
      );
    });

    it("saves the prosecutor's comment after a pause in typing", async () => {
      const { onSaveText } = renderSection({
        input: {
          fields: { prosecutorContact: phiEdit("CONTACTED_WITH_COMMENT") },
        },
      });

      const box = commentBox() as HTMLElement;
      fireEvent.focus(box);
      fireEvent.change(box, { target: { value: COMMENT } });
      await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS));

      expect(onSaveText).toHaveBeenCalledWith("prosecutorComment", COMMENT);
    });
  });

  describe("in read mode", () => {
    it("shows the cases as text, with no buttons", () => {
      renderSection({ mode: "READ", input: { rows: CASES } });

      expect(tableRows()[1]).toEqual([
        "02/18/2025",
        "Canyon County, Idaho\nCR25-08-1142",
        ROBBERY_CRIME,
        "1) 10 years\n2) 5 years fixed, concurrent",
      ]);
      expect(screen.queryByRole("button")).not.toBeInTheDocument();
    });

    it("shows the answer and the comment as text, and the missing-value text for an empty Detainers box", () => {
      renderSection({
        mode: "READ",
        input: {
          fields: {
            prosecutorContact: phiEdit("CONTACTED_WITH_COMMENT"),
            prosecutorComment: phiEdit(COMMENT),
          },
        },
      });

      expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
      expect(screen.queryByRole("radio")).not.toBeInTheDocument();
      expect(
        screen.getByText(
          "Prosecutor's office was contacted and they provided the following comment",
        ),
      ).toBeInTheDocument();
      expect(screen.getByText(COMMENT)).toBeInTheDocument();
      expect(screen.getByText(MISSING_VALUE_TEXT)).toBeInTheDocument();
    });

    it("leaves out a saved comment when the answer is another option", () => {
      renderSection({
        mode: "READ",
        input: {
          fields: {
            prosecutorContact: phiEdit("NOT_CONTACTED"),
            prosecutorComment: phiEdit(COMMENT),
          },
        },
      });

      expect(screen.queryByText(COMMENT)).not.toBeInTheDocument();
    });
  });
});
