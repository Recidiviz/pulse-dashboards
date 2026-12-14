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

function caseSection(name: string) {
  return screen.getByRole("region", { name });
}

/** Returns the line under a case's title that counts its sentences. */
function caseSummary(caseName: string) {
  return within(caseSection(caseName)).getByText(/^\d+ sentences?$/)
    .textContent;
}

/** Returns the names of a case's sentence and aggregate cards, in order. */
function cardNames(caseName: string) {
  return within(caseSection(caseName))
    .getAllByRole("article")
    .map((card) => card.getAttribute("aria-label"));
}

/** Returns the case number shown for each sentence of the open aggregate 1 + 2. */
function memberCaseNumbers() {
  return ["Sentence 1", "Sentence 2"].map(
    (name) =>
      within(screen.getByRole("group", { name })).getByText(/^Case #/)
        .textContent,
  );
}

/** Returns a copy of the sentence moved into the case of another sentence. */
function inCaseOf(sentence: UsNvSentence, other: UsNvSentence): UsNvSentence {
  return {
    ...sentence,
    caseNumber: other.caseNumber,
    offenderCaseId: other.offenderCaseId,
  };
}

/** Returns a copy of the sentence in no known case. */
function inNoCase(sentence: UsNvSentence): UsNvSentence {
  return { ...sentence, caseNumber: null, offenderCaseId: null };
}

function termsOf(sentenceCard: HTMLElement) {
  return within(sentenceCard)
    .getAllByRole("definition")
    .map((value) => value.textContent);
}

/**
 * Returns the release dates a card shows for its own sentence or aggregate:
 * the current-law PED and PEXD, then the SB 413 PED and PEXD.
 */
function releaseDatesOf(card: HTMLElement) {
  const [releaseDates] = within(card).getAllByRole("group", {
    name: "Release dates",
  });
  return termsOf(releaseDates);
}

describe("CurrentSentences", () => {
  afterEach(() => {
    credits.isShown = false;
  });

  it("counts an aggregate as one sentence of its case", () => {
    render(<CurrentSentences sentences={sentences} aggregates={aggregates} />);

    expect(
      screen.getByRole("heading", { level: 3, name: "Current sentences" }),
    ).toBeInTheDocument();
    expect(caseSummary("Case TEST-CASE-10")).toBe("1 sentence");
  });

  it("puts each case's sentences in their own section, titled with its case number", () => {
    render(<CurrentSentences sentences={sentences} aggregates={aggregates} />);

    expect(
      screen
        .getAllByRole("region", { name: /^Case / })
        .map((section) => section.getAttribute("aria-label")),
    ).toEqual(["Case TEST-CASE-10", "Case TEST-CASE-08"]);
    expect(
      screen
        .getAllByRole("heading", { level: 4 })
        .map((heading) => heading.textContent),
    ).toEqual(["Case # TEST-CASE-10", "Case # TEST-CASE-08"]);
    expect(cardNames("Case TEST-CASE-10")).toEqual(["Sentences 1 + 2"]);
  });

  it("shows every case's cards, with no toggle for the case", () => {
    render(<CurrentSentences sentences={sentences} aggregates={aggregates} />);

    expect(
      screen.queryByRole("button", { name: /^Case #/ }),
    ).not.toBeInTheDocument();
    expect(
      within(caseSection("Case TEST-CASE-08")).getByRole("button", {
        name: "Show details for Sentence 3",
      }),
    ).toBeVisible();
  });

  it("lists a discharged sentence among its case's cards with its badge", () => {
    render(<CurrentSentences sentences={sentences} aggregates={aggregates} />);

    expect(
      within(
        within(caseSection("Case TEST-CASE-08")).getByRole("article", {
          name: "Sentence 3",
        }),
      ).getByText("Discharged"),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: /^Discharged/ }),
    ).not.toBeInTheDocument();
  });

  it("adds a landmark region for each case and none for its statuses", () => {
    const [first, second, third] = sentences;
    render(
      <CurrentSentences
        sentences={[
          first,
          second,
          third,
          { ...third, sequenceNumber: 4, status: "ACTIVE" },
        ]}
        aggregates={aggregates}
      />,
    );

    expect(
      screen
        .getAllByRole("region")
        .map((region) => region.getAttribute("aria-label")),
    ).toEqual([null, "Case TEST-CASE-10", "Case TEST-CASE-08"]);
  });

  it("lists a case's cards in sequence number order, whatever their status", () => {
    const [first, second, third] = sentences;
    render(
      <CurrentSentences
        sentences={[
          {
            ...third,
            sequenceNumber: 5,
            status: "ACTIVE",
            caseNumber: first.caseNumber,
            offenderCaseId: first.offenderCaseId,
          },
          third,
          {
            ...third,
            sequenceNumber: 4,
            status: "PENDING",
            caseNumber: first.caseNumber,
            offenderCaseId: first.offenderCaseId,
          },
          second,
          first,
        ]}
        aggregates={aggregates}
      />,
    );

    expect(cardNames("Case TEST-CASE-10")).toEqual([
      "Sentences 1 + 2",
      "Sentence 4",
      "Sentence 5",
    ]);
    expect(
      ["Sentence 4", "Sentence 5"].map(
        (name) =>
          within(screen.getByRole("article", { name })).getByText(
            /^(Active|Pending)$/,
          ).textContent,
      ),
    ).toEqual(["Pending", "Active"]);
  });

  it("labels a case's list of one sentence Sentence and of more Sentences", () => {
    const [first, second, third] = sentences;
    render(
      <CurrentSentences
        sentences={[
          first,
          second,
          third,
          inCaseOf({ ...third, sequenceNumber: 4 }, first),
        ]}
        aggregates={aggregates}
      />,
    );

    expect(
      within(caseSection("Case TEST-CASE-10")).getByText("Sentences"),
    ).toBeInTheDocument();
    expect(
      within(caseSection("Case TEST-CASE-08")).getByText("Sentence"),
    ).toBeInTheDocument();
  });

  it("shows a collapsed sentence's number and offense, then its caption, badge and toggle", () => {
    render(<CurrentSentences sentences={sentences} aggregates={aggregates} />);

    expect(
      screen.getByRole("article", { name: "Sentence 3" }),
    ).toHaveTextContent(
      /^3\. Possession of a controlled substanceNOC 51127 · NRS 453\.336Discharged\+$/,
    );
  });

  it("puts an aggregate whose sentences span cases in its first sentence's case", () => {
    const [first, second, third] = sentences;
    render(
      <CurrentSentences
        sentences={[first, inCaseOf(second, third), third]}
        aggregates={aggregates}
      />,
    );

    expect(
      screen
        .getAllByRole("region", { name: /^Case / })
        .map((section) => section.getAttribute("aria-label")),
    ).toEqual(["Case TEST-CASE-10", "Case TEST-CASE-08"]);
    expect(cardNames("Case TEST-CASE-10")).toEqual(["Sentences 1 + 2"]);
  });

  it("doesn't title a case with the number of another case's sentence in its aggregate", () => {
    const [first, second, third] = sentences;
    render(
      <CurrentSentences
        sentences={[
          { ...first, caseNumber: null },
          inCaseOf(second, third),
          third,
        ]}
        aggregates={aggregates}
      />,
    );

    expect(
      screen
        .getAllByRole("heading", { level: 4 })
        .map((heading) => heading.textContent),
    ).toEqual(["Case (number missing)", "Case # TEST-CASE-08"]);
    expect(cardNames("Case (number missing)")).toEqual(["Sentences 1 + 2"]);
  });

  it("puts every sentence in one section when no sentence has a case ID", () => {
    render(
      <CurrentSentences
        sentences={sentences.map(inNoCase)}
        aggregates={aggregates}
      />,
    );

    expect(
      screen.queryByRole("region", { name: /^Case / }),
    ).not.toBeInTheDocument();
    expect(
      within(caseSection("No case number")).getByRole("heading", {
        level: 4,
        name: "No case number",
      }),
    ).toBeInTheDocument();
    expect(cardNames("No case number")).toEqual([
      "Sentences 1 + 2",
      "Sentence 3",
    ]);
  });

  it("puts the sentences with no case ID in a last section of their own", () => {
    const [first, second, third] = sentences;
    render(
      <CurrentSentences
        sentences={[inNoCase(first), inNoCase(second), third]}
        aggregates={aggregates}
      />,
    );

    expect(
      screen
        .getAllByRole("region", { name: /^(Case |No case number)/ })
        .map((section) => section.getAttribute("aria-label")),
    ).toEqual(["Case TEST-CASE-08", "No case number"]);
    expect(cardNames("No case number")).toEqual(["Sentences 1 + 2"]);
  });

  it.each([null, "", " "])(
    "titles a case whose case number is %j Case (number missing), in its own section",
    (caseNumber) => {
      const [first, second, third] = sentences;
      render(
        <CurrentSentences
          sentences={[first, second, { ...third, caseNumber }]}
          aggregates={aggregates}
        />,
      );

      expect(
        screen
          .getAllByRole("heading", { level: 4 })
          .map((heading) => heading.textContent),
      ).toEqual(["Case # TEST-CASE-10", "Case (number missing)"]);
      expect(cardNames("Case (number missing)")).toEqual(["Sentence 3"]);
      expect(caseSummary("Case (number missing)")).toBe("1 sentence");
      expect(
        within(caseSection("Case (number missing)")).getByText(
          "Date of sentencing",
        ).nextElementSibling?.textContent,
      ).toBe("02/20/2024");
      expect(screen.queryByText("No case number")).not.toBeInTheDocument();
    },
  );

  it("groups sentences by case ID, not by case number", () => {
    const [first, second, third] = sentences;
    render(
      <CurrentSentences
        sentences={[first, second, { ...third, caseNumber: first.caseNumber }]}
        aggregates={aggregates}
      />,
    );

    expect(
      screen
        .getAllByRole("region", { name: /^Case / })
        .map((section) => section.getAttribute("aria-label")),
    ).toEqual(["Case TEST-CASE-10", "Case TEST-CASE-10"]);
  });

  it.each([null, ""])(
    "titles a case with the first case number its sentences have, skipping %j",
    (missingCaseNumber) => {
      const [first, second, third] = sentences;
      render(
        <CurrentSentences
          sentences={[
            { ...first, caseNumber: missingCaseNumber },
            { ...second, caseNumber: "TEST-CASE-98" },
            {
              ...third,
              caseNumber: "TEST-CASE-99",
              offenderCaseId: first.offenderCaseId,
            },
          ]}
          aggregates={aggregates}
        />,
      );

      expect(
        screen
          .getAllByRole("heading", { level: 4 })
          .map((heading) => heading.textContent),
      ).toEqual(["Case # TEST-CASE-98"]);
      expect(cardNames("Case TEST-CASE-98")).toEqual([
        "Sentences 1 + 2",
        "Sentence 3",
      ]);
    },
  );

  it("never shows a sentence's case ID", () => {
    render(<CurrentSentences sentences={sentences} aggregates={aggregates} />);

    expect(screen.queryByText(/TEST-CASE-ID/)).not.toBeInTheDocument();
  });

  it.each([null, ""])(
    "groups by case number when no sentence has the case ID key, putting %j in no case",
    (missingCaseNumber) => {
      const [first, second, third] = sentences.map((sentence) => {
        const copy: Partial<UsNvSentence> = { ...sentence };
        delete copy.offenderCaseId;
        return copy as UsNvSentence;
      });
      render(
        <CurrentSentences
          sentences={[
            first,
            second,
            { ...third, sequenceNumber: 4, caseNumber: missingCaseNumber },
            third,
          ]}
          aggregates={aggregates}
        />,
      );

      expect(
        screen
          .getAllByRole("region", { name: /^(Case|No case number)/ })
          .map((section) => section.getAttribute("aria-label")),
      ).toEqual(["Case TEST-CASE-10", "Case TEST-CASE-08", "No case number"]);
      expect(cardNames("No case number")).toEqual(["Sentence 4"]);
    },
  );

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

    expect(caseSummary("Case TEST-CASE-10")).toBe("2 sentences");
  });

  it.each([
    ["UNKNOWN", "Unknown status"],
    ["OVERTURNED", "Overturned"],
  ] as const)("badges a sentence with status %s", (status, badge) => {
    render(
      <CurrentSentences
        sentences={[{ ...sentences[2], status }]}
        aggregates={[]}
      />,
    );

    expect(
      within(screen.getByRole("article", { name: "Sentence 3" })).getByText(
        badge,
      ),
    ).toBeInTheDocument();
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
    expect(within(aggregate).queryByText(/^Case #/)).not.toBeInTheDocument();
  });

  it("shows what an aggregate's sentences share, and the credits applied to them", async () => {
    credits.isShown = true;
    render(<CurrentSentences sentences={sentences} aggregates={aggregates} />);

    await openAll();
    const aggregate = screen.getByRole("article", { name: "Sentences 1 + 2" });
    expect(termsOf(aggregate).slice(0, 5)).toEqual([
      "Clark",
      "01/22/2024",
      "03/05/2024",
      "—",
      "03/12/2024",
    ]);
    expect(releaseDatesOf(aggregate)).toEqual([
      "07/02/2027",
      "07/16/2036",
      "07/16/2029",
      "07/26/2037",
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
            preSb413Dates: undefined,
            sb413Dates: null,
          },
        ]}
      />,
    );

    await openAll();
    const card = screen.getByRole("article", { name: "Sentences 1 + 2" });
    expect(termsOf(card).slice(0, 5)).toEqual([
      "—",
      "—",
      "—",
      "—",
      "03/12/2024",
    ]);
    expect(releaseDatesOf(card)).toEqual(["—", "—", "—", "—"]);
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

  it("shows the case number of each of an aggregate's sentences from different cases", async () => {
    const [first, second, third] = sentences;
    render(
      <CurrentSentences
        sentences={[first, inCaseOf(second, third), third]}
        aggregates={aggregates}
      />,
    );

    await openAll();
    expect(memberCaseNumbers()).toEqual([
      "Case # TEST-CASE-10",
      "Case # TEST-CASE-08",
    ]);
  });

  it.each([null, ""])(
    "shows a dash for an aggregate's sentence whose case number is %j",
    async (caseNumber) => {
      const [first, second, third] = sentences;
      render(
        <CurrentSentences
          sentences={[first, { ...second, caseNumber }, third]}
          aggregates={aggregates}
        />,
      );

      await openAll();
      expect(memberCaseNumbers()).toEqual(["Case # TEST-CASE-10", "Case # —"]);
    },
  );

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
          sentences={[
            {
              ...sentences[2],
              status: "ACTIVE",
              sentenceType,
              minTerm,
              maxTerm,
            },
          ]}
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

  describe("release dates", () => {
    async function renderOpenSentence3(overrides: Partial<UsNvSentence>) {
      render(
        <CurrentSentences
          sentences={[{ ...sentences[2], status: "ACTIVE", ...overrides }]}
          aggregates={[]}
        />,
      );
      await click(
        screen.getByRole("button", { name: "Show details for Sentence 3" }),
      );
      return screen.getByRole("article", { name: "Sentence 3" });
    }

    it("shows a sentence's own PED and PEXD under current law and SB 413", async () => {
      const card = await renderOpenSentence3({});

      const releaseDates = within(card).getByRole("group", {
        name: "Release dates",
      });
      expect(within(releaseDates).getByText("Current law")).toBeInTheDocument();
      expect(within(releaseDates).getByText("SB 413")).toBeInTheDocument();
      expect(
        within(releaseDates)
          .getAllByRole("term")
          .map((label) => label.textContent),
      ).toEqual([
        "Parole eligibility (PED)",
        "Max discharge (PEXD)",
        "Parole eligibility (PED)",
        "Max discharge (PEXD)",
      ]);
      expect(releaseDatesOf(card)).toEqual([
        "03/12/2025",
        "03/12/2027",
        "01/15/2025",
        "06/20/2026",
      ]);
    });

    it("says a date the sentence's type rules out is not applicable", async () => {
      const notApplicable = {
        date: null,
        isNotApplicable: true,
        derivation: null,
      };
      const card = await renderOpenSentence3({
        sentenceType: "LIFE",
        preSb413Dates: {
          paroleEligibilityDate: {
            date: "2033-01-01",
            isNotApplicable: false,
            derivation: null,
          },
          maxDischargeDate: notApplicable,
        },
        sb413Dates: {
          paroleEligibilityDate: {
            date: "2030-07-10",
            isNotApplicable: false,
            derivation: null,
          },
          maxDischargeDate: notApplicable,
        },
      });

      expect(releaseDatesOf(card)).toEqual([
        "01/01/2033",
        "Not applicable",
        "07/10/2030",
        "Not applicable",
      ]);
    });

    it("shows dashes when SB 413 dates couldn't be calculated", async () => {
      const card = await renderOpenSentence3({ sb413Dates: null });

      expect(releaseDatesOf(card)).toEqual([
        "03/12/2025",
        "03/12/2027",
        "—",
        "—",
      ]);
    });

    it.each(["ACTIVE", "PENDING"] as const)(
      "shows release dates for a sentence that is %s",
      async (status) => {
        const card = await renderOpenSentence3({ status });

        expect(releaseDatesOf(card)).toEqual([
          "03/12/2025",
          "03/12/2027",
          "01/15/2025",
          "06/20/2026",
        ]);
      },
    );

    it.each(["DISCHARGED", "OVERTURNED", "UNKNOWN"] as const)(
      "shows no release dates for a sentence that is %s, even when the residents file has them",
      async (status) => {
        const card = await renderOpenSentence3({ status });

        expect(
          within(card).queryByRole("group", { name: "Release dates" }),
        ).not.toBeInTheDocument();
        expect(within(card).queryByText("03/12/2027")).not.toBeInTheDocument();
      },
    );

    it("shows an active aggregate's release dates once, and none for its sentences, even when the residents file has them", async () => {
      const { preSb413Dates, sb413Dates } = sentences[2];
      render(
        <CurrentSentences
          sentences={sentences.map((sentence) =>
            sentence.sequenceNumber <= 2
              ? { ...sentence, preSb413Dates, sb413Dates }
              : sentence,
          )}
          aggregates={aggregates}
        />,
      );

      await openAll();
      const card = screen.getByRole("article", { name: "Sentences 1 + 2" });
      expect(
        within(card).getAllByRole("group", { name: "Release dates" }),
      ).toHaveLength(1);
      for (const name of ["Sentence 1", "Sentence 2"]) {
        expect(
          within(screen.getByRole("group", { name })).queryByRole("group", {
            name: "Release dates",
          }),
        ).not.toBeInTheDocument();
      }
      expect(within(card).queryByText("03/12/2027")).not.toBeInTheDocument();
      expect(within(card).queryByText("06/20/2026")).not.toBeInTheDocument();
    });

    it("shows no release dates in a discharged aggregate, for it or its sentences", async () => {
      const [aggregate] = aggregates;
      render(
        <CurrentSentences
          sentences={sentences.map((sentence) =>
            sentence.sequenceNumber <= 2
              ? { ...sentence, status: "DISCHARGED" }
              : sentence,
          )}
          aggregates={[{ ...aggregate, status: "DISCHARGED" }]}
        />,
      );

      await openAll();
      const card = screen.getByRole("article", { name: "Sentences 1 + 2" });
      expect(
        within(card).queryAllByRole("group", { name: "Release dates" }),
      ).toEqual([]);
    });

    it("shows dashes when the residents file has no per-sentence dates", async () => {
      // A Modules Backend older than these dates drops them from the response.
      const card = await renderOpenSentence3({
        preSb413Dates: undefined,
        sb413Dates: undefined,
      });

      expect(releaseDatesOf(card)).toEqual(["—", "—", "—", "—"]);
    });
  });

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
          sentences={[{ ...sentences[2], status: "ACTIVE", sentencedDate }]}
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

    // Sentence 3 is discharged, so its offense details come last, with no
    // release dates after them.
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

  it.each([
    ["PENDING", "Pending"],
    ["OVERTURNED", "Overturned"],
  ] as const)("badges an aggregate by its own status %s", (status, badge) => {
    render(
      <CurrentSentences
        sentences={sentences.slice(0, 2)}
        aggregates={[{ ...aggregates[0], status }]}
      />,
    );

    expect(
      within(
        screen.getByRole("article", { name: "Sentences 1 + 2" }),
      ).getByText(badge),
    ).toBeInTheDocument();
  });

  it("shows an expanded sentence's enhancements in their own cards", async () => {
    render(<CurrentSentences sentences={enhancedSentences} aggregates={[]} />);

    await openAll();
    expect(caseSummary("Case TEST-CASE-11")).toBe("2 sentences");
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

  describe("date of sentencing", () => {
    /** Returns the date of sentencing under a case's heading. */
    function caseSentencingDate(caseName: string) {
      return within(caseSection(caseName)).getByText("Date of sentencing")
        .nextElementSibling?.textContent;
    }

    function card(name: string) {
      return screen.getByRole("article", { name });
    }

    /** Returns a copy of the sentence without its sentencedDate key. */
    function withoutSentencedDate(sentence: UsNvSentence): UsNvSentence {
      const copy: Partial<UsNvSentence> = { ...sentence };
      delete copy.sentencedDate;
      return copy as UsNvSentence;
    }

    it("shows a dash in an opened card's details when its sentence leaves the sentencedDate key out", async () => {
      render(
        <CurrentSentences
          sentences={[withoutSentencedDate(sentences[2])]}
          aggregates={[]}
        />,
      );

      await click(
        screen.getByRole("button", { name: "Show details for Sentence 3" }),
      );

      expect(
        within(card("Sentence 3")).getByText("Date of sentencing")
          .nextElementSibling?.textContent,
      ).toBe("—");
    });

    it("shows the date a case's sentences share, and no date on its cards", () => {
      render(
        <CurrentSentences sentences={sentences} aggregates={aggregates} />,
      );

      expect(caseSentencingDate("Case TEST-CASE-10")).toBe("02/20/2024");
      expect(caseSentencingDate("Case TEST-CASE-08")).toBe("02/20/2024");
      expect(screen.queryByText(/Sentenced/)).not.toBeInTheDocument();
    });

    it("says More than one date when a case's sentences differ, and dates each card", async () => {
      const [first, second, third] = sentences;
      render(
        <CurrentSentences
          sentences={[
            first,
            second,
            {
              ...third,
              caseNumber: first.caseNumber,
              offenderCaseId: first.offenderCaseId,
              sentencedDate: "2024-05-01",
            },
          ]}
          aggregates={aggregates}
        />,
      );

      expect(caseSentencingDate("Case TEST-CASE-10")).toBe(
        "More than one date",
      );
      expect(card("Sentence 3")).toHaveTextContent(
        "NOC 51127 · NRS 453.336 · Sentenced 05/01/2024",
      );
      expect(card("Sentences 1 + 2")).toHaveTextContent("Sentenced 02/20/2024");

      await openAll();
      expect(
        ["Sentence 1", "Sentence 2"].map(
          (name) =>
            within(screen.getByRole("group", { name })).getByText(/Sentenced/)
              .textContent,
        ),
      ).toEqual([
        expect.stringMatching(/ · Sentenced 02\/20\/2024$/),
        expect.stringMatching(/ · Sentenced 02\/20\/2024$/),
      ]);
    });

    it("counts the sentences inside an aggregate", async () => {
      const [first, second, third] = sentences;
      render(
        <CurrentSentences
          sentences={[first, { ...second, sentencedDate: "2024-03-01" }, third]}
          aggregates={aggregates}
        />,
      );

      expect(caseSentencingDate("Case TEST-CASE-10")).toBe(
        "More than one date",
      );
      expect(card("Sentences 1 + 2")).toHaveTextContent(
        "Sentenced 02/20/2024, 03/01/2024",
      );
      expect(caseSentencingDate("Case TEST-CASE-08")).toBe("02/20/2024");
      expect(card("Sentence 3")).not.toHaveTextContent("Sentenced");

      await openAll();
      expect(
        within(screen.getByRole("group", { name: "Sentence 2" })).getByText(
          /Sentenced 03\/01\/2024$/,
        ),
      ).toBeInTheDocument();
    });

    it.each([
      [
        "has no date",
        (sentence: UsNvSentence) => ({
          ...sentence,
          sentencedDate: null,
        }),
      ],
      ["leaves the sentencedDate key out", withoutSentencedDate],
    ])("ignores a sentence that %s when the others agree", (_, withNoDate) => {
      const [first, second, third] = sentences;
      render(
        <CurrentSentences
          sentences={[first, withNoDate(second), third]}
          aggregates={aggregates}
        />,
      );

      expect(caseSentencingDate("Case TEST-CASE-10")).toBe("02/20/2024");
      expect(screen.queryByText(/Sentenced/)).not.toBeInTheDocument();
    });

    it("dates a card with a dash when its sentence has no date and its case's dates differ", async () => {
      const [first, second, third] = sentences;
      render(
        <CurrentSentences
          sentences={[
            first,
            { ...second, sentencedDate: null },
            {
              ...third,
              caseNumber: first.caseNumber,
              offenderCaseId: first.offenderCaseId,
              sentencedDate: "2024-05-01",
            },
            withoutSentencedDate({
              ...third,
              sequenceNumber: 4,
              caseNumber: first.caseNumber,
              offenderCaseId: first.offenderCaseId,
            }),
          ]}
          aggregates={aggregates}
        />,
      );

      expect(caseSentencingDate("Case TEST-CASE-10")).toBe(
        "More than one date",
      );
      expect(card("Sentence 4")).toHaveTextContent("Sentenced —");
      expect(card("Sentences 1 + 2")).toHaveTextContent("Sentenced 02/20/2024");

      await click(
        screen.getByRole("button", {
          name: "Show details for Sentences 1 + 2",
        }),
      );
      expect(
        within(screen.getByRole("group", { name: "Sentence 2" })).getByText(
          /Sentenced —$/,
        ),
      ).toBeInTheDocument();
    });

    it("shows a dash when no sentence in a case has a date", () => {
      render(
        <CurrentSentences
          sentences={sentences.map((sentence) => ({
            ...sentence,
            sentencedDate: null,
          }))}
          aggregates={aggregates}
        />,
      );

      expect(caseSentencingDate("Case TEST-CASE-10")).toBe("—");
      expect(caseSentencingDate("Case TEST-CASE-08")).toBe("—");
      expect(screen.queryByText(/Sentenced/)).not.toBeInTheDocument();
    });

    it("shows no date for the sentences with no case ID, even when theirs differ", () => {
      const [first, second, third] = sentences;
      render(
        <CurrentSentences
          sentences={[
            inNoCase(first),
            inNoCase(second),
            inNoCase({ ...third, sentencedDate: "2024-05-01" }),
          ]}
          aggregates={aggregates}
        />,
      );

      expect(
        within(caseSection("No case number")).queryByText("Date of sentencing"),
      ).not.toBeInTheDocument();
      expect(screen.queryByText(/Sentenced/)).not.toBeInTheDocument();
    });

    it("counts a sentence in its own case when its aggregate is put in another", () => {
      const [first, second, third] = sentences;
      render(
        <CurrentSentences
          sentences={[
            first,
            {
              ...second,
              caseNumber: third.caseNumber,
              offenderCaseId: third.offenderCaseId,
              sentencedDate: "2024-03-01",
            },
            third,
          ]}
          aggregates={aggregates}
        />,
      );

      expect(caseSentencingDate("Case TEST-CASE-10")).toBe("02/20/2024");
      expect(caseSentencingDate("Case TEST-CASE-08")).toBe(
        "More than one date",
      );
      expect(card("Sentences 1 + 2")).toHaveTextContent(
        "Sentenced 02/20/2024, 03/01/2024",
      );
      expect(card("Sentence 3")).toHaveTextContent("Sentenced 02/20/2024");
    });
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
