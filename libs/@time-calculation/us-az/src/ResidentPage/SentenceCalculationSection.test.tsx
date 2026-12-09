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

import { calculationFixture, residentDetailFixture } from "../fixtures";
import { UsAzCalculatedDate, UsAzResidentDetail } from "../types";
import { SentenceCalculationSection } from "./SentenceCalculationSection";

function renderWith(overrides: Partial<UsAzResidentDetail>) {
  return render(
    <SentenceCalculationSection
      resident={{ ...residentDetailFixture, ...overrides }}
    />,
  );
}

/** The table row for the date whose label this is, not the headline above the table. */
function rowNamed(label: string) {
  const rows = screen.getAllByRole("row");
  const row = rows.find((r) => within(r).queryByText(label) !== null);
  if (!row) throw new Error(`No table row labeled [${label}]`);
  return within(row);
}

describe("SentenceCalculationSection", () => {
  it("shows the earliest release, the as-of dates, and one row per date", () => {
    renderWith({});

    expect(
      screen.getByRole("heading", { name: "Sentence calculation" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Calculated as of 11/12/2026 · ACIS synced 11/12/2026"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Earliest release · Tentative"),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(6);
    expect(screen.getByText("ERCD − 77 days")).toBeInTheDocument();

    const stp = rowNamed("Standard transition (STP)");
    expect(stp.getByText("Tentative")).toBeInTheDocument();
    expect(stp.getByText("12/10/2029")).toBeInTheDocument();
    expect(stp.getByText("✓ Matches ACIS")).toBeInTheDocument();
    expect(screen.queryByText("DPR (applies)")).not.toBeInTheDocument();
  });

  it("shows ACIS's date and the difference when the dates disagree", () => {
    const dates: UsAzCalculatedDate[] = calculationFixture.dates.map((row) =>
      row.key === "SED" ? { ...row, acisDate: "2030-11-23" } : row,
    );
    renderWith({ calculation: { ...calculationFixture, dates } });

    expect(
      rowNamed("Sentence expiration (SED)").getByText(
        "ACIS 11/23/2030 · 27 days earlier",
      ),
    ).toBeInTheDocument();
  });

  it("flags a date ACIS has when we have none", () => {
    const dates: UsAzCalculatedDate[] = calculationFixture.dates.map((row) =>
      row.key === "STP"
        ? { ...row, status: "NOT_ELIGIBLE", date: null, acisDate: "2029-12-10" }
        : row,
    );
    renderWith({ calculation: { ...calculationFixture, dates } });

    expect(
      rowNamed("Standard transition (STP)").getByText(
        "ACIS 12/10/2029 · no Recidiviz date",
      ),
    ).toBeInTheDocument();
  });

  it("adds the DPR column and the standard date when the DPR track applies", () => {
    const dates: UsAzCalculatedDate[] = calculationFixture.dates.map((row) =>
      row.key === "ERCD"
        ? {
            ...row,
            date: "2028-02-07",
            standardDate: "2028-06-29",
            acisDate: "2028-02-07",
          }
        : { ...row, standardDate: row.date },
    );
    renderWith({
      calculation: { ...calculationFixture, isDprApplied: true, dates },
    });

    expect(
      screen.getByRole("columnheader", { name: "Standard" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "DPR (applies)" }),
    ).toBeInTheDocument();
    const ercd = rowNamed("Earned release credit (ERCD)");
    expect(ercd.getByText("06/29/2028")).toBeInTheDocument();
    expect(ercd.getByText("02/07/2028")).toBeInTheDocument();
    expect(ercd.getByText("✓ Matches ACIS")).toBeInTheDocument();
  });

  it("shows a violator's dates as not applicable, released, passed, and projected", () => {
    const statuses = {
      STP: "NOT_APPLICABLE",
      CSBD: "RELEASED",
      ERCD: "PASSED",
      CSED: "CALCULATED",
      SED: "PROJECTED_RELEASE",
    } as const;
    const dates: UsAzCalculatedDate[] = calculationFixture.dates.map((row) => ({
      ...row,
      status: statuses[row.key],
      date: row.key === "STP" ? null : row.date,
      acisDate: row.key === "STP" ? null : row.acisDate,
    }));
    renderWith({
      earliestRelease: {
        ...residentDetailFixture.earliestRelease,
        type: "SED",
        label: "Sentence expiration (SED)",
        date: "2030-12-20",
        status: "PROJECTED_RELEASE",
        note: "Community supervision revoked 09/02/2026.",
      },
      calculation: { ...calculationFixture, dates },
    });

    expect(
      screen.getByText("Earliest release · Projected release"),
    ).toBeInTheDocument();
    const stp = rowNamed("Standard transition (STP)");
    expect(stp.getByText("Not applicable")).toBeInTheDocument();
    expect(stp.getAllByText("—")).toHaveLength(2);
    expect(
      rowNamed("Community supervision begin (CSBD)").getByText("Released"),
    ).toBeInTheDocument();
    expect(
      rowNamed("Earned release credit (ERCD)").getByText("Passed"),
    ).toBeInTheDocument();
    expect(
      rowNamed("Sentence expiration (SED)").getByText("Projected release"),
    ).toBeInTheDocument();
  });

  it("prints why a date is missing when the resident is not eligible for it", () => {
    const dates: UsAzCalculatedDate[] = calculationFixture.dates.map((row) =>
      row.key === "STP"
        ? { ...row, status: "NOT_ELIGIBLE", date: null, acisDate: null }
        : row,
    );
    renderWith({ calculation: { ...calculationFixture, dates } });

    const stp = rowNamed("Standard transition (STP)");
    // Once as the status pill, once where the date would be.
    expect(stp.getAllByText("Not eligible")).toHaveLength(2);
  });

  it("switches from the table to the cards and back", () => {
    renderWith({});

    expect(screen.getByRole("table")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cards" }));

    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cards" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByText("Standard transition")).toBeInTheDocument();
    expect(screen.getByText("Sentence expiration")).toBeInTheDocument();
    expect(screen.getAllByText("✓ Matches ACIS")).toHaveLength(5);
    const earliestCard = screen.getByText("Earliest release").parentElement;
    expect(earliestCard).toHaveTextContent("STP");
    expect(earliestCard).toHaveTextContent("12/10/2029");

    fireEvent.click(screen.getByRole("button", { name: "Table" }));
    expect(screen.getByRole("table")).toBeInTheDocument();
  });

  it("reveals the eligibility checklists under the dates", () => {
    renderWith({});
    expect(screen.queryByText("STP eligibility")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Show eligibility" }));
    expect(screen.getByText("STP eligibility")).toBeInTheDocument();
  });

  it("shows the DPR date with the standard date under it in the cards", () => {
    const dates: UsAzCalculatedDate[] = calculationFixture.dates.map((row) =>
      row.key === "ERCD"
        ? { ...row, date: "2028-02-07", standardDate: "2028-06-29" }
        : { ...row, standardDate: row.date },
    );
    renderWith({
      calculation: { ...calculationFixture, isDprApplied: true, dates },
    });
    fireEvent.click(screen.getByRole("button", { name: "Cards" }));

    expect(screen.getByText("ERCD · DPR")).toBeInTheDocument();
    expect(screen.getByText("02/07/2028")).toBeInTheDocument();
    expect(screen.getByText("Standard: 06/29/2028")).toBeInTheDocument();
  });
});
