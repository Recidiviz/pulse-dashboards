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
import { UsAzSentenceCount } from "../types";
import { DisciplineTab } from "./DisciplineTab";

const [rootCount, consecutiveCount] = currentSentencesFixture.counts;

function rowWith(text: string) {
  return within(screen.getByText(text).closest("tr") as HTMLElement);
}

describe("DisciplineTab", () => {
  it("lists the tickets with the hearing's sanction and period", () => {
    render(<DisciplineTab count={rootCount} parentCounts={[]} />);

    expect(
      screen.getByRole("table", { name: "Count 1 tickets" }),
    ).toBeInTheDocument();
    const ticket = rowWith("26-000100");
    expect(ticket.getByText("09/24/2026")).toBeInTheDocument();
    expect(ticket.getAllByText("10/01/2026")).toHaveLength(1);
    expect(ticket.getByText("30")).toBeInTheDocument();
    expect(ticket.getByText("Consecutive")).toBeInTheDocument();
    expect(ticket.getByText("10/01/2026 – 10/31/2026")).toBeInTheDocument();
    expect(ticket.getByText("10 days")).toBeInTheDocument();
    expect(ticket.getByText("—")).toBeInTheDocument();
    expect(ticket.getByText("0")).toBeInTheDocument();
    expect(ticket.getByText("Count 1")).toBeInTheDocument();
  });

  it("shows a ticket as pending until its hearing", () => {
    const count: UsAzSentenceCount = {
      ...rootCount,
      tickets: [
        {
          number: "26-000200",
          violationDate: "2026-11-04",
          severity: "Major",
          hearing: null,
          restoration: null,
          rescindedDays: 0,
        },
      ],
    };
    render(<DisciplineTab count={count} parentCounts={[]} />);

    const ticket = rowWith("26-000200");
    expect(ticket.getAllByText("Pending")).toHaveLength(2);
    expect(ticket.getAllByText("—")).toHaveLength(4);
  });

  it("walks the earning periods and reconciles the totals", () => {
    render(<DisciplineTab count={rootCount} parentCounts={[]} />);

    expect(
      screen.getByText("Class 1 earns 1 day for every 6 days served"),
    ).toBeInTheDocument();

    // 39 earning days from 08/23/2026 to the hearing: 6 credits.
    const earning = rowWith("Sentence begins");
    expect(earning.getByText("08/23/2026")).toBeInTheDocument();
    expect(earning.getByText("39")).toBeInTheDocument();
    expect(earning.getByText("6")).toBeInTheDocument();

    const classIii = rowWith("26-000100 · minor violation");
    expect(classIii.getByText("Class 3 · not earning")).toBeInTheDocument();
    expect(classIii.getByText("30")).toBeInTheDocument();
    expect(classIii.getByText("0")).toBeInTheDocument();

    // 12 more earning days to the as-of date: 51 in all, 8 credits, 2 here.
    const resumed = rowWith("26-000100 · Class 3 ended");
    expect(resumed.getByText("11/12/2026 (to date)")).toBeInTheDocument();
    expect(resumed.getByText("12")).toBeInTheDocument();
    expect(resumed.getByText("2")).toBeInTheDocument();

    expect(rowWith("Days earned").getByText("51")).toBeInTheDocument();
    expect(rowWith("Days earned").getByText("8")).toBeInTheDocument();
    expect(
      rowWith("Days not earned (Class 3)").getByText("30"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Days earned 51 + not earned 30 = 81 days counted (08/23/2026 – 11/12/2026)",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Reconciled")).toBeInTheDocument();
  });

  it("flags a gap between two periods instead of calling them reconciled", () => {
    const count: UsAzSentenceCount = {
      ...rootCount,
      earningPeriods: [
        {
          startDate: "2026-01-01",
          endDateExclusive: "2026-01-13",
          status: "EARNING",
          trigger: "Sentence begins",
          isOngoing: false,
        },
        {
          startDate: "2026-01-15",
          endDateExclusive: "2026-01-26",
          status: "EARNING",
          trigger: null,
          isOngoing: true,
        },
      ],
    };
    render(<DisciplineTab count={count} parentCounts={[]} />);

    expect(screen.queryByText("Reconciled")).not.toBeInTheDocument();
    expect(
      screen.getByText("Not reconciled · 2 days unaccounted for"),
    ).toBeInTheDocument();
  });

  it("adds the out-of-custody and violator lines for a violator", () => {
    const count: UsAzSentenceCount = {
      ...rootCount,
      earningPeriods: [
        {
          startDate: "2026-01-01",
          endDateExclusive: "2026-01-13",
          status: "EARNING",
          trigger: "Sentence begins",
          isOngoing: false,
        },
        {
          startDate: "2026-01-13",
          endDateExclusive: "2026-01-23",
          status: "SUPERVISION",
          trigger: "Released on CSBD",
          isOngoing: false,
        },
        {
          startDate: "2026-01-23",
          endDateExclusive: "2026-01-26",
          status: "VIOLATOR",
          trigger: "Returned to custody",
          isOngoing: true,
        },
      ],
    };
    render(<DisciplineTab count={count} parentCounts={[]} />);

    expect(
      rowWith("Out of custody (community supervision)").getByText("10"),
    ).toBeInTheDocument();
    expect(
      rowWith("Not earning (violator return)").getByText("3"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Days earned 12 + not earned 0 + community supervision 10 + violator return 3 = 25 days counted (01/01/2026 – 01/26/2026)",
      ),
    ).toBeInTheDocument();
  });

  it("says when a count has no tickets and has not started", () => {
    render(<DisciplineTab count={consecutiveCount} parentCounts={[1]} />);

    expect(
      screen.getByText("No tickets applied to this count."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Not started. Begins 08/23/2032 (ERCD of Count 1)."),
    ).toBeInTheDocument();
  });
});
