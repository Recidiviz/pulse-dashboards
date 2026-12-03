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

import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { residentDetailFixture } from "../fixtures";
import { UsNvSentence } from "../types";
import { CurrentSentences } from "./CurrentSentences";

const { sentences, aggregates } = residentDetailFixture;

const enhancedSentences: UsNvSentence[] = [
  {
    sequenceNumber: 1,
    offenseDescription: "Robbery",
    offenseCode: "50137",
    statute: "NRS 200.380",
    caseNumber: "C-24-386641-1",
    minTerm: { years: 2, months: 0, days: 0 },
    maxTerm: { years: 6, months: 0, days: 0 },
    beginDate: "2024-09-15",
    jailCreditDays: 75,
    consecutiveToSequenceNumbers: [],
    isMinTermEligible: true,
    status: "ACTIVE",
    isControllingPed: true,
    isControllingPexd: true,
    felonyCategory: "B",
    offenseGroup: "Violent",
    offenseDate: "2024-06-02",
    enhancements: [
      {
        sequenceNumber: 2,
        offenseDescription: "Use of a deadly weapon",
        offenseCode: "50000",
        statute: "NRS 193.165",
        caseNumber: "C-24-386641-1",
        minTerm: { years: 1, months: 0, days: 0 },
        maxTerm: { years: 4, months: 0, days: 0 },
        beginDate: "2024-09-15",
        jailCreditDays: 0,
        consecutiveToSequenceNumbers: [1],
        isMinTermEligible: true,
        status: "PENDING",
        isControllingPed: false,
        isControllingPexd: false,
        enhancements: [],
      },
    ],
  },
];

async function click(element: HTMLElement) {
  await act(() => userEvent.click(element));
}

function sectionHeading(name: string) {
  return screen.getByRole("heading", { level: 4, name });
}

function termsOf(sentenceCard: HTMLElement) {
  return within(sentenceCard)
    .getAllByRole("definition")
    .map((value) => value.textContent);
}

describe("CurrentSentences", () => {
  it("groups sentences by status, counting each section's sentences", () => {
    render(<CurrentSentences sentences={sentences} aggregates={aggregates} />);

    expect(
      screen.getByRole("heading", { level: 3, name: "Current sentences" }),
    ).toBeInTheDocument();
    expect(sectionHeading("Active 2 sentences")).toBeInTheDocument();
    expect(sectionHeading("Discharged 1 sentence")).toBeInTheDocument();
    expect(
      screen.getByText("Possession of a controlled substance"),
    ).toBeInTheDocument();
  });

  it("puts a sentence with an unknown status in its own section", () => {
    render(
      <CurrentSentences
        sentences={[{ ...enhancedSentences[0], status: "UNKNOWN" }]}
        aggregates={[]}
      />,
    );

    expect(sectionHeading("Unknown status 2 sentences")).toBeInTheDocument();
  });

  it("outlines an aggregated group with its controlling banner", () => {
    render(<CurrentSentences sentences={sentences} aggregates={aggregates} />);

    const active = screen.getByRole("region", { name: "Active" });
    expect(
      within(active).getByText("Aggregated · Sentences 1 + 2"),
    ).toBeInTheDocument();
    expect(
      within(active).getByText("▸ Controlling sentence"),
    ).toBeInTheDocument();
  });

  it("starts the controlling sentences open and the rest collapsed", () => {
    render(<CurrentSentences sentences={sentences} aggregates={aggregates} />);

    expect(
      screen
        .getAllByRole("button", { name: /details for/ })
        .map((toggle) => toggle.getAttribute("aria-label")),
    ).toEqual([
      "Hide details for Sentence 1",
      "Hide details for Sentence 2",
      "Show details for Sentence 3",
    ]);
    expect(
      termsOf(screen.getByRole("article", { name: "Sentence 2" })),
    ).toEqual([
      "2 yrs",
      "5 yrs",
      "03/12/2024",
      "0 days",
      "Sentence 1",
      "MIN",
      "C",
      "Property",
      "08/19/2023",
    ]);
  });

  it("gathers an aggregate's sentences where its first sentence appears", () => {
    const [first, second] = sentences;
    render(
      <CurrentSentences
        sentences={[first, { ...first, sequenceNumber: 5 }, second]}
        aggregates={[
          {
            sequenceNumbers: [1, 2],
            status: "ACTIVE",
            isControllingPed: false,
            isControllingPexd: false,
          },
        ]}
      />,
    );

    const toggles = screen.getAllByRole("button", { name: /details for/ });
    expect(toggles.map((toggle) => toggle.getAttribute("aria-label"))).toEqual([
      "Show details for Sentence 1",
      "Show details for Sentence 2",
      "Show details for Sentence 5",
    ]);
    expect(screen.queryByText("▸ Controlling sentence")).toBeNull();
  });

  it("sections an aggregate by its own status", () => {
    render(
      <CurrentSentences
        sentences={[{ ...sentences[0], status: "DISCHARGED" }, sentences[1]]}
        aggregates={[{ ...aggregates[0], status: "PENDING" }]}
      />,
    );

    expect(sectionHeading("Pending 2 sentences")).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 4, name: /^Discharged/ }),
    ).toBeNull();
  });

  it("names every sentence of the aggregate a sentence follows", async () => {
    const afterAggregate = {
      ...sentences[1],
      consecutiveToSequenceNumbers: [3, 4],
    };
    render(<CurrentSentences sentences={[afterAggregate]} aggregates={[]} />);

    await click(
      screen.getByRole("button", { name: "Show details for Sentence 2" }),
    );

    expect(screen.getByText("Sentences 3, 4")).toBeInTheDocument();
  });

  it("shows a dash for offense details the sentence data doesn't have", async () => {
    render(<CurrentSentences sentences={sentences} aggregates={aggregates} />);

    await click(
      screen.getByRole("button", { name: "Show details for Sentence 3" }),
    );

    expect(
      termsOf(screen.getByRole("article", { name: "Sentence 3" })).slice(-3),
    ).toEqual(["—", "—", "—"]);
    expect(screen.queryByText("Severity")).not.toBeInTheDocument();
  });

  it("badges each sentence with its status", () => {
    render(<CurrentSentences sentences={sentences} aggregates={aggregates} />);

    for (const sequenceNumber of [1, 2]) {
      const card = screen.getByRole("article", {
        name: `Sentence ${sequenceNumber}`,
      });
      expect(within(card).getByText("Active")).toBeInTheDocument();
    }
    expect(
      within(screen.getByRole("article", { name: "Sentence 3" })).getByText(
        "Discharged",
      ),
    ).toBeInTheDocument();
  });

  it("shows an open sentence's enhancements in their own cards", () => {
    render(<CurrentSentences sentences={enhancedSentences} aggregates={[]} />);

    expect(sectionHeading("Active 2 sentences")).toBeInTheDocument();
    const enhancement = screen.getByRole("article", { name: "Enhancement 2" });
    expect(
      within(enhancement).getByText("2. Use of a deadly weapon"),
    ).toBeInTheDocument();
    expect(within(enhancement).getByText("Pending")).toBeInTheDocument();
    expect(
      within(enhancement).getByText(
        "Adds to Sentence 1 and runs consecutive to it",
      ),
    ).toBeInTheDocument();
    expect(termsOf(enhancement)).toEqual([
      "1 yr",
      "4 yrs",
      "09/15/2024",
      "0 days",
      "Sentence 1",
      "MIN",
    ]);
  });

  it("counts a collapsed sentence's enhancements instead of showing them", () => {
    render(
      <CurrentSentences
        sentences={[{ ...enhancedSentences[0], isControllingPexd: false }]}
        aggregates={[]}
      />,
    );

    expect(
      screen.getByText("NOC 50137 · NRS 200.380 · with 1 enhancement"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("article", { name: "Enhancement 2" }),
    ).not.toBeInTheDocument();
  });
});
