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
import { WorksheetTab } from "./WorksheetTab";

const [rootCount, consecutiveCount] = currentSentencesFixture.counts;

function rowNamed(label: string) {
  return within(screen.getByText(label).closest("tr") as HTMLElement);
}

describe("WorksheetTab", () => {
  it("lays a root count's calculation out line by line", () => {
    render(<WorksheetTab count={rootCount} />);

    expect(
      screen.getByRole("columnheader", { name: "Recidiviz" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "DPR" })).toBeNull();
    expect(
      rowNamed("Sentencing date").getByText("10/09/2026"),
    ).toBeInTheDocument();
    expect(rowNamed("Jail credits").getByText("47 days")).toBeInTheDocument();
    expect(
      rowNamed("Term imposed").getByText("2,557 days · 7 years"),
    ).toBeInTheDocument();
    expect(
      rowNamed("Not earned during Class 3 (30 days)").getByText("5 days"),
    ).toBeInTheDocument();
    expect(rowNamed("Forfeited").getByText("10 days")).toBeInTheDocument();
    expect(
      rowNamed("CSED · ERCD + CST").getByText("08/23/2033"),
    ).toBeInTheDocument();
  });

  it("compares the date lines with ACIS and leaves the day lines alone", () => {
    render(<WorksheetTab count={rootCount} />);

    expect(
      rowNamed("SED · 100% of sentence").getByText(
        "ACIS 07/27/2033 · 27 days earlier",
      ),
    ).toBeInTheDocument();
    expect(
      rowNamed("Term imposed").queryByText(/ACIS/),
    ).not.toBeInTheDocument();
  });

  it("starts a consecutive count from its parent's ERCD", () => {
    render(<WorksheetTab count={consecutiveCount} />);

    expect(
      rowNamed("Sentence begin · ERCD of Count 1").getByText("08/23/2032"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Jail credits")).not.toBeInTheDocument();
    expect(
      rowNamed("ERCD · SED − net credits").getByText("✓ Matches ACIS"),
    ).toBeInTheDocument();
  });

  it("shows the standard track beside the DPR track when DPR applies", () => {
    const dprCount = {
      ...rootCount,
      isDpr: true,
      worksheet: rootCount.worksheet.map((line) =>
        line.label === "ERCD · SED − net credits"
          ? { ...line, standardValue: "11/01/2032" }
          : line,
      ),
    };
    render(<WorksheetTab count={dprCount} />);

    expect(
      screen.getByRole("columnheader", { name: "Standard" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "DPR" }),
    ).toBeInTheDocument();
    const ercd = rowNamed("ERCD · SED − net credits");
    expect(ercd.getByText("11/01/2032")).toBeInTheDocument();
    expect(ercd.getByText("08/23/2032")).toBeInTheDocument();
  });
});
