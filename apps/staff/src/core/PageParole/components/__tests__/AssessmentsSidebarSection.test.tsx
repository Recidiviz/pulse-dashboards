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

import { render, screen } from "@testing-library/react";

import { ParoleRiskAssessment } from "~datatypes";

import { AssessmentsSidebarSection } from "../AssessmentsSidebarSection";

const RISK_ASSESSMENTS: Array<ParoleRiskAssessment> = [
  {
    tool: "LSIR",
    level: "Low",
    score: 14,
    maxScore: 54,
    date: "2026-05-12",
  },
  // Superseded entry -- the section should show only the latest per tool.
  {
    tool: "LSIR",
    level: "High",
    score: 38,
    maxScore: 54,
    date: "2025-01-15",
  },
];

describe("AssessmentsSidebarSection", () => {
  it("renders nothing when the tenant tracks no assessment tools", () => {
    const { container } = render(
      <AssessmentsSidebarSection
        riskAssessments={RISK_ASSESSMENTS}
        tools={[]}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("shows the type, date, score, and risk level for a tool on file", () => {
    render(
      <AssessmentsSidebarSection
        riskAssessments={RISK_ASSESSMENTS}
        tools={["LSIR"]}
      />,
    );

    expect(screen.getByText("Assessments")).toBeInTheDocument();
    expect(screen.getByText("LSIR")).toBeInTheDocument();
    expect(screen.getByText("May 12, 2026")).toBeInTheDocument();
    expect(screen.getByText("14")).toBeInTheDocument();
    expect(screen.getByText("out of 54")).toBeInTheDocument();
    expect(screen.getByText("Low Risk")).toBeInTheDocument();
  });

  it("shows the score alone when the tool records no max score", () => {
    render(
      <AssessmentsSidebarSection
        riskAssessments={[
          { tool: "LSIR", level: "Low", score: 14, date: "2026-05-12" },
        ]}
        tools={["LSIR"]}
      />,
    );

    expect(screen.getByText("14")).toBeInTheDocument();
    expect(screen.queryByText(/out of/)).not.toBeInTheDocument();
  });

  it("uses each tool's chronologically latest entry, not the first one", () => {
    render(
      <AssessmentsSidebarSection
        riskAssessments={RISK_ASSESSMENTS}
        tools={["LSIR"]}
      />,
    );

    expect(screen.getByText("14")).toBeInTheDocument();
    expect(screen.queryByText("38")).not.toBeInTheDocument();
  });

  it("lists a tracked tool with no matching assessment as not on file", () => {
    render(
      <AssessmentsSidebarSection
        riskAssessments={RISK_ASSESSMENTS}
        tools={["LSIR", "VRAG", "STATIC_99"]}
      />,
    );

    expect(screen.getByText("Non Applicable/ Not on File")).toBeInTheDocument();
    expect(screen.getByText("VRAG")).toBeInTheDocument();
    expect(screen.getByText("STATIC_99")).toBeInTheDocument();
    // On-file tools appear once, in the assessment row -- not duplicated
    // into the not-on-file list.
    expect(screen.getAllByText("LSIR")).toHaveLength(1);
  });

  it("omits the not-on-file list entirely when every tracked tool has an assessment", () => {
    render(
      <AssessmentsSidebarSection
        riskAssessments={RISK_ASSESSMENTS}
        tools={["LSIR"]}
      />,
    );

    expect(
      screen.queryByText("Non Applicable/ Not on File"),
    ).not.toBeInTheDocument();
  });

  describe("with showScoreChange", () => {
    const renderChange = (riskAssessments: Array<ParoleRiskAssessment>) =>
      render(
        <AssessmentsSidebarSection
          riskAssessments={riskAssessments}
          tools={["LSIR"]}
          showScoreChange
        />,
      );

    it("shows a lower score as down from the previous assessment", () => {
      renderChange(RISK_ASSESSMENTS);

      expect(screen.getByRole("img", { name: "Down" })).toHaveTextContent("↓");
      expect(screen.getByText("from 38 (High) Jan 2025")).toBeInTheDocument();
    });

    it("shows a higher score as up, leaving out a missing risk level", () => {
      renderChange([
        { tool: "LSIR", level: "High", score: 38, date: "2026-05-12" },
        { tool: "LSIR", score: 14, date: "2025-01-15" },
      ]);

      expect(screen.getByRole("img", { name: "Up" })).toHaveTextContent("↑");
      expect(screen.getByText("from 14 Jan 2025")).toBeInTheDocument();
    });

    it("says when the score didn't change", () => {
      renderChange([
        { tool: "LSIR", level: "Low", score: 14, date: "2026-05-12" },
        { tool: "LSIR", level: "Low", score: 14, date: "2025-01-15" },
      ]);

      expect(
        screen.getByText("No change from 14 (Low) Jan 2025"),
      ).toBeInTheDocument();
    });

    it("says nothing for a tool with only one assessment", () => {
      renderChange([RISK_ASSESSMENTS[0]]);

      expect(screen.queryByText(/from/)).not.toBeInTheDocument();
    });
  });

  it("says nothing about the previous assessment without showScoreChange", () => {
    render(
      <AssessmentsSidebarSection
        riskAssessments={RISK_ASSESSMENTS}
        tools={["LSIR"]}
      />,
    );

    expect(screen.queryByText(/from 38/)).not.toBeInTheDocument();
  });
});
