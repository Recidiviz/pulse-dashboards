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

import { cleanup, render, screen } from "@testing-library/react";
import { Timestamp } from "firebase/firestore";

import { UsIaEarlyDischargeCharge } from "~datatypes";

import { formatWorkflowsDate } from "../../../../../utils";
import { UsIaEarlyDischargeForm } from "../../../../../WorkflowsStore/Opportunity/Forms/UsIaEarlyDischargeForm";
import { UsIaEarlyDischargeOpportunity } from "../../../../../WorkflowsStore/Opportunity/UsIa/UsIaEarlyDischargeOpportunity";
import { UsIaEarlyDischargeOpportunityUpdate } from "../../../../../WorkflowsStore/Opportunity/UsIa/UsIaEarlyDischargeOpportunity/types";
import { OpportunityFormProvider } from "../../../OpportunityFormContext";
import { FormOrderStep } from "../FormOrderStep";

vi.mock("../FormJurisdictionBlock", () => ({
  FormJurisdictionBlock: ({
    jurisdiction,
    charges,
    submitAttempted,
    sentToIcon,
  }: {
    jurisdiction: string;
    charges: UsIaEarlyDischargeCharge[];
    submitAttempted: boolean;
    sentToIcon?: boolean;
  }) => (
    <section
      aria-label={`${jurisdiction} ${sentToIcon ? "submitted" : "draft"} block`}
    >
      {charges.map((c) => (
        <div key={c.chargeExternalId}>{c.description}</div>
      ))}
      {submitAttempted && <p>{jurisdiction} block: Submit pressed</p>}
    </section>
  ),
}));

function charge(
  jurisdiction: string,
  chargeExternalId: string,
  description: string,
) {
  return {
    jurisdiction,
    chargeExternalId,
    description,
  } as UsIaEarlyDischargeCharge;
}

function renderStep(
  selectedChargesByJurisdiction: Map<string, UsIaEarlyDischargeCharge[]>,
  chargesByJurisdiction = selectedChargesByJurisdiction,
  submitAttempted = false,
) {
  const form = {
    opportunity: {
      chargesByJurisdiction,
      person: {
        displayId: "DOC-001",
        fullName: { givenNames: "Jordan", surname: "Example" },
      },
    },
    selectedChargesByJurisdiction,
    jurisdictionsSentToIcon: new Map(),
    sentSubmission: () => undefined,
    hasSelectableCharges: true,
    selectedChargeCount: [...selectedChargesByJurisdiction.values()].flat()
      .length,
  } as unknown as UsIaEarlyDischargeForm;

  render(
    <OpportunityFormProvider value={form}>
      <FormOrderStep submitAttempted={submitAttempted} />
    </OpportunityFormProvider>,
  );
}

describe("FormOrderStep", () => {
  it("renders only the selected charges", () => {
    const theft = charge("POLK", "CHARGE-001", "THEFT");
    const burglary = charge("POLK", "CHARGE-002", "BURGLARY");
    renderStep(
      new Map([["POLK", [burglary]]]),
      new Map([["POLK", [theft, burglary]]]),
    );

    expect(screen.getByLabelText("POLK draft block")).toBeInTheDocument();
    expect(screen.getByText("BURGLARY")).toBeInTheDocument();
    expect(screen.queryByText("THEFT")).not.toBeInTheDocument();
    expect(screen.getByText("Shared header")).toBeInTheDocument();
  });

  it("renders a block for every jurisdiction in the selection", () => {
    renderStep(
      new Map([
        ["POLK", [charge("POLK", "CHARGE-001", "THEFT")]],
        ["LINN", [charge("LINN", "CHARGE-002", "BURGLARY")]],
      ]),
    );

    expect(screen.getByLabelText("POLK draft block")).toBeInTheDocument();
    expect(screen.getByLabelText("LINN draft block")).toBeInTheDocument();
  });

  it("counts the selected charges and the forms they make", () => {
    renderStep(
      new Map([
        [
          "POLK",
          [
            charge("POLK", "CHARGE-001", "THEFT"),
            charge("POLK", "CHARGE-002", "BURGLARY"),
          ],
        ],
        ["LINN", [charge("LINN", "CHARGE-003", "ROBBERY")]],
      ]),
    );

    expect(
      screen.getByText("3 charges selected / 2 forms"),
    ).toBeInTheDocument();
  });

  it("uses singular words for one charge and one form", () => {
    renderStep(new Map([["POLK", [charge("POLK", "CHARGE-001", "THEFT")]]]));

    expect(screen.getByText("1 charge selected / 1 form")).toBeInTheDocument();
  });

  it("shows an empty state when no charges are selected", () => {
    renderStep(
      new Map(),
      new Map([["POLK", [charge("POLK", "CHARGE-001", "THEFT")]]]),
    );

    expect(
      screen.getByText(
        "No charges selected — select charges above to generate the report.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Shared header")).not.toBeInTheDocument();
  });

  it("says the client has no eligible charges when there are none to select", () => {
    renderStep(new Map());

    expect(
      screen.getByText("No eligible charges for this client."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/select charges above/)).not.toBeInTheDocument();
    expect(screen.queryByText("Shared header")).not.toBeInTheDocument();
  });

  it("prints the report without its step label or selection count", () => {
    renderStep(new Map([["POLK", [charge("POLK", "FECR001", "THEFT")]]]));

    expect(screen.getByText("Step 2")).toHaveStyleRule("display", "none", {
      media: "print",
    });
    expect(screen.getByText(/selected \//)).toHaveStyleRule("display", "none", {
      media: "print",
    });
    expect(
      screen.getByRole("region", { name: "Discharge Order Report" }),
    ).not.toHaveStyleRule("display", "none", { media: "print" });
  });

  it("tells each block when Submit has been pressed", () => {
    const selected = new Map([
      ["POLK", [charge("POLK", "CHARGE-001", "THEFT")]],
      ["LINN", [charge("LINN", "CHARGE-002", "BURGLARY")]],
    ]);
    renderStep(selected, selected, true);

    expect(screen.getByText("POLK block: Submit pressed")).toBeInTheDocument();
    expect(screen.getByText("LINN block: Submit pressed")).toBeInTheDocument();
  });
});

// Renders the step over a real form and opportunity with the given charge
// statuses, so which blocks show comes from the real selection logic.
function renderWithStatuses(
  charges: UsIaEarlyDischargeCharge[],
  statuses: UsIaEarlyDischargeOpportunityUpdate["charges"],
) {
  const opportunity = Object.assign(
    Object.create(UsIaEarlyDischargeOpportunity.prototype),
    {
      person: {
        displayId: "DOC-001",
        fullName: { givenNames: "Jordan", surname: "Example" },
      },
      record: { formInformation: { charges } },
      updatesSubscription: { data: { charges: statuses } },
    },
  );
  const form = Object.assign(Object.create(UsIaEarlyDischargeForm.prototype), {
    opportunity,
    updatesSubscription: { data: {} },
  }) as UsIaEarlyDischargeForm;

  render(
    <OpportunityFormProvider value={form}>
      <FormOrderStep />
    </OpportunityFormProvider>,
  );
}

describe("submitted jurisdictions", () => {
  const polkTheft = charge("POLK", "CHARGE-001", "THEFT");
  const polkBurglary = charge("POLK", "CHARGE-002", "BURGLARY");
  const linnForgery = charge("LINN", "CHARGE-003", "FORGERY");
  const scottMischief = charge("SCOTT", "CHARGE-004", "MISCHIEF");

  it("a jurisdiction with no eligible charges gets a read-only block", () => {
    renderWithStatuses([polkTheft, linnForgery], {
      "CHARGE-003": { iconSubmissionStatus: "SUCCESS" },
    });

    expect(screen.getByLabelText("POLK draft block")).toBeInTheDocument();
    expect(screen.getByLabelText("LINN submitted block")).toBeInTheDocument();
    expect(screen.getByText("FORGERY")).toBeInTheDocument();
  });

  it("the header counts selected charges and their forms only", () => {
    renderWithStatuses([polkTheft, polkBurglary, linnForgery], {
      "CHARGE-001": { iconSubmissionStatus: "IN_PROGRESS" },
      "CHARGE-003": { iconSubmissionStatus: "FAILURE" },
    });

    expect(screen.getByText("1 charge selected / 1 form")).toBeInTheDocument();
  });

  it("Molly's in-review jurisdiction shows once, as a draft block", () => {
    renderWithStatuses([scottMischief], {
      "CHARGE-004": { iconSubmissionStatus: "SUPERVISOR_REVIEW" },
    });

    expect(screen.getAllByLabelText(/ block$/)).toHaveLength(1);
    expect(screen.getByLabelText("SCOTT draft block")).toBeInTheDocument();
  });

  it("shows submitted blocks instead of the empty state when nothing is selected", () => {
    renderWithStatuses([linnForgery], {
      "CHARGE-003": { iconSubmissionStatus: "FAILURE" },
    });

    expect(screen.getByLabelText("LINN submitted block")).toBeInTheDocument();
    expect(screen.getByText("Shared header")).toBeInTheDocument();
    expect(screen.queryByText(/No charges selected/)).toBeNull();
  });

  it("a failed jurisdiction with a new eligible charge shows an editable block", () => {
    renderWithStatuses([polkTheft, polkBurglary], {
      "CHARGE-001": { iconSubmissionStatus: "FAILURE" },
    });

    expect(screen.getByLabelText("POLK draft block")).toBeInTheDocument();
    expect(screen.queryByLabelText("POLK submitted block")).toBeNull();
    expect(screen.queryByText("THEFT")).toBeNull();
  });

  describe("header Date", () => {
    const NOV_1 = new Date(2026, 10, 1);
    const NOV_3 = new Date(2026, 10, 3);
    const sentOn = (date: Date) => ({
      by: "officer@example.com",
      date: Timestamp.fromDate(date),
      officerDetails: {},
    });
    const headerDate = () =>
      screen.getByText("Date").nextElementSibling?.textContent;

    it("dates the header by the latest submission when every block is sent", () => {
      renderWithStatuses([scottMischief], {
        "CHARGE-004": {
          iconSubmissionStatus: "SUPERVISOR_REVIEW",
          submittedForApproval: sentOn(NOV_3),
        },
      });
      expect(headerDate()).toBe(formatWorkflowsDate(NOV_3));
      cleanup();

      renderWithStatuses([linnForgery, scottMischief], {
        "CHARGE-003": {
          iconSubmissionStatus: "SUCCESS",
          submittedForApproval: sentOn(NOV_3),
        },
        "CHARGE-004": {
          iconSubmissionStatus: "SUPERVISOR_REVIEW",
          submittedForApproval: sentOn(NOV_1),
        },
      });
      expect(headerDate()).toBe(formatWorkflowsDate(NOV_3));
    });

    it("dates the header today while a block has charges going out next", () => {
      renderWithStatuses([linnForgery, polkTheft], {
        "CHARGE-003": {
          iconSubmissionStatus: "SUCCESS",
          submittedForApproval: sentOn(NOV_3),
        },
      });

      expect(headerDate()).toBe(formatWorkflowsDate(new Date()));
    });

    it("a charge added during review stays out of its jurisdiction's block, and the header keeps the submission date", () => {
      renderWithStatuses([polkTheft, polkBurglary], {
        "CHARGE-001": {
          iconSubmissionStatus: "SUPERVISOR_REVIEW",
          submittedForApproval: sentOn(NOV_3),
        },
      });

      expect(screen.getByText("THEFT")).toBeInTheDocument();
      expect(screen.queryByText("BURGLARY")).toBeNull();
      expect(headerDate()).toBe(formatWorkflowsDate(NOV_3));
    });

    it("during review, a jurisdiction the PO left out entirely gets no block, and the header keeps the submission date", () => {
      renderWithStatuses([polkTheft, linnForgery], {
        "CHARGE-001": {
          iconSubmissionStatus: "SUPERVISOR_REVIEW",
          submittedForApproval: sentOn(NOV_3),
        },
      });

      expect(screen.getAllByLabelText(/ block$/)).toHaveLength(1);
      expect(screen.getByLabelText("POLK draft block")).toBeInTheDocument();
      expect(headerDate()).toBe(formatWorkflowsDate(NOV_3));
    });
  });

  it("hides the selected charges and forms count when no charge has a checkbox", () => {
    renderWithStatuses([polkTheft, linnForgery], {
      "CHARGE-001": { iconSubmissionStatus: "SUPERVISOR_REVIEW" },
    });

    expect(screen.queryByText(/selected \//)).toBeNull();
  });

  describe("header Auto-filled badge", () => {
    const sent = {
      by: "officer@example.com",
      date: Timestamp.fromDate(new Date(2026, 10, 3)),
      officerDetails: {},
    };

    it("hides the badge once every block is sent", () => {
      renderWithStatuses([scottMischief], {
        "CHARGE-004": {
          iconSubmissionStatus: "SUPERVISOR_REVIEW",
          submittedForApproval: sent,
        },
      });

      expect(screen.queryByText("Auto-filled")).toBeNull();
    });

    it("shows the badge while a block has charges going out next", () => {
      renderWithStatuses([linnForgery, polkTheft], {
        "CHARGE-003": {
          iconSubmissionStatus: "SUCCESS",
          submittedForApproval: sent,
        },
      });

      expect(screen.getByText("Auto-filled")).toBeInTheDocument();
    });
  });

  it("keeps draft and submitted blocks in record order", () => {
    renderWithStatuses([linnForgery, polkTheft, scottMischief], {
      "CHARGE-003": { iconSubmissionStatus: "SUCCESS" },
    });

    expect(
      screen
        .getAllByLabelText(/ block$/)
        .map((block) => block.getAttribute("aria-label")),
    ).toEqual([
      "LINN submitted block",
      "POLK draft block",
      "SCOTT draft block",
    ]);
  });
});
