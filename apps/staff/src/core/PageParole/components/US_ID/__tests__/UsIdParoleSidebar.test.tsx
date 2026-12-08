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
import toast from "react-hot-toast";

import { paroleCasesFixtureByState } from "~datatypes";

import { ParoleConfig } from "../../../../models/types";
import { UsIdParoleSidebar } from "../UsIdParoleSidebar";

vi.mock("react-hot-toast");

const CASE = paroleCasesFixtureByState.US_ID["350463"];

function makeConfig(overrides: Partial<ParoleConfig> = {}): ParoleConfig {
  return {
    // These tests render case-profile sections, which never read the docket
    // config; an empty column list keeps it valid without inventing one.
    docketConfig: { columns: [] },
    conductHistoryConfig: { classificationColors: {} },
    ...overrides,
  };
}

const CONFIG_WITH_TOOLS = makeConfig({
  riskAssessmentConfig: {
    tools: ["LSIR"],
    aggregateView: { label: "All", tools: ["LSIR"] },
  },
});

describe("UsIdParoleSidebar", () => {
  it("drops the 'Incarcerated' status text", () => {
    render(<UsIdParoleSidebar caseDetail={CASE} config={CONFIG_WITH_TOOLS} />);

    expect(screen.queryByText(/Incarcerated/)).not.toBeInTheDocument();
  });

  it("shows custody level and facility on their own lines, without supervision level", () => {
    render(<UsIdParoleSidebar caseDetail={CASE} config={CONFIG_WITH_TOOLS} />);

    expect(screen.getByText(CASE.custodyLevel)).toBeInTheDocument();
    expect(screen.getByText(CASE.currentFacility)).toBeInTheDocument();
    // Supervision level was dropped -- Idaho does not store it.
    expect(screen.queryByText(/Level 3/)).not.toBeInTheDocument();
  });

  it("shows a Report Status block with report type and hearing month", () => {
    render(
      <UsIdParoleSidebar
        caseDetail={{ ...CASE, hearingDate: "2026-10-14" }}
        config={CONFIG_WITH_TOOLS}
      />,
    );

    expect(screen.getByText("Report Status")).toBeInTheDocument();
    expect(screen.getByText("Report Type")).toBeInTheDocument();
    expect(screen.getByText(CASE.hearingType)).toBeInTheDocument();
    expect(screen.getByText("Parole Board Hearing")).toBeInTheDocument();
    expect(screen.getByText("October")).toBeInTheDocument();
    expect(screen.queryByText("Oct 14, 2026")).not.toBeInTheDocument();

    expect(screen.queryByText("Report Author")).not.toBeInTheDocument();
    // Facility moved to the identity block; Case Manager is not shown for US_ID.
    expect(screen.queryByText("Facility")).not.toBeInTheDocument();
    expect(screen.queryByText("Case Manager")).not.toBeInTheDocument();
  });

  it("shows a booked hearing's full date with phiReportsEnabled", () => {
    render(
      <UsIdParoleSidebar
        caseDetail={{
          ...CASE,
          hearingDate: "2026-10-14",
          hearingDateIsPlaceholder: false,
        }}
        config={CONFIG_WITH_TOOLS}
        phiReportsEnabled
      />,
    );

    expect(screen.getByText("Oct 14, 2026")).toBeInTheDocument();
  });

  it("shows a hearing due date as its month with phiReportsEnabled", () => {
    render(
      <UsIdParoleSidebar
        caseDetail={{
          ...CASE,
          hearingDate: "2026-10-01",
          hearingDateIsPlaceholder: true,
        }}
        config={CONFIG_WITH_TOOLS}
        phiReportsEnabled
      />,
    );

    expect(screen.getByText("October")).toBeInTheDocument();
    expect(screen.queryByText("Oct 1, 2026")).not.toBeInTheDocument();
  });

  it("names the report's author between Report Type and Parole Board Hearing", () => {
    render(
      <UsIdParoleSidebar
        caseDetail={CASE}
        config={CONFIG_WITH_TOOLS}
        reportAuthor="John Doe"
      />,
    );

    const labels = ["Report Type", "Report Author", "Parole Board Hearing"].map(
      (label) => screen.getByText(label),
    );
    expect(screen.getByText("John Doe")).toBeInTheDocument();
    labels.slice(1).forEach((label, i) => {
      expect(
        labels[i].compareDocumentPosition(label) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });
  });

  it("shows when a published report was completed under Report Status", () => {
    render(
      <UsIdParoleSidebar
        caseDetail={CASE}
        config={CONFIG_WITH_TOOLS}
        reportCompletedAt={new Date(2026, 11, 4, 15, 30)}
      />,
    );

    expect(screen.getByText("Report Completed")).toBeInTheDocument();
    expect(screen.getByText("Dec 4, 2026")).toBeInTheDocument();
  });

  it("leaves out Report Completed until the report is published", () => {
    render(<UsIdParoleSidebar caseDetail={CASE} config={CONFIG_WITH_TOOLS} />);

    expect(screen.queryByText("Report Completed")).not.toBeInTheDocument();
  });

  it("renders Personal Details but no Sentence Info", () => {
    render(<UsIdParoleSidebar caseDetail={CASE} config={CONFIG_WITH_TOOLS} />);

    expect(screen.getByText("Personal Details")).toBeInTheDocument();
    // Sentence data is tied to each instant offense, not shown in the sidebar.
    expect(screen.queryByText("Sentence Info")).not.toBeInTheDocument();
  });

  it("renders instant offenses and assessments before the Report Status block", () => {
    render(<UsIdParoleSidebar caseDetail={CASE} config={CONFIG_WITH_TOOLS} />);

    const instantOffenses = screen.getByText("Instant Offenses");
    const assessments = screen.getByText("Assessments");
    const reportStatus = screen.getByText("Report Status");

    expect(instantOffenses).toBeInTheDocument();
    expect(assessments).toBeInTheDocument();
    // Both blocks precede Report Status in the document, matching the design.
    expect(
      instantOffenses.compareDocumentPosition(reportStatus) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      assessments.compareDocumentPosition(reportStatus) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("copies the DOC # without its prefix and confirms", async () => {
    const user = userEvent.setup();
    render(
      <UsIdParoleSidebar
        caseDetail={CASE}
        config={CONFIG_WITH_TOOLS}
        phiReportsEnabled
      />,
    );

    await user.click(screen.getByRole("button", { name: "Copy DOC #" }));

    expect(await navigator.clipboard.readText()).toBe(CASE.displayId);
    expect(toast).toHaveBeenCalledWith("DOC # copied");
  });

  it("offers no copy button unless phiReportsEnabled is on", () => {
    render(<UsIdParoleSidebar caseDetail={CASE} config={CONFIG_WITH_TOOLS} />);

    expect(screen.getByText(`DOC-${CASE.displayId}`)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Copy DOC #" }),
    ).not.toBeInTheDocument();
  });

  describe("alerts", () => {
    const ALERTS = [
      { type: "Education", description: "College Program - Do Not Transfer" },
      { type: "Security", description: "Victim Registered" },
      { type: undefined, description: "NCO per Court Order" },
      { type: "Security", description: "Keep Separate" },
      { type: "Security", description: "Keep Separate" },
    ];

    it("lists Security alerts first with the red icon, then the rest, each once", () => {
      render(
        <UsIdParoleSidebar
          caseDetail={{ ...CASE, alerts: ALERTS }}
          config={CONFIG_WITH_TOOLS}
          phiReportsEnabled
        />,
      );

      const items = within(screen.getByRole("list", { name: "Alerts" }))
        .getAllByRole("listitem")
        .map((item) => ({
          text: item.textContent,
          isSecurity: !!within(item).queryByTestId("security-alert-icon"),
        }));
      expect(items).toEqual([
        { text: "Victim Registered", isSecurity: true },
        { text: "Keep Separate", isSecurity: true },
        { text: "College Program - Do Not Transfer", isSecurity: false },
        { text: "NCO per Court Order", isSecurity: false },
      ]);
    });

    it("hides alerts unless phiReportsEnabled is on", () => {
      render(
        <UsIdParoleSidebar
          caseDetail={{ ...CASE, alerts: ALERTS }}
          config={CONFIG_WITH_TOOLS}
        />,
      );

      expect(
        screen.queryByRole("list", { name: "Alerts" }),
      ).not.toBeInTheDocument();
      expect(screen.queryByText("Keep Separate")).not.toBeInTheDocument();
    });

    it("renders no list when the resident has no alerts", () => {
      render(
        <UsIdParoleSidebar
          caseDetail={{ ...CASE, alerts: undefined }}
          config={CONFIG_WITH_TOOLS}
          phiReportsEnabled
        />,
      );

      expect(
        screen.queryByRole("list", { name: "Alerts" }),
      ).not.toBeInTheDocument();
    });
  });

  it("hides the assessments block when no tools are configured", () => {
    render(<UsIdParoleSidebar caseDetail={CASE} config={makeConfig()} />);

    expect(screen.getByText("Instant Offenses")).toBeInTheDocument();
    expect(screen.queryByText("Assessments")).not.toBeInTheDocument();
  });
});
