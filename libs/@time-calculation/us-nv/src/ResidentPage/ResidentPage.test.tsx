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
import { omit } from "lodash";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { useUsNvApiClient } from "../client";
import { residentDetailFixture } from "../fixtures";
import { UsNvResidentDetail } from "../types";
import { ResidentPage } from "./ResidentPage";

vi.mock("../client", () => ({ useUsNvApiClient: vi.fn() }));

/**
 * Renders the page for fx-nv-001 with a client serving resident, or failing
 * when resident is an Error. The client stays the same across renders, as
 * the real hook's does.
 */
function renderResident(resident: UsNvResidentDetail | Error) {
  const client = {
    searchResidents: vi.fn(),
    getResident: vi.fn(() =>
      resident instanceof Error
        ? Promise.reject(resident)
        : Promise.resolve({ resident, lastSyncedDate: "2026-10-06" }),
    ),
  };
  vi.mocked(useUsNvApiClient).mockReturnValue(
    client as unknown as ReturnType<typeof useUsNvApiClient>,
  );
  render(
    <MemoryRouter initialEntries={["/timeCalculation/fx-nv-001"]}>
      <Routes>
        <Route
          path="/timeCalculation/:pseudonymizedId"
          element={<ResidentPage />}
        />
      </Routes>
    </MemoryRouter>,
  );
  return client;
}

function releaseDatesCard() {
  return screen.getByRole("region", { name: "Release dates" });
}

/** Returns the text of each release date row's cells, after the row's label. */
function releaseDateRows() {
  return within(releaseDatesCard())
    .getAllByRole("row")
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    );
}

describe("ResidentPage", () => {
  it("loads the resident in the URL and shows the info card", async () => {
    const client = renderResident(residentDetailFixture);

    expect(
      await screen.findByRole("heading", { name: "Janice Smith" }),
    ).toBeInTheDocument();
    expect(client.getResident).toHaveBeenCalledWith("fx-nv-001");
    expect(client.getResident).toHaveBeenCalledTimes(1);
    expect(screen.getByText("NDOC ID 12345")).toBeInTheDocument();
    for (const label of ["Imprisonment status", "Custody", "Facility"]) {
      expect(screen.queryByText(label)).not.toBeInTheDocument();
    }
    expect(
      screen.getByText("OSM data last synced 10/06/2026"),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toEqual([
      screen.getByRole("heading", { name: "Janice Smith" }),
    ]);
    expect(
      screen.getByRole("heading", { level: 2, name: "Sentence Management" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: "Release dates" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back" })).toHaveAttribute(
      "href",
      "/timeCalculation",
    );
  });

  it("lets a keyboard user reach the Back link and see it has focus", async () => {
    renderResident(residentDetailFixture);
    await screen.findByRole("heading", { name: "Janice Smith" });

    const backLink = screen.getByRole("link", { name: "Back" });
    await userEvent.tab();

    expect(backLink).toHaveFocus();
    // The staff app's global stylesheet removes the default focus outline
    // from links, so the link must draw its own.
    expect(backLink).toHaveStyleRule(
      "outline",
      expect.stringMatching(/^2px solid /),
      {
        modifier: ":focus-visible",
      },
    );
  });

  it("shows a dash for each field the sentence data doesn't have", async () => {
    const [sentence] = residentDetailFixture.sentences;
    renderResident({
      ...residentDetailFixture,
      imprisonmentStatus: null,
      custodyLevel: null,
      facilityName: null,
      sentences: [
        {
          ...sentence,
          offenseDescription: null,
          offenseCode: null,
          statute: null,
          caseNumber: null,
          offenderCaseId: null,
          beginDate: null,
          sentencedDate: null,
          enhancements: [],
        },
      ],
      aggregates: [],
    });

    await screen.findByRole("heading", { name: "Janice Smith" });
    expect(screen.getByText("No case number")).toBeInTheDocument();
    expect(screen.queryByText(/^NOC /)).not.toBeInTheDocument();
  });

  it("shows dashes for sentence release dates a residents file doesn't have", async () => {
    // A Modules Backend older than per-sentence dates drops their keys, so the
    // page gets sentences and aggregates without them.
    const withoutDates = <T extends object>(item: T): T =>
      omit(item, ["preSb413Dates", "sb413Dates"]) as T;
    renderResident({
      ...residentDetailFixture,
      sentences: residentDetailFixture.sentences.map(withoutDates),
      aggregates: residentDetailFixture.aggregates.map(withoutDates),
    });

    await screen.findByRole("heading", { name: "Janice Smith" });
    await userEvent.click(
      screen.getByRole("button", { name: "Show details for Sentences 1 + 2" }),
    );

    const releaseDates = within(
      screen.getByRole("article", { name: "Sentences 1 + 2" }),
    )
      .getAllByRole("group", { name: "Release dates" })
      .map((group) =>
        within(group)
          .getAllByRole("definition")
          .map((value) => value.textContent),
      );
    // Only the aggregate shows release dates, not its sentences.
    expect(releaseDates).toEqual([["—", "—", "—", "—"]]);
  });

  it("compares pre-SB 413 dates with SB 413 dates", async () => {
    renderResident(residentDetailFixture);

    expect(
      await screen.findByText("OSM data last synced 10/06/2026"),
    ).toBeInTheDocument();
    expect(
      within(releaseDatesCard()).getByText("Calculated as of 10/06/2026"),
    ).toBeInTheDocument();
    expect(releaseDateRows()).toEqual([
      ["Feb 21, 2026", "Feb 21, 2026"],
      ["Jul 2, 2027", "Jul 16, 2029↓ 745 days later than current law"],
      ["Jul 16, 2035", "Jul 26, 2036↓ 376 days later than current law"],
      ["Jul 16, 2036", "Jul 26, 2037↓ 375 days later than current law"],
    ]);
  });

  it("says None for a missing SB 413 BPED", async () => {
    renderResident({
      ...residentDetailFixture,
      sb413Dates: {
        bottomParoleEligibilityDate: {
          date: null,
          isNotApplicable: false,
          derivation: null,
        },
        paroleEligibilityDate: {
          date: "2029-07-16",
          isNotApplicable: false,
          derivation: null,
        },
        mandatoryParoleReleaseDate: {
          date: "2036-07-26",
          isNotApplicable: false,
          derivation: null,
        },
        maxDischargeDate: {
          date: "2037-07-26",
          isNotApplicable: false,
          derivation: null,
        },
      },
    });

    const card = await screen.findByRole("region", { name: "Release dates" });
    expect(within(card).getByText("None")).toBeInTheDocument();
  });

  it("says which dates a LIFE sentence rules out", async () => {
    const notApplicable = {
      date: null,
      isNotApplicable: true,
      derivation: null,
    };
    renderResident({
      ...residentDetailFixture,
      sb413Dates: {
        bottomParoleEligibilityDate: notApplicable,
        paroleEligibilityDate: {
          date: "2029-07-16",
          isNotApplicable: false,
          derivation: null,
        },
        mandatoryParoleReleaseDate: notApplicable,
        maxDischargeDate: notApplicable,
      },
    });

    const card = await screen.findByRole("region", { name: "Release dates" });
    expect(within(card).getAllByText("Not applicable")).toHaveLength(3);
  });

  it("lists calculation errors and leaves SB 413 dates uncalculated", async () => {
    renderResident({
      ...residentDetailFixture,
      calculationStatus: "CALCULATION_ERROR",
      calculationErrors: [
        "Minimum term (5 yrs) is longer than the maximum term (2 yrs). (Sentence 4)",
      ],
      sb413CalculatedDate: null,
      sb413Dates: null,
    });

    const errors = await screen.findByRole("region", {
      name: "Calculation error",
    });
    expect(
      within(errors).getByText("1 error in sentence calculation"),
    ).toBeInTheDocument();
    expect(within(errors).getAllByRole("listitem")).toHaveLength(1);
    expect(
      within(releaseDatesCard()).getAllByText("Can’t calculate"),
    ).toHaveLength(4);
    expect(
      within(releaseDatesCard()).queryByText(/Calculated as of/),
    ).not.toBeInTheDocument();
  });

  it("shows only SB 413 dates for a resident already serving under SB 413", async () => {
    renderResident({
      ...residentDetailFixture,
      isServingUnderSb413: true,
      preSb413Dates: null,
    });

    expect(
      await screen.findByText(
        "This person is already serving under SB 413, so only SB 413 dates apply.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("columnheader", { name: /Current law/ }),
    ).not.toBeInTheDocument();
    expect(releaseDateRows()[1]).toEqual(["Jul 16, 2029"]);
  });

  it("explains why a safekeeper has no dates", async () => {
    renderResident({
      ...residentDetailFixture,
      imprisonmentStatus: "SAFEKEEPER",
      calculationStatus: "NOT_APPLICABLE",
      safekeepingAgency: "U.S. Marshals Service",
      preSb413Dates: null,
      sb413CalculatedDate: null,
      sb413Dates: null,
      sentences: [],
      aggregates: [],
    });

    expect(await screen.findByRole("note")).toHaveTextContent(
      "This person is a safekeeper, held for the U.S. Marshals Service.",
    );
  });

  it("says when no sentences are recorded", async () => {
    renderResident({
      ...residentDetailFixture,
      calculationStatus: "NOT_YET_CALCULATED",
      preSb413Dates: null,
      sb413CalculatedDate: null,
      sb413Dates: null,
      sentences: [],
      aggregates: [],
    });

    expect(
      await screen.findByText("No sentences recorded yet."),
    ).toBeInTheDocument();
  });

  it("tells the user when the resident cannot be loaded", async () => {
    renderResident(new Error("boom"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This resident could not be loaded.",
    );
  });
});
