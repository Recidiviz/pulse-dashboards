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

import { currentSentencesFixture } from "../fixtures";
import { UsAzSentenceCount } from "../types";
import { CountState } from "./countDerivations";
import { CountRow } from "./CountRow";

const { stages } = currentSentencesFixture.structure;
const [rootCount, consecutiveCount] = currentSentencesFixture.counts;

function renderRow(count: UsAzSentenceCount, state: CountState = "ACTIVE") {
  render(
    <CountRow
      count={count}
      stages={stages}
      state={state}
      isControlling={false}
    />,
  );
  return within(screen.getByRole("article", { name: `Count ${count.number}` }));
}

describe("CountRow", () => {
  it("opens to the fields with their sources, flagging jail credits ACIS disagrees on", () => {
    const row = renderRow(rootCount);
    expect(row.queryByText("Offense date")).not.toBeInTheDocument();

    fireEvent.click(row.getByRole("button", { expanded: false }));

    expect(row.getByRole("button", { expanded: true })).toBeInTheDocument();
    const info = within(row.getByLabelText("Sentence info"));
    expect(info.getByText("Offense date")).toBeInTheDocument();
    expect(info.getByText("03/13/2026")).toBeInTheDocument();
    expect(
      info.getByText("Sentencing date − jail credits"),
    ).toBeInTheDocument();
    expect(info.getByText("2,557 days · 7 years")).toBeInTheDocument();
    expect(info.getByText("47 days")).toBeInTheDocument();
    expect(
      info.getByText("ACIS: 74 days · differs from order"),
    ).toBeInTheDocument();
    expect(info.getByText("85% · yes")).toBeInTheDocument();
    expect(info.getByText("Imposed · 365 days")).toBeInTheDocument();
    expect(row.getByText("Dates for this count")).toBeInTheDocument();
    expect(row.getByText("ERCD")).toBeInTheDocument();
  });

  it("says a pending consecutive count begins on the projected ERCD of its parent", () => {
    const row = renderRow(consecutiveCount, "PENDING");
    fireEvent.click(row.getByRole("button", { expanded: false }));

    const info = within(row.getByLabelText("Sentence info"));
    expect(info.getByText("ERCD of Count 1 · projected")).toBeInTheDocument();
    expect(
      info.queryByText("ACIS: 74 days · differs from order"),
    ).not.toBeInTheDocument();
  });

  it("names the DPR track and the standard ERCD over the dates", () => {
    const row = renderRow({
      ...rootCount,
      isDpr: true,
      standardEarnedReleaseCreditDate: "2032-11-01",
    });
    fireEvent.click(row.getByRole("button", { expanded: false }));

    expect(
      row.getByText("Dates for this count · DPR · Standard ERCD 11/01/2032"),
    ).toBeInTheDocument();
    expect(row.queryByText("Standard ERCD")).not.toBeInTheDocument();
  });

  it("switches the tab under an opened count", () => {
    const row = renderRow(rootCount);
    fireEvent.click(row.getByRole("button", { expanded: false }));

    expect(row.getByRole("tab", { name: "Worksheet" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(
      row.getByRole("table", { name: "Count 1 worksheet" }),
    ).toBeInTheDocument();

    fireEvent.click(row.getByRole("tab", { name: "Event ledger" }));
    expect(
      row.getByRole("table", { name: "Count 1 event ledger" }),
    ).toBeInTheDocument();

    fireEvent.click(row.getByRole("tab", { name: "Discipline" }));
    expect(
      row.getByRole("table", { name: "Count 1 tickets" }),
    ).toBeInTheDocument();

    fireEvent.click(row.getByRole("tab", { name: "Court document" }));
    expect(
      row.getByText("The court document is not available yet."),
    ).toBeInTheDocument();
    const selectedTab = row.getByRole("tab", { selected: true });
    expect(selectedTab).toHaveAttribute(
      "aria-controls",
      row.getByRole("tabpanel").id,
    );

    fireEvent.keyDown(selectedTab, { key: "ArrowRight", code: "ArrowRight" });
    expect(row.getByRole("tab", { selected: true })).not.toBe(selectedTab);
  });
});
