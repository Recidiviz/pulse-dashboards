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

import { eligibilityChecklistsFixture } from "../fixtures";
import { UsAzEligibilityChecklist, UsAzViolatorStatus } from "../types";
import { EligibilityChecklists } from "./EligibilityChecklists";

const violatorFixture: UsAzViolatorStatus = {
  text: "Community supervision violator · revoked 09/02/2026",
  revokedOn: "2026-09-02",
  returnedOn: "2026-09-10",
  countNumber: 1,
};

function renderWith({
  checklists = eligibilityChecklistsFixture,
  violator = null,
}: {
  checklists?: UsAzEligibilityChecklist[];
  violator?: UsAzViolatorStatus | null;
}) {
  return render(
    <EligibilityChecklists checklists={checklists} violator={violator} />,
  );
}

function openChecklists() {
  fireEvent.click(screen.getByRole("button", { name: "Show eligibility" }));
}

describe("EligibilityChecklists", () => {
  it("starts closed and opens on click", () => {
    renderWith({});
    const toggle = screen.getByRole("button", { name: "Show eligibility" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("STP eligibility")).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(
      screen.getByRole("button", { name: "Hide eligibility" }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("STP eligibility")).toBeInTheDocument();
    expect(screen.getByText("CSBD eligibility")).toBeInTheDocument();
  });

  it("derives each checklist's status, tally, and summary from its conditions", () => {
    renderWith({});
    openChecklists();

    const stp = within(screen.getByRole("region", { name: "STP eligibility" }));
    expect(stp.getByText("Tentative")).toBeInTheDocument();
    expect(stp.getByText("1 met · 1 pending")).toBeInTheDocument();
    expect(stp.getByRole("img", { name: "Pending" })).toBeInTheDocument();
    expect(
      stp.getByText(
        "Pending: Transition agreement — Not yet signed · Owner: CO III",
      ),
    ).toBeInTheDocument();

    const csbd = within(
      screen.getByRole("region", { name: "CSBD eligibility" }),
    );
    expect(csbd.getByText("Eligible")).toBeInTheDocument();
    expect(csbd.getByText("1 met · 0 pending")).toBeInTheDocument();
    expect(csbd.queryByText(/^Pending:/)).not.toBeInTheDocument();
  });

  it("reads not eligible and counts the not-met conditions when one fails", () => {
    const [stp] = eligibilityChecklistsFixture;
    renderWith({
      checklists: [
        {
          ...stp,
          conditions: [
            ...stp.conditions,
            {
              label: "No active detainers",
              result: "ICE detainer lodged 03/04/2026",
              outcome: "NOT_MET",
              source: "ACIS detainers",
            },
          ],
        },
      ],
    });
    openChecklists();

    expect(screen.getByText("Not eligible")).toBeInTheDocument();
    expect(
      screen.getByText("1 met · 1 pending · 1 not met"),
    ).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Not met" })).toBeInTheDocument();
    expect(
      screen.getByText(
        "Not met: No active detainers — ICE detainer lodged 03/04/2026 · Pending: Transition agreement — Not yet signed · Owner: CO III",
      ),
    ).toBeInTheDocument();
  });

  it("separates the items in a group with semicolons", () => {
    const [stp] = eligibilityChecklistsFixture;
    renderWith({
      checklists: [
        {
          ...stp,
          conditions: [
            ...stp.conditions,
            {
              label: "Custody medium or lower",
              result: "Pending · reception classification",
              outcome: "PENDING",
              source: "ACIS classification",
            },
          ],
        },
      ],
    });
    openChecklists();

    expect(
      screen.getByText(
        "Pending: Transition agreement — Not yet signed; Custody — Pending · reception classification · Owner: CO III",
      ),
    ).toBeInTheDocument();
  });

  it("says when a resident has no checklists yet", () => {
    renderWith({ checklists: [] });
    openChecklists();

    expect(
      screen.getByText("No eligibility checklists yet."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it("shows a violator the note that early release does not apply", () => {
    renderWith({ checklists: [], violator: violatorFixture });
    openChecklists();

    expect(
      screen.getByText(
        "Early release eligibility (STP, CSBD) does not apply: community supervision revoked 09/02/2026. Resident serves to sentence expiration.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });
});
