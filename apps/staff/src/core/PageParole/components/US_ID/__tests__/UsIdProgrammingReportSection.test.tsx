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

import { ParoleDocProgram, ProgrammingInput } from "~datatypes";

import { ParoleBoardReportMode } from "../../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import { resolveProgramming } from "../../../../../ParoleStore/report/programming";
import {
  formatAtlasProgramStatus,
  UsIdProgrammingReport,
  UsIdProgrammingReportSection,
} from "../UsIdProgrammingReportSection";

vi.mock("react-hot-toast", () => ({
  default: Object.assign(vi.fn(), { dismiss: vi.fn(), error: vi.fn() }),
}));

vi.mock("../../../../../hooks/useIsMobile", () => ({
  default: () => ({ isMobile: false }),
}));

const program = (fields: Partial<ParoleDocProgram>): ParoleDocProgram => ({
  name: "Thinking for a Change",
  type: "Treatment",
  criminogenicNeed: "Antisocial Thinking",
  status: "IN_PROGRESS",
  statusRawText: "ENROLLED",
  externalId: "800101",
  referralDate: "2025-11-03",
  startDate: "2026-01-05",
  completionDate: null,
  ...fields,
});

const ENROLLED = program({ requiredForRelease: true });
const WAITLISTED = program({
  name: "Advanced Practices",
  status: "PENDING",
  statusRawText: "WAITLISTED",
  externalId: "800102",
  referralDate: "2026-02-10",
  startDate: undefined,
});
const REMOVED = program({
  name: "GED Preparation",
  status: "DISCHARGED_UNSUCCESSFUL",
  statusRawText: "REMOVED: DISCIPLINARY",
  externalId: "800103",
  startDate: "2025-03-03",
  completionDate: "2025-09-18",
});
const SUSPENDED = program({
  name: "Moral Reconation Therapy",
  status: "INTERNAL_UNKNOWN",
  statusRawText: "SUSPENDED",
  externalId: "800105",
  startDate: "2025-11-01",
});

const phiEdit = <Value,>(value: Value) => ({
  value,
  updatedBy: "phi@us_id.gov",
  updatedAt: new Date(2026, 10, 12),
});

function renderSection({
  mode = "EDIT",
  programs = [ENROLLED, WAITLISTED, REMOVED, SUSPENDED],
  input,
}: {
  mode?: ParoleBoardReportMode;
  programs?: ParoleDocProgram[];
  input?: ProgrammingInput;
} = {}) {
  const report: UsIdProgrammingReport = {
    mode,
    section: resolveProgramming(programs, input),
    onSaveRow: vi.fn().mockResolvedValue(undefined),
    onRevert: vi.fn().mockResolvedValue(undefined),
    onRemove: vi.fn(() => ({
      done: Promise.resolve(),
      undo: vi.fn().mockResolvedValue(undefined),
    })),
    onSaveComments: vi.fn().mockResolvedValue(undefined),
  };
  render(<UsIdProgrammingReportSection {...report} />);
  return report;
}

const rowFor = (name: string) =>
  screen.getByDisplayValue(name).closest("tr") as HTMLElement;

describe("formatAtlasProgramStatus", () => {
  it.each([
    ["REMOVED: DISCIPLINARY", "Removed: Disciplinary"],
    ["REMOVED FROM WAIT LIST", "Removed from Wait List"],
    ["REMOVED: MEDICAL/MENTAL HEALTH", "Removed: Medical/Mental Health"],
    ["REMOVED: NON-COMPLIANCE", "Removed: Non-Compliance"],
    ["SUSPENDED", "Suspended"],
  ])("shows %s as %s", (status, expected) => {
    expect(formatAtlasProgramStatus(status)).toBe(expected);
  });
});

describe("UsIdProgrammingReportSection", () => {
  it("shows Atlas's programs newest first, with the four columns", () => {
    renderSection();

    expect(
      screen.getAllByRole("columnheader").map((header) => header.textContent),
    ).toEqual(["Date", "Program", "Status", "Currently Assigned", ""]);
    expect(
      screen
        .getAllByRole("textbox", { name: "Program" })
        .map((box) => (box as HTMLTextAreaElement).value),
    ).toEqual([
      "Advanced Practices",
      "Thinking for a Change",
      "Moral Reconation Therapy",
      "GED Preparation",
    ]);
    expect(
      within(rowFor("Thinking for a Change")).getByRole("checkbox", {
        name: "Currently Assigned",
      }),
    ).toBeChecked();
  });

  it("shows Atlas's own status where it says more than the status", () => {
    renderSection();

    expect(
      within(rowFor("GED Preparation")).getByText("Removed: Disciplinary"),
    ).toBeInTheDocument();
    expect(
      within(rowFor("Moral Reconation Therapy")).getByRole("button", {
        name: "Status: Select",
      }),
    ).toBeInTheDocument();
    expect(
      within(rowFor("Moral Reconation Therapy")).getByText("Suspended"),
    ).toBeInTheDocument();
    // Atlas's ENROLLED would only repeat Enrolled.
    expect(
      within(rowFor("Thinking for a Change")).queryByText("Enrolled", {
        selector: "div",
      }),
    ).not.toBeInTheDocument();
  });

  it("hides Atlas's own status once the PHI picks a different status", () => {
    renderSection({
      input: {
        rows: {
          "800103": {
            source: "ATLAS",
            fields: { status: phiEdit("COMPLETED" as const) },
          },
        },
      },
    });

    expect(screen.queryByText("Removed: Disciplinary")).not.toBeInTheDocument();
    expect(
      within(rowFor("GED Preparation")).getByText("Edited"),
    ).toBeInTheDocument();
  });

  it("keeps Atlas's own status after a date change saved the status", () => {
    renderSection({
      input: {
        rows: {
          "800103": {
            source: "ATLAS",
            fields: {
              date: phiEdit("2025-09-20"),
              status: phiEdit("REMOVED" as const),
            },
          },
          // Suspended has no report status, so the date saved an empty one.
          "800105": {
            source: "ATLAS",
            fields: { date: phiEdit("2025-11-03"), status: phiEdit(null) },
          },
        },
      },
    });

    expect(
      within(rowFor("GED Preparation")).getByText("Removed: Disciplinary"),
    ).toBeInTheDocument();
    expect(
      within(rowFor("Moral Reconation Therapy")).getByText("Suspended"),
    ).toBeInTheDocument();
  });

  it("leaves a status that matches Atlas's unmarked, as after a date change saved it", () => {
    renderSection({
      input: {
        rows: {
          "800102": {
            source: "ATLAS",
            fields: {
              date: phiEdit("2026-02-12"),
              status: phiEdit("WAITLISTED" as const),
            },
          },
        },
      },
    });

    // Only the date carries the marker.
    expect(
      within(rowFor("Advanced Practices")).getAllByText("Edited"),
    ).toHaveLength(1);
    expect(
      within(rowFor("Advanced Practices")).getByRole("button", {
        name: "Date: 02/12/2026",
      }),
    ).toBeInTheDocument();
  });

  it("saves a new date with the status the row shows", async () => {
    const user = userEvent.setup();
    const { onSaveRow } = renderSection();

    await user.click(
      within(rowFor("Advanced Practices")).getByRole("button", {
        name: "Date: 02/10/2026",
      }),
    );
    await user.click(
      screen.getByRole("gridcell", { name: /February 12th, 2026/ }),
    );

    expect(onSaveRow).toHaveBeenCalledWith(
      expect.objectContaining({ id: "800102" }),
      { date: "2026-02-12", status: "WAITLISTED" },
    );
  });

  it("saves the status the PHI picks", async () => {
    const user = userEvent.setup();
    const { onSaveRow } = renderSection();

    await user.click(
      within(rowFor("Moral Reconation Therapy")).getByRole("button", {
        name: "Status: Select",
      }),
    );
    await user.click(
      within(rowFor("Moral Reconation Therapy")).getByRole("menuitem", {
        name: "Enrolled",
      }),
    );

    expect(onSaveRow).toHaveBeenCalledWith(
      expect.objectContaining({ id: "800105" }),
      { status: "ENROLLED" },
    );
  });

  it("reverts a field on its row", async () => {
    const user = userEvent.setup();
    const { onRevert } = renderSection({
      input: {
        rows: {
          "800101": {
            source: "ATLAS",
            fields: { currentlyAssigned: phiEdit(false) },
          },
        },
      },
    });

    expect(
      within(rowFor("Thinking for a Change")).getByRole("button", {
        name: "Edited. Changed by phi@us_id.gov on November 12, 2026. Atlas shows assigned.",
      }),
    ).toBeInTheDocument();

    await user.click(
      within(rowFor("Thinking for a Change")).getByRole("button", {
        name: "Revert to Atlas version",
      }),
    );

    expect(onRevert).toHaveBeenCalledWith(
      expect.objectContaining({ id: "800101" }),
      "currentlyAssigned",
    );
  });

  it("removes a program", async () => {
    const user = userEvent.setup();
    const { onRemove } = renderSection();

    await user.click(
      within(rowFor("GED Preparation")).getByRole("button", {
        name: "Remove Program",
      }),
    );

    expect(onRemove).toHaveBeenCalledWith(
      expect.objectContaining({ id: "800103" }),
    );
  });

  it("says there's no programming in Atlas, and keeps Add", () => {
    renderSection({ programs: [] });

    expect(
      screen.getByText("No programming on record in Atlas"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Add Additional Programming" }),
    ).toBeInTheDocument();
  });

  it("shows the resident's comments box", () => {
    renderSection({
      input: { fields: { residentComments: phiEdit("Wants to finish GED.") } },
    });

    const box = screen.getByLabelText("Resident's Comments");
    expect(box).toHaveValue("Wants to finish GED.");
    expect(box).toHaveAttribute("maxLength", "1500");
  });

  it("shows the programs and comments as text in read mode", () => {
    renderSection({
      mode: "READ",
      input: { fields: { residentComments: phiEdit("Wants to finish GED.") } },
    });

    expect(screen.getByText("Advanced Practices")).toBeInTheDocument();
    expect(screen.getByText("Removed: Disciplinary")).toBeInTheDocument();
    expect(screen.getByText("Wants to finish GED.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });
});
