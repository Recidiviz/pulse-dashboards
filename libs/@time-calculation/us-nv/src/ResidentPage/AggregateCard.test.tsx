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

import { residentDetailFixture } from "../fixtures";
import { AggregateCard } from "./AggregateCard";

const {
  sentences: [sentence],
  aggregates: [aggregate],
} = residentDetailFixture;

function renderAggregateOf(sentenceCount: number) {
  const sequenceNumbers = Array.from(
    { length: sentenceCount },
    (_, index) => index + 1,
  );
  render(
    <AggregateCard
      aggregate={{ ...aggregate, sequenceNumbers }}
      sentences={sequenceNumbers.map((sequenceNumber) => ({
        ...sentence,
        sequenceNumber,
      }))}
      includeSentencedDate={false}
    />,
  );
  return screen.getByRole("article", {
    name: `Sentences ${sequenceNumbers.join(" + ")}`,
  });
}

describe("AggregateCard", () => {
  it("labels the pill of an aggregate of 4 sentences with their numbers", () => {
    const card = renderAggregateOf(4);

    expect(within(card).getByText("1+2+3+4")).toBeInTheDocument();
    expect(within(card).queryByText(/Aggregated$/)).toBeNull();
  });

  it.each([5, 12])(
    "labels the pill of an aggregate of %i sentences with the count",
    (sentenceCount) => {
      const card = renderAggregateOf(sentenceCount);

      expect(
        within(card).getByText(`${sentenceCount} Aggregated`),
      ).toBeInTheDocument();
      expect(within(card).queryByText(/^\d+(\+\d+)+$/)).toBeNull();
    },
  );

  it("keeps every sentence number in the title when the pill shows the count", () => {
    const card = renderAggregateOf(12);

    expect(
      within(card).getByText(
        "Aggregated · Sentences 1 + 2 + 3 + 4 + 5 + 6 + 7 + 8 + 9 + 10 + 11 + 12",
      ),
    ).toBeInTheDocument();
  });
});
