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

// Lets each test choose whether credits show, whatever SHOW_CREDITS is set to.
const credits = vi.hoisted(() => ({ isShown: false }));
vi.mock("../constants", () => ({
  get SHOW_CREDITS() {
    return credits.isShown;
  },
}));

const { sentences, aggregates } = residentDetailFixture;

const enhancedSentences: UsNvSentence[] = [
  {
    sequenceNumber: 1,
    offenseDescription: "Robbery",
    offenseCode: "50137",
    statute: "NRS 200.380",
    caseNumber: "TEST-CASE-11",
    offenderCaseId: "TEST-CASE-ID-11",
    minTerm: { years: 2, months: 0, days: 0 },
    maxTerm: { years: 6, months: 0, days: 0 },
    sentenceType: "OTHER",
    beginDate: "2024-09-15",
    sentencedDate: "2024-08-25",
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
        caseNumber: "TEST-CASE-11",
        offenderCaseId: "TEST-CASE-ID-11",
        minTerm: { years: 1, months: 0, days: 0 },
        maxTerm: { years: 4, months: 0, days: 0 },
        sentenceType: "OTHER",
        beginDate: "2024-09-15",
        sentencedDate: "2024-08-25",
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

async function openAll() {
  await act(async () => {
    await Promise.all(
      screen
        .getAllByRole("button", { name: /Show details for/ })
        .map((toggle) => userEvent.click(toggle)),
    );
  });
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
  afterEach(() => {
    credits.isShown = false;
  });

  it("groups sentences by status, counting an aggregate as one sentence", () => {
    render(<CurrentSentences sentences={sentences} aggregates={aggregates} />);

    expect(
      screen.getByRole("heading", { level: 3, name: "Current sentences" }),
    ).toBeInTheDocument();
    expect(sectionHeading("Active 1 sentence")).toBeInTheDocument();
    expect(sectionHeading("Discharged 1 sentence")).toBeInTheDocument();
    expect(
      screen.getByText("3. Possession of a controlled substance"),
    ).toBeInTheDocument();
  });

  it("counts each enhancement of an aggregate's sentences as its own sentence", () => {
    const [enhancement] = enhancedSentences[0].enhancements;
    render(
      <CurrentSentences
        sentences={[
          {
            ...sentences[0],
            enhancements: [
              {
                ...enhancement,
                sequenceNumber: 4,
                consecutiveToSequenceNumbers: [1],
              },
            ],
          },
          ...sentences.slice(1),
        ]}
        aggregates={aggregates}
      />,
    );

    expect(sectionHeading("Active 2 sentences")).toBeInTheDocument();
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

  it("puts an overturned sentence in its own section with its badge", () => {
    render(
      <CurrentSentences
        sentences={[{ ...sentences[2], status: "OVERTURNED" }]}
        aggregates={[]}
      />,
    );

    expect(sectionHeading("Overturned 1 sentence")).toBeInTheDocument();
    expect(
      within(screen.getByRole("article", { name: "Sentence 3" })).getByText(
        "Overturned",
      ),
    ).toBeInTheDocument();
  });

  it("shows a collapsed sentence's number and offense, then its caption, badge and toggle", () => {
    render(<CurrentSentences sentences={sentences} aggregates={aggregates} />);

    expect(
      screen.getByRole("article", { name: "Sentence 3" }),
    ).toHaveTextContent(
      /^3\. Possession of a controlled substanceNOC 51127 · NRS 453\.336DischargedCase # TEST-CASE-08\+$/,
    );
  });

  it("shows an aggregate in one card with its controlling banner", () => {
    credits.isShown = true;
    render(<CurrentSentences sentences={sentences} aggregates={aggregates} />);

    const aggregate = screen.getByRole("article", { name: "Sentences 1 + 2" });
    expect(
      within(aggregate).getByText("Aggregated · Sentences 1 + 2"),
    ).toBeInTheDocument();
    expect(
      within(aggregate).getByText("Controlling sentence"),
    ).toBeInTheDocument();
    expect(
      within(aggregate).getByText(
        "2 sentences served as one combined term · credits apply to the total",
      ),
    ).toBeInTheDocument();
    expect(
      within(aggregate).getByText("Case # TEST-CASE-10"),
    ).toBeInTheDocument();
  });

  it("shows what an aggregate's sentences share, and the credits applied to them", async () => {
    credits.isShown = true;
    render(<CurrentSentences sentences={sentences} aggregates={aggregates} />);

    await openAll();
    const aggregate = screen.getByRole("article", { name: "Sentences 1 + 2" });
    expect(termsOf(aggregate).slice(0, 7)).toEqual([
      "Clark",
      "01/22/2024",
      "03/05/2024",
      "—",
      "03/12/2024",
      "07/02/2027",
      "07/16/2036",
    ]);
    expect(within(aggregate).queryByText("CEXD")).not.toBeInTheDocument();
    expect(
      termsOf(
        within(aggregate).getByRole("group", {
          name: "Credits applied to Sentences 1 + 2",
        }),
      ),
    ).toEqual([
      "300 days",
      "90 days",
      "840 days",
      "1,230 days",
      "Not reduced",
      "35% · 1,917 days",
      "Not reduced",
    ]);
  });

  it("hides the credits applied to an aggregate while credits are hidden", async () => {
    render(<CurrentSentences sentences={sentences} aggregates={aggregates} />);

    await openAll();
    const aggregate = screen.getByRole("article", { name: "Sentences 1 + 2" });
    expect(
      within(aggregate).getByText("2 sentences served as one combined term"),
    ).toBeInTheDocument();
    expect(
      within(aggregate).queryByText(/credits apply to the total/),
    ).not.toBeInTheDocument();
    expect(
      within(aggregate).queryByRole("group", {
        name: "Credits applied to Sentences 1 + 2",
      }),
    ).not.toBeInTheDocument();
    expect(within(aggregate).queryByText("Merit")).not.toBeInTheDocument();
    expect(
      within(aggregate).queryByText("SB 413 · NRS 209.4467"),
    ).not.toBeInTheDocument();
  });

  it("adds no landmark regions inside an open aggregate", () => {
    render(<CurrentSentences sentences={sentences} aggregates={aggregates} />);

    const aggregate = screen.getByRole("article", { name: "Sentences 1 + 2" });
    expect(within(aggregate).queryAllByRole("region")).toEqual([]);
  });

  it.each([
    [["TEST-CASE-10", null], "Case # TEST-CASE-10"],
    [["TEST-CASE-10", "TEST-CASE-98"], "Case # TEST-CASE-10, TEST-CASE-98"],
    [[null, null], "Case # —"],
  ])("lists an aggregate's case numbers %j as %s", (caseNumbers, expected) => {
    render(
      <CurrentSentences
        sentences={sentences.map((sentence, index) =>
          index < 2
            ? { ...sentence, caseNumber: caseNumbers[index] }
            : sentence,
        )}
        aggregates={aggregates}
      />,
    );

    expect(
      within(
        screen.getByRole("article", { name: "Sentences 1 + 2" }),
      ).getByText(expected),
    ).toBeInTheDocument();
  });

  it.each([
    [30.000000000000004, "30% · 1,917 days"],
    [33.333333, "33.3% · 1,917 days"],
  ])(
    "rounds an SB 413 credit percent of %s",
    async (offMaxTermPercent, expected) => {
      credits.isShown = true;
      const [aggregate] = aggregates;
      render(
        <CurrentSentences
          sentences={sentences}
          aggregates={[
            {
              ...aggregate,
              sb413Credits: {
                offMaxTermPercent,
                offMaxTermDays: 1917,
                offMinTermDays: 0,
              },
            },
          ]}
        />,
      );

      await openAll();
      expect(screen.getByText(expected)).toBeInTheDocument();
    },
  );

  it("shows a dash for each shared detail or credit an aggregate doesn't have", async () => {
    credits.isShown = true;
    const [aggregate] = aggregates;
    render(
      <CurrentSentences
        sentences={sentences}
        aggregates={[
          {
            ...aggregate,
            countyOfConviction: null,
            convictionDate: null,
            sentencingDate: null,
            paroleEligibilityDate: null,
            maxDischargeDate: null,
            currentLawCredits: null,
            sb413Credits: null,
          },
        ]}
      />,
    );

    await openAll();
    const card = screen.getByRole("article", { name: "Sentences 1 + 2" });
    expect(termsOf(card).slice(0, 7)).toEqual([
      "—",
      "—",
      "—",
      "—",
      "03/12/2024",
      "—",
      "—",
    ]);
    expect(
      termsOf(
        within(card).getByRole("group", {
          name: "Credits applied to Sentences 1 + 2",
        }),
      ),
    ).toEqual(["—", "—", "—", "—", "—", "—", "—"]);
  });

  it("starts every card collapsed, controlling or not", () => {
    render(<CurrentSentences sentences={sentences} aggregates={aggregates} />);

    expect(
      screen
        .getAllByRole("button", { name: /details for/ })
        .map((toggle) => toggle.getAttribute("aria-label")),
    ).toEqual([
      "Show details for Sentences 1 + 2",
      "Show details for Sentence 3",
    ]);
  });

  it("shows an aggregate's sentence terms once expanded", async () => {
    render(<CurrentSentences sentences={sentences} aggregates={aggregates} />);

    await openAll();
    expect(termsOf(screen.getByRole("group", { name: "Sentence 2" }))).toEqual([
      "2 yrs",
      "5 yrs",
      "03/12/2024",
      "0 days",
      "Sentence 1",
      "MIN",
      "C",
      "Property",
      "08/19/2023",
      "02/20/2024",
    ]);
  });

  it("gathers an aggregate's sentences where its first sentence appears", () => {
    const [first, second] = sentences;
    render(
      <CurrentSentences
        sentences={[first, { ...first, sequenceNumber: 5 }, second]}
        aggregates={[
          {
            ...aggregates[0],
            isControllingPed: false,
            isControllingPexd: false,
          },
        ]}
      />,
    );

    const toggles = screen.getAllByRole("button", { name: /details for/ });
    expect(toggles.map((toggle) => toggle.getAttribute("aria-label"))).toEqual([
      "Show details for Sentences 1 + 2",
      "Show details for Sentence 5",
    ]);
    expect(screen.queryByText("Controlling sentence")).toBeNull();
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

  it.each([
    ["OTHER", { years: 1, months: 0, days: 0 }, ["1 yr", "4 yrs"]],
    ["LIFE", { years: 1, months: 0, days: 0 }, ["1 yr", "Life"]],
    [
      "LWO",
      { years: 0, months: 0, days: 0 },
      ["Life/No Parole", "Life/No Parole"],
    ],
    ["DEATH", { years: 0, months: 0, days: 0 }, ["Death", "Death"]],
  ] as const)(
    "shows a %s sentence's terms",
    async (sentenceType, minTerm, expected) => {
      const maxTerm =
        sentenceType === "OTHER"
          ? { years: 4, months: 0, days: 0 }
          : { years: 0, months: 0, days: 0 };
      render(
        <CurrentSentences
          sentences={[{ ...sentences[2], sentenceType, minTerm, maxTerm }]}
          aggregates={[]}
        />,
      );

      await click(
        screen.getByRole("button", { name: "Show details for Sentence 3" }),
      );

      const card = screen.getByRole("article", { name: "Sentence 3" });
      expect(
        ["Min. term", "Max. term"].map(
          (label) =>
            within(card).getByText(label).nextElementSibling?.textContent,
        ),
      ).toEqual(expected);
    },
  );

  describe("begin date", () => {
    async function beginDateOf(overrides: Partial<UsNvSentence>) {
      const sentence = { ...sentences[1], ...overrides };
      render(<CurrentSentences sentences={[sentence]} aggregates={[]} />);
      await click(
        screen.getByRole("button", { name: "Show details for Sentence 2" }),
      );
      const label = screen.getByText("Begin date");
      return label.nextElementSibling?.textContent;
    }

    it("says the sentence hasn't started when it is pending with no begin date", async () => {
      expect(await beginDateOf({ status: "PENDING", beginDate: null })).toBe(
        "Sentence not started",
      );
    });

    it.each(["ACTIVE", "UNKNOWN"] as const)(
      "keeps the dash when a %s sentence has no begin date",
      async (status) => {
        expect(await beginDateOf({ status, beginDate: null })).toBe("—");
      },
    );

    it("shows the date when the sentence has a begin date", async () => {
      expect(
        await beginDateOf({ status: "PENDING", beginDate: "2024-09-15" }),
      ).toBe("09/15/2024");
    });
  });

  it.each([
    ["2023-11-02", "11/02/2023"],
    [null, "—"],
  ])(
    "shows a sentence's sentenced date %s as %s",
    async (sentencedDate, expected) => {
      render(
        <CurrentSentences
          sentences={[{ ...sentences[2], sentencedDate }]}
          aggregates={[]}
        />,
      );

      await click(
        screen.getByRole("button", { name: "Show details for Sentence 3" }),
      );

      const card = screen.getByRole("article", { name: "Sentence 3" });
      expect(
        within(card).getByText("Date of sentencing").nextElementSibling
          ?.textContent,
      ).toBe(expected);
    },
  );

  it("shows a dash for offense details the sentence data doesn't have", async () => {
    render(<CurrentSentences sentences={sentences} aggregates={aggregates} />);

    await click(
      screen.getByRole("button", { name: "Show details for Sentence 3" }),
    );

    expect(
      termsOf(screen.getByRole("article", { name: "Sentence 3" })).slice(-4),
    ).toEqual(["—", "—", "—", "02/20/2024"]);
    expect(screen.queryByText("Severity")).not.toBeInTheDocument();
  });

  it("badges each sentence and aggregate with its status", () => {
    render(<CurrentSentences sentences={sentences} aggregates={aggregates} />);

    expect(
      within(
        screen.getByRole("article", { name: "Sentences 1 + 2" }),
      ).getByText("Active"),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("article", { name: "Sentence 3" })).getByText(
        "Discharged",
      ),
    ).toBeInTheDocument();
  });

  it("sections and badges an aggregate by its own status", () => {
    render(
      <CurrentSentences
        sentences={sentences.slice(0, 2)}
        aggregates={[{ ...aggregates[0], status: "PENDING" }]}
      />,
    );

    expect(sectionHeading("Pending 1 sentence")).toBeInTheDocument();
    expect(
      within(
        screen.getByRole("article", { name: "Sentences 1 + 2" }),
      ).getByText("Pending"),
    ).toBeInTheDocument();
  });

  it("puts an overturned aggregate in the Overturned section", () => {
    render(
      <CurrentSentences
        sentences={sentences.slice(0, 2)}
        aggregates={[{ ...aggregates[0], status: "OVERTURNED" }]}
      />,
    );

    expect(sectionHeading("Overturned 1 sentence")).toBeInTheDocument();
    expect(
      within(
        screen.getByRole("article", { name: "Sentences 1 + 2" }),
      ).getByText("Overturned"),
    ).toBeInTheDocument();
  });

  it("shows an expanded sentence's enhancements in their own cards", async () => {
    render(<CurrentSentences sentences={enhancedSentences} aggregates={[]} />);

    await openAll();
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
