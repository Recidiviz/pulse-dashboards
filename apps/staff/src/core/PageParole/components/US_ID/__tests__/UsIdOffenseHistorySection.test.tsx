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

import { fireEvent, render, screen } from "@testing-library/react";

import {
  OffenseInformationInput,
  ParoleCase,
  paroleCasesFixtureByState,
  ParoleOffense,
} from "~datatypes";

import { resolveOffenseInformation } from "../../../../../ParoleStore/report/offenseInformation";
import {
  OffenseInformationReport,
  UsIdOffenseHistorySection,
} from "../UsIdOffenseHistorySection";

// A fully-valid US_ID ParoleCase to base test cases on, so we only have to
// override the offenses under test rather than reconstruct the whole case.
const baseCase = Object.values(paroleCasesFixtureByState.US_ID)[0];

function makeOffense(fields: Partial<ParoleOffense>): ParoleOffense {
  return {
    county: "Ada County",
    docket: "CR25-08-1142",
    conviction: "Robbery",
    classFelony: "Felony",
    sentence: "10 years DOC",
    dateOfOffense: "2019-06-01",
    convictionDate: "2020-01-15",
    offenseNarrative: "",
    statute: "18-6501",
    sentencingDate: "2020-01-15",
    sentenceStartDate: "2020-01-15",
    paroleEligibilityDate: "2026-03-01",
    fullTermDate: "2029-12-08",
    indeterminateStartDate: "2026-06-01",
    indeterminateEndDateInclusive: "2029-12-07",
    ...fields,
  };
}

function caseWithOffenses(
  first: ParoleOffense,
  ...rest: ParoleOffense[]
): ParoleCase {
  return {
    ...baseCase,
    offenseHistory: {
      ...baseCase.offenseHistory,
      offenses: [first, ...rest],
    },
  };
}

function renderSection(
  caseDetail: ParoleCase,
  {
    showSentencingDate = false,
    report,
  }: {
    showSentencingDate?: boolean;
    report?: OffenseInformationReport;
  } = {},
) {
  return render(
    <UsIdOffenseHistorySection
      caseDetail={caseDetail}
      showSentencingDate={showSentencingDate}
      report={report}
    />,
  );
}

function reportFor(
  caseDetail: ParoleCase,
  {
    mode = "EDIT",
    input,
  }: { mode?: "EDIT" | "READ"; input?: OffenseInformationInput } = {},
): OffenseInformationReport {
  return {
    mode,
    section: resolveOffenseInformation(
      caseDetail.offenseHistory.offenses,
      input,
    ),
    onSavePsychologicalEvaluation: vi.fn().mockResolvedValue(undefined),
    onSaveVictim: vi.fn().mockResolvedValue(undefined),
    onSaveSentencingDate: vi.fn().mockResolvedValue(undefined),
    onRevertSentencingDate: vi.fn().mockResolvedValue(undefined),
    onRemoveOffense: vi.fn(() => ({
      done: Promise.resolve(),
      undo: () => Promise.resolve(),
    })),
  };
}

// An offense the PHI dated that has since dropped out of Atlas.
const GONE_OFFENSE_INPUT: OffenseInformationInput = {
  rows: {
    "0998": {
      source: "ATLAS",
      atlasLabel: "Burglary §18-1401, Case # 2019-CF-0077",
      fields: {
        sentencingDate: {
          value: "2019-04-02",
          updatedBy: "phi@example.com",
          updatedAt: new Date("2026-11-12T15:00:00Z"),
        },
      },
    },
  },
};

describe("UsIdOffenseHistorySection", () => {
  it("renders the Offense Information header", () => {
    renderSection(caseWithOffenses(makeOffense({})));

    expect(screen.getByText("Offense Information")).toBeInTheDocument();
    expect(screen.getByText("Instant Offenses")).toBeInTheDocument();
  });

  it("shows each offense's name, statute, and case number", () => {
    renderSection(
      caseWithOffenses(
        makeOffense({
          conviction: "Robbery",
          statute: "18-6501",
          docket: "CR25-08-1142",
        }),
        makeOffense({
          conviction: "Escape",
          statute: "18-2505",
          docket: "CR25-11-0877",
        }),
      ),
    );

    expect(screen.getByText("Robbery")).toBeInTheDocument();
    expect(screen.getByText("Escape")).toBeInTheDocument();
    expect(screen.getByText("§18-6501")).toBeInTheDocument();
    expect(screen.getByText("§18-2505")).toBeInTheDocument();
    expect(screen.getByText("Case # CR25-08-1142")).toBeInTheDocument();
    expect(screen.getByText("Case # CR25-11-0877")).toBeInTheDocument();
  });

  it("renders the four sentencing facts with formatted dates", () => {
    renderSection(caseWithOffenses(makeOffense({})));

    expect(screen.getByText("Parole Elig.")).toBeInTheDocument();
    expect(screen.getByText("March 1, 2026")).toBeInTheDocument();
    expect(screen.getByText("Full Term")).toBeInTheDocument();
    expect(screen.getByText("December 8, 2029")).toBeInTheDocument();
  });

  it("ranges the sentence from its start to full term", () => {
    renderSection(caseWithOffenses(makeOffense({})));

    expect(screen.getByText("Sent. Length")).toBeInTheDocument();
    expect(screen.getByText("1/15/2020 - 12/8/2029")).toBeInTheDocument();
  });

  it("ranges the indeterminate half by Atlas's own bounds, not parole eligibility", () => {
    renderSection(caseWithOffenses(makeOffense({})));

    expect(screen.getByText("Indeterm. Length")).toBeInTheDocument();
    expect(screen.getByText("6/1/2026 - 12/7/2029")).toBeInTheDocument();
    // The old derivation would have started this at the parole eligibility
    // date and ended it on full term.
    expect(screen.queryByText("3/1/2026 - 12/8/2029")).not.toBeInTheDocument();
  });

  it("shows a placeholder when the sentence has no indeterminate portion", () => {
    renderSection(
      caseWithOffenses(
        makeOffense({
          indeterminateStartDate: undefined,
          indeterminateEndDateInclusive: undefined,
        }),
      ),
    );

    expect(screen.getByText("1/15/2020 - 12/8/2029")).toBeInTheDocument();
    expect(screen.getAllByText("----")).toHaveLength(1);
  });

  it("drops the facts the V1 design removed", () => {
    renderSection(caseWithOffenses(makeOffense({})));

    expect(screen.queryByText("Sentencing")).not.toBeInTheDocument();
    expect(screen.queryByText("Sentence")).not.toBeInTheDocument();
    expect(screen.queryByText("Fixed Length")).not.toBeInTheDocument();
  });

  it("keeps the indeterminate range when the sentence's own bounds are missing", () => {
    renderSection(
      caseWithOffenses(
        makeOffense({ sentenceStartDate: undefined, fullTermDate: undefined }),
      ),
    );

    // Full Term and Sent. Length both lose a bound; the indeterminate range
    // has its own dates and is unaffected.
    expect(screen.getAllByText("----")).toHaveLength(2);
    expect(screen.getByText("6/1/2026 - 12/7/2029")).toBeInTheDocument();
  });

  it("does not render victim banners or prior convictions", () => {
    renderSection({
      ...baseCase,
      offenseHistory: {
        ...baseCase.offenseHistory,
        offenses: [makeOffense({})],
        victimInvolved: true,
        victimAttendingHearing: true,
        priorConvictions: [{ charge: "Theft", date: "2015-01-01" }],
      },
    });

    expect(screen.queryByText("Victim Enrolled")).not.toBeInTheDocument();
    expect(screen.queryByText("Prior Convictions")).not.toBeInTheDocument();
  });

  it("names Life rather than dashes for a sentence with no end", () => {
    renderSection(
      caseWithOffenses(
        makeOffense({
          isLife: true,
          fullTermDate: undefined,
          indeterminateEndDateInclusive: undefined,
        }),
      ),
    );

    // Full Term and Indeterm. Length read "Life"; Sent. Length keeps its start.
    expect(screen.getAllByText("Life")).toHaveLength(2);
    expect(screen.getByText("1/15/2020 - Life")).toBeInTheDocument();
    expect(screen.queryByText("6/1/2026 - Life")).not.toBeInTheDocument();
    expect(screen.queryByText("----")).not.toBeInTheDocument();
  });

  it("dashes a life sentence's Sent. Length when its start is missing", () => {
    renderSection(
      caseWithOffenses(
        makeOffense({
          isLife: true,
          sentenceStartDate: undefined,
          fullTermDate: undefined,
          indeterminateStartDate: undefined,
          indeterminateEndDateInclusive: undefined,
        }),
      ),
    );

    // Indeterm. Length reads "Life" even without an indeterminate start.
    expect(screen.getAllByText("Life")).toHaveLength(2);
    expect(screen.getAllByText("----")).toHaveLength(1);
  });

  it("keeps two counts of the same charge on one docket as separate cards", () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    renderSection(
      caseWithOffenses(
        makeOffense({ id: "300001", conviction: "Robbery" }),
        makeOffense({ id: "300002", conviction: "Robbery" }),
      ),
    );

    expect(screen.getAllByText("Robbery")).toHaveLength(2);
    // React warns when two siblings share a key.
    const keyWarnings = consoleError.mock.calls.filter(([message]) =>
      String(message).includes("same key"),
    );
    expect(keyWarnings).toEqual([]);
    consoleError.mockRestore();
  });

  describe("Case Details", () => {
    it("is hidden when the profile shows no report", () => {
      renderSection(caseWithOffenses(makeOffense({})));

      expect(screen.queryByText("Case Details")).not.toBeInTheDocument();
    });

    it("opens the section, ahead of the instant offenses, when the profile shows the report", () => {
      const caseDetail = caseWithOffenses(makeOffense({ id: "1001" }));

      renderSection(caseDetail, { report: reportFor(caseDetail) });

      const caseDetails = screen.getByText("Case Details");
      const instantOffenses = screen.getByText("Instant Offenses");
      expect(
        caseDetails.compareDocumentPosition(instantOffenses) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(
        screen.getByRole("button", { name: "Victim: Select" }),
      ).toBeInTheDocument();
    });
  });

  describe("Sentencing Date", () => {
    it("is hidden unless the page shows it", () => {
      renderSection(caseWithOffenses(makeOffense({})));

      expect(screen.queryByText("Sentencing Date")).not.toBeInTheDocument();
    });

    it("shows Atlas's sentencing date as the first fact", () => {
      renderSection(
        caseWithOffenses(makeOffense({ sentencingDate: "2020-02-03" })),
        { showSentencingDate: true },
      );

      const labels = screen
        .getAllByText(/^(Sentencing Date|Parole Elig\.)$/)
        .map((label) => label.textContent);
      expect(labels).toEqual(["Sentencing Date", "Parole Elig."]);
      expect(screen.getByText("February 3, 2020")).toBeInTheDocument();
    });

    it("shows the placeholder for a sentence Atlas has no sentencing date for", () => {
      renderSection(
        caseWithOffenses(makeOffense({ sentencingDate: undefined })),
        { showSentencingDate: true },
      );

      expect(screen.getByText("Sentencing Date")).toBeInTheDocument();
      expect(screen.getAllByText("----")).toHaveLength(1);
    });
  });

  describe("label under the heading", () => {
    it("shows no label on a sentence that is neither out of state nor determinate", () => {
      renderSection(caseWithOffenses(makeOffense({})));

      expect(
        screen.queryByText("Out-of-state offense"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText("Determinate sentence"),
      ).not.toBeInTheDocument();
    });

    it("labels an out-of-state offense, even one with a parole eligibility date", () => {
      renderSection(
        caseWithOffenses(
          makeOffense({
            isOutOfState: true,
            paroleEligibilityDate: "2026-03-01",
          }),
        ),
      );

      expect(screen.getByText("Out-of-state offense")).toBeInTheDocument();
      expect(screen.getByText("March 1, 2026")).toBeInTheDocument();
    });

    it("labels a determinate sentence with no parole eligibility date", () => {
      renderSection(
        caseWithOffenses(
          makeOffense({
            isDeterminate: true,
            paroleEligibilityDate: undefined,
            indeterminateStartDate: undefined,
            indeterminateEndDateInclusive: undefined,
          }),
        ),
      );

      expect(screen.getByText("Determinate sentence")).toBeInTheDocument();
      // Parole Elig. and Indeterm. Length, the two facts the label explains.
      expect(screen.getAllByText("----")).toHaveLength(2);
    });

    it("shows no label on a determinate sentence that has a parole eligibility date", () => {
      renderSection(
        caseWithOffenses(
          makeOffense({
            isDeterminate: true,
            paroleEligibilityDate: "2026-03-01",
          }),
        ),
      );

      expect(
        screen.queryByText("Determinate sentence"),
      ).not.toBeInTheDocument();
    });

    it("shows only the out-of-state label on a sentence that is both", () => {
      renderSection(
        caseWithOffenses(
          makeOffense({
            isOutOfState: true,
            isDeterminate: true,
            paroleEligibilityDate: undefined,
          }),
        ),
      );

      expect(screen.getByText("Out-of-state offense")).toBeInTheDocument();
      expect(
        screen.queryByText("Determinate sentence"),
      ).not.toBeInTheDocument();
    });

    it("labels each card by its own sentence", () => {
      renderSection(
        caseWithOffenses(
          makeOffense({ docket: "CR25-08-1142", isOutOfState: true }),
          makeOffense({
            docket: "CR25-11-0877",
            conviction: "Escape",
            isDeterminate: true,
            paroleEligibilityDate: undefined,
          }),
          makeOffense({ docket: "CR25-12-0310", conviction: "Burglary" }),
        ),
      );

      expect(screen.getAllByText("Out-of-state offense")).toHaveLength(1);
      expect(screen.getAllByText("Determinate sentence")).toHaveLength(1);
    });
  });
});

describe("UsIdOffenseHistorySection with the PHI report", () => {
  it("makes each offense a report row, with its sentencing date editable and first", () => {
    const caseDetail = caseWithOffenses(
      makeOffense({ id: "1001", sentencingDate: "2020-01-15" }),
    );

    renderSection(caseDetail, { report: reportFor(caseDetail) });

    expect(screen.getByText("Robbery")).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Sentencing Date: January 15, 2020",
      }),
    ).toBeInTheDocument();
    const labels = screen
      .getAllByText(/^(Sentencing Date|Parole Elig\.)$/)
      .map((label) => label.textContent);
    expect(labels).toEqual(["Sentencing Date", "Parole Elig."]);
  });

  it("keeps an offense's out-of-state label", () => {
    const caseDetail = caseWithOffenses(
      makeOffense({ id: "1001", isOutOfState: true }),
    );

    renderSection(caseDetail, { report: reportFor(caseDetail) });

    expect(screen.getByText("Out-of-state offense")).toBeInTheDocument();
  });

  it("keeps an offense that left Atlas under its saved label, and offers to remove it", () => {
    const caseDetail = caseWithOffenses(makeOffense({ id: "1001" }));
    const report = reportFor(caseDetail, { input: GONE_OFFENSE_INPUT });

    renderSection(caseDetail, { report });

    expect(
      screen.getByText("Burglary §18-1401, Case # 2019-CF-0077"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/No longer in Atlas\. Your entries are saved\./),
    ).toBeInTheDocument();
    expect(screen.getByText("April 2, 2019")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Remove Burglary §18-1401, Case # 2019-CF-0077",
      }),
    );

    expect(report.onRemoveOffense).toHaveBeenCalledWith(
      expect.objectContaining({ id: "0998", status: "NO_LONGER_IN_ATLAS" }),
    );
  });

  it("still shows the placeholder offense, which has no id to key a row on", () => {
    const caseDetail = caseWithOffenses(
      makeOffense({ id: undefined, conviction: "Unknown" }),
    );

    renderSection(caseDetail, { report: reportFor(caseDetail) });

    expect(screen.getByText("Unknown")).toBeInTheDocument();
  });

  it("shows dates as text with no actions in read mode", () => {
    const caseDetail = caseWithOffenses(
      makeOffense({ id: "1001", sentencingDate: "2020-01-15" }),
    );

    renderSection(caseDetail, {
      report: reportFor(caseDetail, {
        mode: "READ",
        input: GONE_OFFENSE_INPUT,
      }),
    });

    expect(screen.getByText("January 15, 2020")).toBeInTheDocument();
    expect(screen.getByText("April 2, 2019")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByText(/No longer in Atlas/)).not.toBeInTheDocument();
  });
});
