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

import {
  fireEvent,
  render,
  screen,
  waitForElementToBeRemoved,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { createFakeHost } from "~@parole-board/common/testing";
import {
  ParoleCase,
  paroleCasesFixtureByState,
  ParoleOffense,
} from "~datatypes";

import { UsCoOffenseHistorySection } from "../UsCoOffenseHistorySection";

const FIXTURE_CASE = paroleCasesFixtureByState.US_CO["45821"];

const ANALYTICS = createFakeHost().analyticsStore;

/** Synthetic prior convictions, numbered from 1 in the order given. */
function buildPriors(count: number): Array<ParoleOffense> {
  return Array.from({ length: count }, (_, i) => ({
    county: "Sample County",
    docket: `PRIOR-DOCKET-${i + 1}`,
    conviction: `Prior Conviction ${i + 1}`,
    classFelony: "Felony Class 5",
    sentence: "1y 0m 0d",
    dateOfOffense: "2015-03-01",
    convictionDate: "2015-09-01",
    offenseNarrative: `Description of prior conviction ${i + 1}.`,
  }));
}

function caseWithPriors(count: number): ParoleCase {
  return {
    ...FIXTURE_CASE,
    offenseHistory: {
      ...FIXTURE_CASE.offenseHistory,
      priorOffenses: buildPriors(count),
    },
  };
}

/** The prior conviction headings on screen, top to bottom. */
function shownPriorConvictions(): Array<string | null> {
  return screen
    .queryAllByText(/^Prior Conviction \d+$/)
    .map((heading) => heading.textContent);
}

function priorConvictionNames(from: number, to: number): Array<string> {
  return Array.from(
    { length: to - from + 1 },
    (_, i) => `Prior Conviction ${from + i}`,
  );
}

const LONG_DESCRIPTION = Array.from(
  { length: 40 },
  (_, i) => `Sentence ${i} of the offense account.`,
).join(" ");

function caseWithLongDescription(): ParoleCase {
  const [firstOffense, ...otherOffenses] = FIXTURE_CASE.offenseHistory.offenses;
  return {
    ...FIXTURE_CASE,
    offenseHistory: {
      ...FIXTURE_CASE.offenseHistory,
      offenses: [
        { ...firstOffense, offenseNarrative: LONG_DESCRIPTION },
        ...otherOffenses,
      ],
    },
  };
}

describe("UsCoOffenseHistorySection", () => {
  it("heads each offense with its conviction and class felony", () => {
    render(
      <UsCoOffenseHistorySection
        caseDetail={FIXTURE_CASE}
        analytics={ANALYTICS}
      />,
    );

    const [firstOffense] = FIXTURE_CASE.offenseHistory.offenses;
    expect(screen.getByText(firstOffense.conviction)).toBeInTheDocument();
    expect(screen.getAllByText(firstOffense.classFelony)).not.toHaveLength(0);
  });

  it("makes only the description of each offense that has one clickable", () => {
    render(
      <UsCoOffenseHistorySection
        caseDetail={FIXTURE_CASE}
        analytics={ANALYTICS}
      />,
    );

    const { offenses, priorOffenses } = FIXTURE_CASE.offenseHistory;
    const offensesWithNarrative = [...offenses, ...priorOffenses].filter(
      (offense) => offense.offenseNarrative,
    );
    expect(offensesWithNarrative.length).toBeLessThan(
      offenses.length + priorOffenses.length,
    );
    expect(screen.getAllByRole("button")).toHaveLength(
      offensesWithNarrative.length,
    );
  });

  it("shows each prior offense as a card under Prior Convictions", () => {
    render(
      <UsCoOffenseHistorySection
        caseDetail={FIXTURE_CASE}
        analytics={ANALYTICS}
      />,
    );

    expect(screen.getByText("Prior Convictions")).toBeInTheDocument();
    for (const prior of FIXTURE_CASE.offenseHistory.priorOffenses) {
      expect(screen.getByText(prior.conviction)).toBeInTheDocument();
      expect(screen.getByText(prior.docket)).toBeInTheDocument();
    }
  });

  it("hides Prior Convictions when there are no prior offenses", () => {
    render(
      <UsCoOffenseHistorySection
        caseDetail={{
          ...FIXTURE_CASE,
          offenseHistory: { ...FIXTURE_CASE.offenseHistory, priorOffenses: [] },
        }}
        analytics={ANALYTICS}
      />,
    );

    expect(screen.queryByText("Prior Convictions")).not.toBeInTheDocument();
  });

  it("shows the offense description inside a clickable card", () => {
    render(
      <UsCoOffenseHistorySection
        caseDetail={caseWithLongDescription()}
        analytics={ANALYTICS}
      />,
    );

    const card = screen.getByRole("button", {
      name: new RegExp(LONG_DESCRIPTION.slice(0, 20)),
    });
    expect(within(card).getByText(LONG_DESCRIPTION)).toBeInTheDocument();
  });

  it("opens the full offense in a modal when a card is clicked", () => {
    render(
      <UsCoOffenseHistorySection
        caseDetail={caseWithLongDescription()}
        analytics={ANALYTICS}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: new RegExp(LONG_DESCRIPTION.slice(0, 20)),
      }),
    );

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Offense Details")).toBeInTheDocument();
    expect(within(dialog).getByText(LONG_DESCRIPTION)).toBeInTheDocument();
  });

  it("closes the offense modal", async () => {
    render(
      <UsCoOffenseHistorySection
        caseDetail={caseWithLongDescription()}
        analytics={ANALYTICS}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: new RegExp(LONG_DESCRIPTION.slice(0, 20)),
      }),
    );
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByLabelText("Close"));

    await waitForElementToBeRemoved(dialog);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  describe("prior convictions past the first five", () => {
    it("shows only the first five, then a toggle with the hidden count", () => {
      render(
        <UsCoOffenseHistorySection
          caseDetail={caseWithPriors(12)}
          analytics={ANALYTICS}
        />,
      );

      expect(shownPriorConvictions()).toEqual(priorConvictionNames(1, 5));
      const toggle = screen.getByRole("button", {
        name: "See More Prior Convictions (7)",
      });
      expect(toggle).toHaveAttribute("aria-expanded", "false");
    });

    it("shows every prior conviction, in order, once the toggle opens", async () => {
      const user = userEvent.setup();
      render(
        <UsCoOffenseHistorySection
          caseDetail={caseWithPriors(12)}
          analytics={ANALYTICS}
        />,
      );

      const toggle = screen.getByRole("button", {
        name: /See More Prior Convictions/,
      });
      await user.click(toggle);

      expect(toggle).toHaveAttribute("aria-expanded", "true");
      expect(shownPriorConvictions()).toEqual(priorConvictionNames(1, 12));
      const revealed = document.getElementById(
        toggle.getAttribute("aria-controls") ?? "",
      );
      expect(revealed).toHaveTextContent("Prior Conviction 6");
    });

    it("hides the extra prior convictions again when the toggle closes", async () => {
      const user = userEvent.setup();
      render(
        <UsCoOffenseHistorySection
          caseDetail={caseWithPriors(12)}
          analytics={ANALYTICS}
        />,
      );

      const toggle = screen.getByRole("button", {
        name: /See More Prior Convictions/,
      });
      await user.click(toggle);
      await user.click(toggle);

      expect(toggle).toHaveAttribute("aria-expanded", "false");
      expect(shownPriorConvictions()).toEqual(priorConvictionNames(1, 5));
    });

    it.each([1, 5])("shows all %i without a toggle", (count) => {
      render(
        <UsCoOffenseHistorySection
          caseDetail={caseWithPriors(count)}
          analytics={ANALYTICS}
        />,
      );

      expect(shownPriorConvictions()).toEqual(priorConvictionNames(1, count));
      expect(
        screen.queryByRole("button", { name: /See More Prior Convictions/ }),
      ).not.toBeInTheDocument();
    });

    it("folds a sixth prior conviction under the toggle", () => {
      render(
        <UsCoOffenseHistorySection
          caseDetail={caseWithPriors(6)}
          analytics={ANALYTICS}
        />,
      );

      expect(shownPriorConvictions()).toEqual(priorConvictionNames(1, 5));
      expect(
        screen.getByRole("button", { name: "See More Prior Convictions (1)" }),
      ).toBeInTheDocument();
    });

    it("opens a revealed prior conviction's description in the modal", async () => {
      const user = userEvent.setup();
      render(
        <UsCoOffenseHistorySection
          caseDetail={caseWithPriors(12)}
          analytics={ANALYTICS}
        />,
      );

      await user.click(
        screen.getByRole("button", { name: /See More Prior Convictions/ }),
      );
      await user.click(
        screen.getByRole("button", {
          name: /Description of prior conviction 11\./,
        }),
      );

      const dialog = screen.getByRole("dialog");
      expect(
        within(dialog).getByText("Prior Conviction 11"),
      ).toBeInTheDocument();
      expect(
        within(dialog).getByText("Description of prior conviction 11."),
      ).toBeInTheDocument();
    });

    it("reports each open and close with the hidden count", async () => {
      const user = userEvent.setup();
      const analytics = createFakeHost().analyticsStore;
      const spy = vi.spyOn(analytics, "trackPbPriorConvictionsToggled");
      render(
        <UsCoOffenseHistorySection
          caseDetail={caseWithPriors(12)}
          analytics={analytics}
        />,
      );

      const toggle = screen.getByRole("button", {
        name: /See More Prior Convictions/,
      });
      await user.click(toggle);
      await user.click(toggle);

      expect(spy.mock.calls).toEqual([
        [
          {
            pseudonymizedId: FIXTURE_CASE.pseudonymizedId,
            priorConvictionCount: 7,
            isExpanded: true,
          },
        ],
        [
          {
            pseudonymizedId: FIXTURE_CASE.pseudonymizedId,
            priorConvictionCount: 7,
            isExpanded: false,
          },
        ],
      ]);
    });
  });
});
