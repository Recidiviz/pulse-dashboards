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

import { currentSentencesFixture } from "../fixtures";
import { EventLedgerTab } from "./EventLedgerTab";

const [rootCount, consecutiveCount] = currentSentencesFixture.counts;

const BEGIN_LABEL =
  "Sentence begins · sentencing date 10/09/2026 − 47 days jail credit";
const HEARING_LABEL =
  "Ticket 26-000100 · DHO: Class 3 for 30 days · 10 days forfeited";

function rowWith(label: string) {
  return within(screen.getByText(label).closest("tr") as HTMLElement);
}

describe("EventLedgerTab", () => {
  it("frames the ledger with the count's facts", () => {
    render(<EventLedgerTab count={rootCount} isRoot parentCounts={[]} />);

    const fact = (key: string) => screen.getByText(key).parentElement;
    expect(fact("SBD")).toHaveTextContent("08/23/2026");
    expect(fact("Effective date")).toHaveTextContent("10/09/2026");
    expect(fact("Jail credits")).toHaveTextContent("47 days");
    expect(fact("Term")).toHaveTextContent("2,557 days");
    expect(fact("SED")).toHaveTextContent("08/23/2033");
    expect(
      screen.getByRole("table", { name: "Count 1 event ledger" }),
    ).toBeInTheDocument();
  });

  it("walks the events with the span days and the running credits", () => {
    render(<EventLedgerTab count={rootCount} isRoot parentCounts={[]} />);

    expect(rowWith(BEGIN_LABEL).getAllByText("—").length).toBeGreaterThan(0);

    // 2026-08-23 to the hearing on 2026-10-01 is 39 days, all earning:
    // 6 credits, 3 days carried toward the next.
    const hearing = rowWith(HEARING_LABEL);
    expect(hearing.getAllByText("39")).toHaveLength(2);
    expect(hearing.getByText("6")).toBeInTheDocument();
    expect(hearing.getByText("10")).toBeInTheDocument();
    expect(hearing.getByText("3")).toBeInTheDocument();

    // The 30 Class III days earn nothing, so the credits and carry stay put.
    const resumes = rowWith(
      "Ticket 26-000100 · Class 3 ends · earning resumes",
    );
    expect(resumes.getAllByText("30")).toHaveLength(2);
    expect(resumes.getAllByText("0")).toHaveLength(2);
    expect(resumes.getByText("3")).toBeInTheDocument();

    // 12 more earning days: 51 in all, 8 credits, 3 carried, 2 this span.
    const asOf = rowWith("As of 11/12/2026");
    expect(asOf.getAllByText("12")).toHaveLength(2);
    expect(asOf.getByText("2")).toBeInTheDocument();
  });

  it("moves the release dates when a sanction forfeits credits", () => {
    render(<EventLedgerTab count={rootCount} isRoot parentCounts={[]} />);

    // 10 forfeited credits and 5 not earned under Class III: 15 days later.
    expect(rowWith(BEGIN_LABEL).getByText("08/08/2032")).toBeInTheDocument();
    expect(rowWith(HEARING_LABEL).getByText("08/23/2032")).toBeInTheDocument();
  });

  it("says a count that has not begun is not started", () => {
    render(
      <EventLedgerTab
        count={consecutiveCount}
        isRoot={false}
        parentCounts={[1]}
      />,
    );

    expect(
      screen.getByText("Not started. Begins 08/23/2032 (ERCD of Count 1)."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("names no parent for a root count that has not begun", () => {
    render(
      <EventLedgerTab
        count={{ ...rootCount, events: [] }}
        isRoot
        parentCounts={[]}
      />,
    );

    expect(
      screen.getByText("Not started. Begins 08/23/2026."),
    ).toBeInTheDocument();
  });

  it("labels the scroll frame as a region", () => {
    render(<EventLedgerTab count={rootCount} isRoot parentCounts={[]} />);

    expect(
      screen.getByRole("region", {
        name: "Count 1 event ledger, scrolls sideways",
      }),
    ).toBeInTheDocument();
  });
});
