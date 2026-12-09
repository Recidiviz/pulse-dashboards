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

import { currentSentencesFixture, residentDetailFixture } from "../fixtures";
import { UsAzResidentDetail } from "../types";
import { CurrentSentencesSection } from "./CurrentSentencesSection";

function renderWith(overrides: Partial<UsAzResidentDetail>) {
  return render(
    <CurrentSentencesSection
      resident={{ ...residentDetailFixture, ...overrides }}
    />,
  );
}

describe("CurrentSentencesSection", () => {
  it("draws the structure strip with its line and note", () => {
    renderWith({});

    const strip = within(screen.getByLabelText("Sentence structure"));
    expect(strip.getAllByText(/^Count \d$/)).toHaveLength(3);
    expect(strip.getByText("∥ concurrent")).toBeInTheDocument();
    expect(
      screen.getByText("Count 1 → (Count 2 ∥ Count 3)"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Count 2 is the controlling sentence. Each later count begins on the ERCD of the count before it.",
      ),
    ).toBeInTheDocument();
  });

  it("groups the counts by whether they have begun on the as-of date", () => {
    renderWith({});

    expect(
      screen.getByRole("heading", { name: "Active · 1 sentence" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Pending · 2 sentences" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/^Completed/)).not.toBeInTheDocument();

    const second = within(screen.getByRole("article", { name: "Count 2" }));
    expect(second.getByText("Pending")).toBeInTheDocument();
    expect(second.getByText("Controlling sentence")).toBeInTheDocument();
    expect(
      second.getByText("Concurrent with Count 3 · consecutive to Count 1"),
    ).toBeInTheDocument();
    expect(second.getByText("Case # CR2025-100000-001")).toBeInTheDocument();
    expect(
      second.getByText("A.R.S. 13-3407(A)(1) · Class 4"),
    ).toBeInTheDocument();
  });

  it("marks a count completed once its release date has passed, unless a violator", () => {
    const [first] = currentSentencesFixture.counts;
    const served = {
      structure: { stages: [[1]], controllingCount: 1 },
      counts: [{ ...first, dates: { ...first.dates, ERCD: "2026-04-22" } }],
    };
    const { unmount } = renderWith({ sentences: served });
    expect(
      screen.getByRole("heading", { name: "Completed · 1 sentence" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Single count · Count 1 is the controlling sentence."),
    ).toBeInTheDocument();
    unmount();

    renderWith({
      sentences: served,
      violator: {
        text: "Community supervision violator · revoked 09/02/2026",
        revokedOn: "2026-09-02",
        returnedOn: "2026-09-10",
        countNumber: 1,
      },
    });
    expect(
      screen.getByRole("heading", { name: "Active · 1 sentence" }),
    ).toBeInTheDocument();
  });

  it("shows the era, 85%, and DPR chips a count carries", () => {
    const [first] = currentSentencesFixture.counts;
    renderWith({
      sentences: {
        structure: { stages: [[1]], controllingCount: 1 },
        counts: [{ ...first, isDpr: true }],
      },
    });

    const row = within(screen.getByRole("article", { name: "Count 1" }));
    expect(row.getByText("TIS C")).toBeInTheDocument();
    expect(row.getByText("85%")).toBeInTheDocument();
    expect(row.getByText("DPR")).toBeInTheDocument();
    expect(row.queryByText("Pending")).not.toBeInTheDocument();
  });
});
