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
import { MemoryRouter } from "react-router-dom";

import { OpportunityCardInfo } from "~datatypes";

import { useFeatureVariants } from "../../../components/StoreProvider";
import { ConfigLabels } from "../../../InsightsStore/presenters/types";
import { InsightsSupervisorOpportunityDetailCard } from "../InsightsSupervisorOpportunityDetailCard";

vi.mock("../../../components/StoreProvider");

const cardInfo: OpportunityCardInfo = {
  label: "Annual Report Status",
  priority: "NORMAL",
  officersWithRelevantClients: [],
  relevantClientsCount: 2,
  opportunityType: "usTxAnnualReportStatusV2",
  urlSection: "AnnualReportStatusV2",
};

const labels = { supervisionJiiLabel: "client" } as ConfigLabels;

function renderCard(info: OpportunityCardInfo = cardInfo) {
  render(
    <MemoryRouter>
      <InsightsSupervisorOpportunityDetailCard
        cardInfo={info}
        labels={labels}
      />
    </MemoryRouter>,
  );
}

describe("InsightsSupervisorOpportunityDetailCard", () => {
  beforeEach(() => {
    vi.mocked(useFeatureVariants).mockReturnValue({});
  });

  it("titles the card with the opportunity label by default", () => {
    renderCard();

    expect(screen.getByText("Annual Report Status")).toBeInTheDocument();
  });

  it("uses the configured card title when one is set", () => {
    renderCard({
      ...cardInfo,
      insightsSupervisorOpportunityDetailCardTitle:
        "New clients eligible for Annual Report Status",
    });

    expect(
      screen.getByText("New clients eligible for Annual Report Status"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Annual Report Status")).not.toBeInTheDocument();
  });
});
