// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2025 Recidiviz, Inc.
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

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import toast from "react-hot-toast";

import { useRootStore } from "../../../../components/StoreProvider";
import { RootStore } from "../../../../RootStore";
import { UsIaEarlyDischargeOpportunity } from "../../../../WorkflowsStore/Opportunity/UsIa";
import {
  OpportunitySidePanelProvider,
  useOpportunitySidePanel,
} from "../../../WorkflowsJusticeInvolvedPersonProfile/OpportunitySidePanelContext";
import {
  deleteSubmitted,
  markSubmittedAndToast,
} from "../../DropdownMenuButton";
import UsIaMenuButton from "../UsIaMenuButton";

vi.mock("../../../../components/StoreProvider", () => ({
  useRootStore: vi.fn(),
}));
const useRootStoreMock = vi.mocked(useRootStore);
vi.mock("react-hot-toast");

describe("UsIaMenuButton", () => {
  let opportunity: UsIaEarlyDischargeOpportunity;

  beforeEach(() => {
    useRootStoreMock.mockReturnValue({
      workflowsStore: {
        currentUserEmail: "mock-email",
        updateSelectedOpportunityOnFullProfile: vi.fn(),
      },
    } as unknown as RootStore);
  });

  const menuOptionsByStatus = [
    [
      "ELIGIBLE_NOW",
      "Update Eligibility",
      ["Submit for Supervisor Approval", "Mark as Ineligible"],
    ],
    ["ACTION_PLAN_REVIEW", "Review", ["Request Revisions", "Approve Snooze"]],
    [
      "ACTION_PLAN_REVIEW_REVISION",
      "Update Eligibility",
      ["Edit Action Plan", "Mark as Eligible"],
    ],
    ["SNOOZE_REVIEW", "Review", ["Deny Indefinite Snooze", "Approve Snooze"]],
    [
      "DISCHARGE_FORM_REVIEW",
      "Review",
      ["Approve Discharge and Forms", "Mark as Ineligible"],
    ],
    [
      "DISCHARGE_FORM_REVISION",
      "Update Eligibility",
      ["Submit for Supervisor Approval", "Mark as Ineligible"],
    ],
    [
      "READY_FOR_DISCHARGE",
      "Update Eligibility",
      ["Mark Submitted", "Mark as Ineligible"],
    ],
    ["DENIED", "Update Eligibility", ["Change Snooze/Denial Reason"]],
    [
      "SUBMITTED",
      "Update Eligibility",
      ["Revert from Submitted", "Mark as Ineligible"],
    ],
  ];

  test.each(menuOptionsByStatus)(
    "renders appropriate menu options for %s status",
    (clientStatus, buttonLabel, expectedOptions) => {
      opportunity = {
        clientStatus,
      } as unknown as UsIaEarlyDischargeOpportunity;

      render(
        <OpportunitySidePanelProvider>
          <UsIaMenuButton
            opportunity={opportunity}
            markSubmittedAndToast={async () => {
              await markSubmittedAndToast({ opportunity: opportunity });
            }}
            deleteSubmitted={async () => {
              await deleteSubmitted(opportunity);
            }}
          />
        </OpportunitySidePanelProvider>,
      );

      const menuButton = screen.getByRole("button");
      fireEvent.click(menuButton);

      const menuDropdownOptions = screen.getAllByRole("menuitem");
      const labels = menuDropdownOptions.map((node) => node.textContent);

      expect(menuButton.textContent).toEqual(buttonLabel);
      expect(labels.length).toEqual(expectedOptions.length);
      expect(labels).toEqual(expectedOptions);
    },
  );

  it("leaves V1's Submit for Supervisor Approval out for V2 users", () => {
    opportunity = {
      usesV2Form: true,
      clientStatus: "ELIGIBLE_NOW",
    } as unknown as UsIaEarlyDischargeOpportunity;

    render(
      <OpportunitySidePanelProvider>
        <UsIaMenuButton
          opportunity={opportunity}
          markSubmittedAndToast={vi.fn()}
          deleteSubmitted={vi.fn()}
        />
      </OpportunitySidePanelProvider>,
    );
    fireEvent.click(screen.getByRole("button"));

    expect(
      screen.getAllByRole("menuitem").map((node) => node.textContent),
    ).toEqual(["Mark as Ineligible"]);
  });

  it("offers a sent-back client the Eligible Now options", () => {
    opportunity = {
      usesV2Form: true,
      clientStatus: "DISCHARGE_FORM_REVISION",
    } as unknown as UsIaEarlyDischargeOpportunity;

    render(
      <OpportunitySidePanelProvider>
        <UsIaMenuButton
          opportunity={opportunity}
          markSubmittedAndToast={vi.fn()}
          deleteSubmitted={vi.fn()}
        />
      </OpportunitySidePanelProvider>,
    );
    fireEvent.click(screen.getByRole("button"));

    expect(
      screen.getAllByRole("menuitem").map((node) => node.textContent),
    ).toEqual(["Mark as Ineligible"]);
  });

  it("leaves V1's Approve Discharge and Forms out for V2 users", () => {
    opportunity = {
      usesV2Form: true,
      clientStatus: "DISCHARGE_FORM_REVIEW",
    } as unknown as UsIaEarlyDischargeOpportunity;

    render(
      <OpportunitySidePanelProvider>
        <UsIaMenuButton
          opportunity={opportunity}
          markSubmittedAndToast={vi.fn()}
          deleteSubmitted={vi.fn()}
        />
      </OpportunitySidePanelProvider>,
    );
    fireEvent.click(screen.getByRole("button"));

    expect(
      screen.getAllByRole("menuitem").map((node) => node.textContent),
    ).toEqual(["Mark as Ineligible"]);
  });

  describe("on a sent-back action plan", () => {
    const CurrentView = () => {
      const { currentView } = useOpportunitySidePanel();
      return <div data-testid="current-view">{currentView}</div>;
    };

    const renderAndOpenMenu = ({ usesV2Form }: { usesV2Form: boolean }) => {
      opportunity = {
        usesV2Form,
        clientStatus: "ACTION_PLAN_REVIEW_REVISION",
        markActionHistoryStale: vi.fn(),
        person: { displayName: "Jane Doe" },
        config: { label: "Early Discharge" },
        tabTitle: () => "Eligible Now",
      } as unknown as UsIaEarlyDischargeOpportunity;

      render(
        <OpportunitySidePanelProvider>
          <UsIaMenuButton
            opportunity={opportunity}
            markSubmittedAndToast={vi.fn()}
            deleteSubmitted={vi.fn()}
          />
          <CurrentView />
        </OpportunitySidePanelProvider>,
      );
      fireEvent.click(screen.getByRole("button"));
    };

    it("withdraws the plan in place for V2 users", async () => {
      renderAndOpenMenu({ usesV2Form: true });

      expect(
        screen.getAllByRole("menuitem").map((node) => node.textContent),
      ).toEqual(["Edit Action Plan", "Withdraw Action Plan"]);

      fireEvent.click(
        screen.getByRole("menuitem", { name: "Withdraw Action Plan" }),
      );

      await waitFor(() => expect(toast).toHaveBeenCalled());
      expect(opportunity.markActionHistoryStale).toHaveBeenCalled();
      expect(screen.getByTestId("current-view")).toHaveTextContent(
        "OPPORTUNITY_PREVIEW",
      );

      expect(vi.mocked(toast).mock.calls[0][0]).toMatchObject({
        props: {
          toastText: expect.stringContaining(
            "withdrawn Jane Doe's action plan",
          ),
        },
      });
    });

    it("opens V1's discharge request view from Mark as Eligible", () => {
      renderAndOpenMenu({ usesV2Form: false });

      fireEvent.click(
        screen.getByRole("menuitem", { name: "Mark as Eligible" }),
      );

      expect(opportunity.markActionHistoryStale).not.toHaveBeenCalled();
      expect(screen.getByTestId("current-view")).toHaveTextContent(
        "US_IA_MARK_ELIGIBLE_FOR_APPROVAL",
      );
    });
  });
});
