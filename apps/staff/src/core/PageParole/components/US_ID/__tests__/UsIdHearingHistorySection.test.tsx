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
import userEvent from "@testing-library/user-event";

import { HearingHistoryInput, ParoleHearingHistoryEntry } from "~datatypes";

import { resolveHearingHistory } from "../../../../../ParoleStore/report/hearingHistory";
import {
  HEARING_OUTCOME_MAX_LENGTH,
  HEARING_TYPE_MAX_LENGTH,
  UsIdHearingHistorySection,
} from "../UsIdHearingHistorySection";

function hearing(
  fields: Partial<ParoleHearingHistoryEntry>,
): ParoleHearingHistoryEntry {
  return {
    hearingDate: "2018-01-15",
    hearingType: "Regular Hearing",
    hearingDecision: "Parole granted",
    ...fields,
  };
}

describe("UsIdHearingHistorySection", () => {
  it("renders each hearing's month, type and decision in the order given", () => {
    render(
      <UsIdHearingHistorySection
        hearingHistory={[
          hearing({
            hearingDate: "2019-11-20",
            hearingType: "Revocation Hearing",
            hearingDecision: "Parole revoked",
          }),
          hearing({}),
        ]}
      />,
    );

    expect(screen.getByText("Hearing History")).toBeInTheDocument();
    const items = screen.getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "11/2019Revocation HearingParole revoked",
      "1/2018Regular HearingParole granted",
    ]);
  });

  it("omits the decision line when a hearing has no decision", () => {
    render(
      <UsIdHearingHistorySection
        hearingHistory={[hearing({ hearingDecision: undefined })]}
      />,
    );

    const item = screen.getByRole("listitem");
    expect(within(item).getByText("Regular Hearing")).toBeInTheDocument();
    expect(item.textContent).toBe("1/2018Regular Hearing");
  });

  it("renders two hearings that differ only by subtype without a duplicate key warning", () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    render(
      <UsIdHearingHistorySection
        hearingHistory={[
          hearing({ hearingSubtype: "Initial" }),
          hearing({ hearingSubtype: "Reconsideration" }),
        ]}
      />,
    );

    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("renders two hearings that differ only by ID without a duplicate key warning", () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    render(
      <UsIdHearingHistorySection
        hearingHistory={[
          hearing({ externalId: "930101" }),
          hearing({ externalId: "930102" }),
        ]}
      />,
    );

    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("shows an empty state when there are no hearings", () => {
    render(<UsIdHearingHistorySection hearingHistory={[]} />);

    expect(screen.getByText("Hearing History")).toBeInTheDocument();
    expect(
      screen.getByText("No hearing history on record"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
  });
});

describe("UsIdHearingHistorySection with the PHI report", () => {
  const ATLAS_HEARINGS: ParoleHearingHistoryEntry[] = [
    {
      externalId: "930101",
      hearingDate: "2018-01-15",
      hearingType: "Hearing",
      hearingDecision: "Grant Parole",
    },
    {
      externalId: "930102",
      hearingDate: "2019-11-20",
      hearingType: "Hearing",
      hearingDecision: "Deny Parole & Pass to FTRD",
    },
  ];
  const CORRECTED_OUTCOME = "Denied, passed to the full term release date";

  const phiEdit = <T,>(value: T) => ({
    value,
    updatedBy: "phi@us_id.gov",
    updatedAt: new Date("2026-11-18T15:00:00Z"),
  });

  const correctedInput = (
    fields: NonNullable<HearingHistoryInput["rows"]>[string]["fields"],
  ): HearingHistoryInput => ({
    rows: {
      "930102": {
        source: "ATLAS",
        atlasLabel: "11/2019, Hearing, Deny Parole & Pass to FTRD",
        fields,
      },
    },
  });

  function renderReport({
    mode = "EDIT",
    hearings = ATLAS_HEARINGS,
    input,
  }: {
    mode?: "EDIT" | "READ";
    hearings?: ParoleHearingHistoryEntry[];
    input?: HearingHistoryInput;
  } = {}) {
    const section = resolveHearingHistory(hearings, input);
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onRevert = vi.fn().mockResolvedValue(undefined);
    const onRemove = vi.fn(() => ({
      done: Promise.resolve(),
      undo: vi.fn().mockResolvedValue(undefined),
    }));
    render(
      <UsIdHearingHistorySection
        hearingHistory={hearings}
        report={{ mode, section, onSave, onRevert, onRemove }}
      />,
    );
    return { section, onSave, onRevert, onRemove };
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

  it("shows each hearing's month, type, and outcome, with no buttons in read mode", () => {
    renderReport({ mode: "READ" });

    expect(
      screen.getAllByRole("columnheader").map((cell) => cell.textContent),
    ).toEqual(["Date", "Hearing type", "Outcome"]);
    expect(tableRows()).toEqual([
      ["1/2018", "Hearing", "Grant Parole"],
      ["11/2019", "Hearing", "Deny Parole & Pass to FTRD"],
    ]);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("shows the empty state, and keeps Add, when there are no hearings", () => {
    renderReport({ hearings: [] });

    expect(
      screen.getByText("No prior hearings on record in Atlas"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add" })).toBeInTheDocument();
  });

  it("adds a hearing in a modal under a new PHI row", async () => {
    const user = userEvent.setup();
    const { onSave } = renderReport();

    await user.click(screen.getByRole("button", { name: "Add" }));
    const dialog = screen.getByRole("dialog", { name: "Add Hearing" });
    const typeInput = within(dialog).getByRole("textbox", {
      name: "Hearing type",
    });
    const outcomeInput = within(dialog).getByRole("textbox", {
      name: "Outcome",
    });
    expect(typeInput).toHaveAttribute(
      "maxLength",
      String(HEARING_TYPE_MAX_LENGTH),
    );
    expect(outcomeInput).toHaveAttribute(
      "maxLength",
      String(HEARING_OUTCOME_MAX_LENGTH),
    );
    await user.type(typeInput, "Self-Initiated Parole Reconsideration");
    await user.type(outcomeInput, "Denied");
    await user.click(within(dialog).getByRole("button", { name: "Add" }));

    expect(onSave).toHaveBeenCalledWith(
      {
        id: expect.stringMatching(/^phi_\d{13}_/),
        status: "ADDED_BY_PHI",
        label: null,
      },
      {
        hearingType: "Self-Initiated Parole Reconsideration",
        outcome: "Denied",
      },
    );
  });

  it("saves only the value the PHI changed on a hearing from Atlas, with the hearing's row", async () => {
    const user = userEvent.setup();
    const { section, onSave } = renderReport();

    await user.click(
      screen.getAllByRole("button", { name: "Edit Hearing" })[1],
    );
    const dialog = screen.getByRole("dialog", { name: "Edit Hearing" });
    const outcomeInput = within(dialog).getByRole("textbox", {
      name: "Outcome",
    });
    await user.clear(outcomeInput);
    await user.type(outcomeInput, CORRECTED_OUTCOME);
    await user.click(within(dialog).getByRole("button", { name: "Save" }));

    expect(onSave).toHaveBeenCalledWith(section.rows[1], {
      outcome: CORRECTED_OUTCOME,
    });
  });

  it("marks an outcome the PHI corrected with what Atlas shows, and reverts it", () => {
    const { section, onRevert } = renderReport({
      input: correctedInput({ outcome: phiEdit(CORRECTED_OUTCOME) }),
    });

    expect(screen.getByText(CORRECTED_OUTCOME)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^Edited\./ }),
    ).toHaveAccessibleName(
      "Edited. Changed by phi@us_id.gov on November 18, 2026. Atlas shows Deny Parole & Pass to FTRD.",
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Revert to Atlas version" }),
    );

    expect(onRevert).toHaveBeenCalledWith(section.rows[1], "outcome");
  });

  it("words Atlas's date the way the list shows it in the Edited tooltip", () => {
    renderReport({ input: correctedInput({ date: phiEdit("2019-12") }) });

    expect(
      screen.getByRole("button", { name: /^Edited\./ }),
    ).toHaveAccessibleName(expect.stringContaining("Atlas shows 11/2019."));
  });

  it("removes a hearing", () => {
    const { section, onRemove } = renderReport();

    fireEvent.click(
      screen.getAllByRole("button", { name: "Remove Hearing" })[0],
    );

    expect(onRemove).toHaveBeenCalledWith(section.rows[0]);
  });

  it("shows a hearing that's no longer in Atlas under its saved label", () => {
    renderReport({
      hearings: ATLAS_HEARINGS.slice(0, 1),
      input: correctedInput({ outcome: phiEdit(CORRECTED_OUTCOME) }),
    });

    expect(
      screen.getByText("11/2019, Hearing, Deny Parole & Pass to FTRD"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("No longer in Atlas. Your entries are saved."),
    ).toBeInTheDocument();
  });
});
