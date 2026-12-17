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

import { act, fireEvent, render, screen } from "@testing-library/react";

import { UsIaEarlyDischargeForm } from "../../../../../WorkflowsStore/Opportunity/Forms/UsIaEarlyDischargeForm";
import { UsIaEarlyDischargeOpportunity } from "../../../../../WorkflowsStore/Opportunity/UsIa";
import { UsIaEarlyDischargeOpportunityUpdate } from "../../../../../WorkflowsStore/Opportunity/UsIa/UsIaEarlyDischargeOpportunity/types";
import { FormHeaderProps } from "../../../FormContainer";
import { FormUsIaEarlyDischargeV2 } from "../FormUsIaEarlyDischargeV2";
import { CHARGES_STEP_ID, narrativeFieldId, officerIdErrorId } from "../utils";

vi.mock("../../../FormContainer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../FormContainer")>()),
  FormContainer: ({
    additionalHeaderButtons,
    children,
    heading,
    headingId,
    menuActions = [],
    printable,
  }: FormHeaderProps) => (
    <div data-printable={String(!!printable)}>
      <div id={headingId} tabIndex={-1}>
        {heading}
      </div>
      {additionalHeaderButtons}
      {menuActions.map(({ label, onClick }) => (
        <button key={label} onClick={onClick}>
          {label}
        </button>
      ))}
      {children}
    </div>
  ),
}));
vi.mock("../FormChargesStep", () => ({
  FormChargesStep: ({
    emptySelectionAction,
  }: {
    emptySelectionAction?: string;
  }) => (
    <section id={CHARGES_STEP_ID}>
      <input type="checkbox" aria-label="First charge" />
      <input type="checkbox" aria-label="Second charge" />
      {emptySelectionAction && (
        <p>Charges step: {emptySelectionAction} pressed</p>
      )}
    </section>
  ),
}));
vi.mock("../FormOrderStep", () => ({
  FormOrderStep: ({ submitAttempted }: { submitAttempted: boolean }) => (
    <section>
      <textarea id={narrativeFieldId("POLK")} aria-label="POLK narrative" />
      <textarea
        id={narrativeFieldId("BLACK HAWK")}
        aria-label="BLACK HAWK narrative"
      />
      {["BLACK HAWK", "POLK"].map((jurisdiction) => (
        <p key={jurisdiction} id={officerIdErrorId(jurisdiction)} tabIndex={-1}>
          {jurisdiction} officer ID error
        </p>
      ))}
      {submitAttempted && <p>Order step: Submit pressed</p>}
    </section>
  ),
}));
vi.mock("../SubmitForApprovalModal", () => ({
  SubmitForApprovalModal: ({
    isOpen,
    onSubmitted,
  }: {
    isOpen: boolean;
    onSubmitted: () => void;
  }) =>
    isOpen ? (
      <div role="dialog" aria-label="Submit for approval">
        <button onClick={onSubmitted}>Finish submitting</button>
      </div>
    ) : null,
}));

vi.mock("../ApproveAndSubmitModal", () => ({
  ApproveAndSubmitModal: ({
    isOpen,
    onSendFinished,
  }: {
    isOpen: boolean;
    onSendFinished: () => void;
  }) =>
    isOpen ? (
      <div role="dialog" aria-label="Approve and submit">
        <button onClick={onSendFinished}>Finish approving</button>
      </div>
    ) : null,
}));

vi.mock("../RequestRevisionsModal", () => ({
  RequestRevisionsModal: ({
    isOpen,
    onSent,
  }: {
    isOpen: boolean;
    onSent: () => void;
  }) =>
    isOpen ? (
      <div role="dialog" aria-label="Request revisions">
        <button onClick={onSent}>Finish sending back</button>
      </div>
    ) : null,
}));

const SUBMIT = "Submit for supervisor approval";
const REQUEST_REVISIONS = "Request revisions";
const APPROVE = "Approve and submit to ICON";

function renderForm({
  charges = {},
  form = {},
  canApproveReport = false,
  recordChargeIds = Object.keys(charges ?? {}),
}: {
  charges?: UsIaEarlyDischargeOpportunityUpdate["charges"];
  form?: Partial<UsIaEarlyDischargeForm>;
  canApproveReport?: boolean;
  recordChargeIds?: string[];
} = {}) {
  const opportunity = Object.assign(
    Object.create(UsIaEarlyDischargeOpportunity.prototype),
    {
      person: { supervisionType: "PROBATION" },
      updatesSubscription: { data: { charges } },
      record: {
        formInformation: {
          charges: recordChargeIds.map((chargeExternalId) => ({
            chargeExternalId,
          })),
        },
      },
      // Copies descriptors rather than values, so a getter in form stays live.
      form: Object.defineProperties(
        {
          selectedChargeCount: 1,
          hasSendableCharges: true,
          get hasJurisdictionBlocks() {
            return this.selectedChargeCount > 0;
          },
          jurisdictionsMissingNarrative: [],
          jurisdictionsInReviewMissingNarrative: [],
          selectedChargesByJurisdiction: new Map([
            ["BLACK HAWK", []],
            ["POLK", []],
          ]),
          currentOfficerDetails: { externalId: "OFFICER-001" },
          flushPendingInputs: vi.fn().mockResolvedValue(undefined),
        },
        Object.getOwnPropertyDescriptors(form),
      ),
    },
  ) as UsIaEarlyDischargeOpportunity;
  // canApproveReport is a getter on the prototype, so assigning it would throw.
  Object.defineProperty(opportunity, "canApproveReport", {
    value: canApproveReport,
  });
  return render(<FormUsIaEarlyDischargeV2 opportunity={opportunity} />);
}

async function pressSubmit() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: SUBMIT }));
  });
}

async function pressApprove() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: APPROVE }));
  });
}

describe("FormUsIaEarlyDischargeV2", () => {
  it("opens the browser's print dialog from the header's menu", () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    renderForm();

    fireEvent.click(screen.getByRole("button", { name: "Print" }));

    expect(print).toHaveBeenCalledOnce();
  });

  it("tells the charges step, instead of printing, when no charge is selected", () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    renderForm({ form: { selectedChargeCount: 0 } });

    fireEvent.click(screen.getByRole("button", { name: "Print" }));

    expect(print).not.toHaveBeenCalled();
    expect(screen.getByText("Charges step: print pressed")).toBeInTheDocument();
  });

  it("moves focus to the first charge checkbox when Print is pressed with none selected", () => {
    vi.spyOn(window, "print").mockImplementation(() => undefined);
    renderForm({ form: { selectedChargeCount: 0 } });

    fireEvent.click(screen.getByRole("button", { name: "Print" }));

    expect(screen.getByLabelText("First charge")).toHaveFocus();
  });

  it("asks the form container to print only the form", () => {
    const { container } = renderForm();

    expect(container.querySelector('[data-printable="true"]')).not.toBeNull();
  });

  it("opens the confirmation from the header's Submit button", async () => {
    renderForm();

    await pressSubmit();

    expect(
      screen.getByRole("dialog", { name: "Submit for approval" }),
    ).toBeInTheDocument();
  });

  it("moves focus to the form heading after the report is submitted", async () => {
    renderForm();
    await pressSubmit();

    fireEvent.click(screen.getByRole("button", { name: "Finish submitting" }));

    expect(screen.getByText("Early Discharge from Probation")).toHaveFocus();
  });

  it("tells the charges step, instead of opening the confirmation, when no charge is selected", async () => {
    renderForm({ form: { selectedChargeCount: 0 } });

    expect(screen.getByRole("button", { name: SUBMIT })).toBeEnabled();
    await pressSubmit();

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(
      screen.getByText("Charges step: submit pressed"),
    ).toBeInTheDocument();
  });

  it("tells the order step, instead of opening the confirmation, when a selected narrative is empty", async () => {
    renderForm({ form: { jurisdictionsMissingNarrative: ["POLK"] } });

    await pressSubmit();

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("Order step: Submit pressed")).toBeInTheDocument();
  });

  it("moves focus to the first empty narrative, so the officer sees which one", async () => {
    renderForm({
      form: { jurisdictionsMissingNarrative: ["BLACK HAWK", "POLK"] },
    });

    await pressSubmit();

    expect(screen.getByLabelText("BLACK HAWK narrative")).toHaveFocus();
  });

  it("moves focus to the first charge checkbox when no charge is selected", async () => {
    renderForm({
      form: {
        selectedChargeCount: 0,
        jurisdictionsMissingNarrative: ["POLK"],
      },
    });

    await pressSubmit();

    expect(screen.getByLabelText("First charge")).toHaveFocus();
  });

  it("tells the order step, instead of opening the confirmation, when the user has no officer ID", async () => {
    renderForm({ form: { currentOfficerDetails: { name: "Some User" } } });

    await pressSubmit();

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("Order step: Submit pressed")).toBeInTheDocument();
  });

  it("moves focus to the first block's officer ID error when the user has none", async () => {
    renderForm({ form: { currentOfficerDetails: { name: "Some User" } } });

    await pressSubmit();

    expect(screen.getByText("BLACK HAWK officer ID error")).toHaveFocus();
  });

  it("sends the officer to an empty narrative before the officer ID error", async () => {
    renderForm({
      form: {
        currentOfficerDetails: { name: "Some User" },
        jurisdictionsMissingNarrative: ["POLK"],
      },
    });

    await pressSubmit();

    expect(screen.getByLabelText("POLK narrative")).toHaveFocus();
  });

  it("checks the narratives only after saving what was just typed", async () => {
    let saved = false;
    renderForm({
      form: {
        flushPendingInputs: vi.fn(async () => {
          saved = true;
        }),
        get jurisdictionsMissingNarrative() {
          return saved ? [] : ["POLK"];
        },
      },
    });

    await pressSubmit();

    expect(
      screen.getByRole("dialog", { name: "Submit for approval" }),
    ).toBeInTheDocument();
  });

  it("drops Submit once the report is with the supervisor", () => {
    renderForm({
      charges: { C1: { iconSubmissionStatus: "SUPERVISOR_REVIEW" } },
    });

    expect(
      screen.queryByRole("button", { name: SUBMIT }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: APPROVE }),
    ).not.toBeInTheDocument();
  });

  it("shows Submit when the only in-review entry is for a charge no longer on the record", () => {
    renderForm({
      charges: { GONE: { iconSubmissionStatus: "SUPERVISOR_REVIEW" } },
      recordChargeIds: ["C1"],
    });

    expect(screen.getByRole("button", { name: SUBMIT })).toBeInTheDocument();
  });

  it("shows Approve and submit to ICON when the viewer can approve", () => {
    renderForm({
      charges: { C1: { iconSubmissionStatus: "SUPERVISOR_REVIEW" } },
      canApproveReport: true,
    });

    expect(screen.getByRole("button", { name: APPROVE })).toBeInTheDocument();
  });

  it("opens the approval confirmation from the header's Approve button", async () => {
    renderForm({
      charges: { C1: { iconSubmissionStatus: "SUPERVISOR_REVIEW" } },
      canApproveReport: true,
    });

    await pressApprove();

    expect(
      screen.getByRole("dialog", { name: "Approve and submit" }),
    ).toBeInTheDocument();
  });

  it("moves focus to the form heading after the report is approved", async () => {
    renderForm({
      charges: { C1: { iconSubmissionStatus: "SUPERVISOR_REVIEW" } },
      canApproveReport: true,
    });
    await pressApprove();

    fireEvent.click(screen.getByRole("button", { name: "Finish approving" }));

    expect(screen.getByText("Early Discharge from Probation")).toHaveFocus();
  });

  it("a supervisor's menu offers Request revisions before Print", () => {
    renderForm({
      charges: { C1: { iconSubmissionStatus: "SUPERVISOR_REVIEW" } },
      canApproveReport: true,
    });

    const labels = screen
      .getAllByRole("button")
      .map((button) => button.textContent);
    expect(labels.indexOf(REQUEST_REVISIONS)).toBeGreaterThan(-1);
    expect(labels.indexOf(REQUEST_REVISIONS)).toBeLessThan(
      labels.indexOf("Print"),
    );
  });

  it("the menu has no Request revisions when the report can't be approved", () => {
    renderForm({
      charges: { C1: { iconSubmissionStatus: "SUPERVISOR_REVIEW" } },
      canApproveReport: false,
    });

    expect(
      screen.queryByRole("button", { name: REQUEST_REVISIONS }),
    ).toBeNull();
  });

  it("choosing it opens the Request revisions modal", () => {
    renderForm({
      charges: { C1: { iconSubmissionStatus: "SUPERVISOR_REVIEW" } },
      canApproveReport: true,
    });

    fireEvent.click(screen.getByRole("button", { name: REQUEST_REVISIONS }));

    expect(
      screen.getByRole("dialog", { name: REQUEST_REVISIONS }),
    ).toBeInTheDocument();
  });

  it("moves focus to the form heading after the report is sent back", () => {
    renderForm({
      charges: { C1: { iconSubmissionStatus: "SUPERVISOR_REVIEW" } },
      canApproveReport: true,
    });
    fireEvent.click(screen.getByRole("button", { name: REQUEST_REVISIONS }));

    fireEvent.click(
      screen.getByRole("button", { name: "Finish sending back" }),
    );

    expect(screen.getByText("Early Discharge from Probation")).toHaveFocus();
  });

  it("tells the order step, instead of opening the approval confirmation, when a narrative in review is empty", async () => {
    renderForm({
      charges: { C1: { iconSubmissionStatus: "SUPERVISOR_REVIEW" } },
      canApproveReport: true,
      form: { jurisdictionsInReviewMissingNarrative: ["POLK"] },
    });

    await pressApprove();

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("Order step: Submit pressed")).toBeInTheDocument();
  });

  it("moves focus to the first empty narrative in review, so the supervisor sees which one", async () => {
    renderForm({
      charges: { C1: { iconSubmissionStatus: "SUPERVISOR_REVIEW" } },
      canApproveReport: true,
      form: { jurisdictionsInReviewMissingNarrative: ["BLACK HAWK", "POLK"] },
    });

    await pressApprove();

    expect(screen.getByLabelText("BLACK HAWK narrative")).toHaveFocus();
  });

  it("checks the narratives in review only after saving what was just typed", async () => {
    let saved = false;
    renderForm({
      charges: { C1: { iconSubmissionStatus: "SUPERVISOR_REVIEW" } },
      canApproveReport: true,
      form: {
        flushPendingInputs: vi.fn(async () => {
          saved = true;
        }),
        get jurisdictionsInReviewMissingNarrative() {
          return saved ? [] : ["POLK"];
        },
      },
    });

    await pressApprove();

    expect(
      screen.getByRole("dialog", { name: "Approve and submit" }),
    ).toBeInTheDocument();
  });

  it("Submit is hidden when no charge can be sent", () => {
    renderForm({ form: { selectedChargeCount: 0, hasSendableCharges: false } });

    expect(
      screen.queryByRole("button", { name: SUBMIT }),
    ).not.toBeInTheDocument();
  });

  it("Submit with sendable charges but none selected still shows the error", async () => {
    renderForm({ form: { selectedChargeCount: 0, hasSendableCharges: true } });

    await pressSubmit();

    expect(
      screen.getByText("Charges step: submit pressed"),
    ).toBeInTheDocument();
  });

  it("Print works when only submitted blocks exist", () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    renderForm({
      form: {
        selectedChargeCount: 0,
        hasSendableCharges: false,
        hasJurisdictionBlocks: true,
      },
    });

    fireEvent.click(screen.getByRole("button", { name: "Print" }));

    expect(print).toHaveBeenCalledOnce();
    expect(screen.queryByText("Charges step: print pressed")).toBeNull();
  });
});
