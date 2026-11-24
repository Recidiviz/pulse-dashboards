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

import { SecurityThreatGroupInput } from "~datatypes";

import { resolveSecurityThreatGroup } from "../../../../../ParoleStore/report/institutionalHistory";
import { MISSING_VALUE_TEXT } from "../report/constants";
import { AUTOSAVE_DELAY_MS } from "../report/useAutosavedText";
import { UsIdStgSection } from "../UsIdStgSection";

const phiEdit = <T,>(value: T) => ({
  value,
  updatedBy: "phi@us_id.gov",
  updatedAt: new Date("2026-11-19T15:00:00Z"),
});

function renderReport({
  mode = "EDIT",
  affiliations,
  input,
}: {
  mode?: "EDIT" | "READ";
  affiliations?: string;
  input?: SecurityThreatGroupInput;
}) {
  const onSaveComments = vi.fn().mockResolvedValue(undefined);
  render(
    <UsIdStgSection
      // Today's Atlas value, which the report's section replaces.
      stg="Today's Group"
      report={{
        mode,
        section: resolveSecurityThreatGroup(affiliations, input),
        onSaveComments,
      }}
    />,
  );
  return onSaveComments;
}

describe("UsIdStgSection", () => {
  it("renders the STG affiliations when present", () => {
    render(<UsIdStgSection stg="Northsiders; Westside Crew" />);

    expect(
      screen.getByText("Gang / Security Threat Group (STG)"),
    ).toBeInTheDocument();
    expect(screen.getByText("Northsiders; Westside Crew")).toBeInTheDocument();
    expect(
      screen.queryByText("No STG affiliation on record."),
    ).not.toBeInTheDocument();
  });

  it("renders an empty state when there are no affiliations", () => {
    render(<UsIdStgSection stg={undefined} />);

    expect(
      screen.getByText("Gang / Security Threat Group (STG)"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("No STG affiliation on record."),
    ).toBeInTheDocument();
  });
});

describe("UsIdStgSection with the PHI report", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the report's affiliations as the status", () => {
    renderReport({ affiliations: "Northsiders; Westside Crew" });

    expect(screen.getByText("Status")).toBeInTheDocument();
    expect(screen.getByText("Northsiders; Westside Crew")).toBeInTheDocument();
    expect(screen.queryByText("Today's Group")).not.toBeInTheDocument();
  });

  it("shows None reported, and still offers the comments box, when Atlas records no affiliation", () => {
    renderReport({});

    expect(screen.getByText("None reported")).toBeInTheDocument();
    const box = screen.getByLabelText("Resident's Comments");
    expect(box).toHaveAttribute("maxLength", "1000");
    expect(box).toHaveAttribute("placeholder", "Enter notes");
  });

  it("saves the resident's comments after a pause in typing", async () => {
    const onSaveComments = renderReport({});

    const box = screen.getByLabelText("Resident's Comments");
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: "Left the group in 2022." } });
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS));

    expect(onSaveComments).toHaveBeenCalledWith("Left the group in 2022.");
  });

  it("shows the comments as text in read mode", () => {
    renderReport({
      mode: "READ",
      input: {
        fields: { residentComments: phiEdit("Left the group in 2022.") },
      },
    });

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByText("Left the group in 2022.")).toBeInTheDocument();
    expect(screen.queryByText(MISSING_VALUE_TEXT)).not.toBeInTheDocument();
  });
});
