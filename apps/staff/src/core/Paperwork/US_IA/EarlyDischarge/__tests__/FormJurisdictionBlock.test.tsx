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
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { axe } from "jest-axe";

import { UsIaEarlyDischargeCharge } from "~datatypes";
import { palette } from "~design-system";

import { UsIaEarlyDischargeForm } from "../../../../../WorkflowsStore/Opportunity/Forms/UsIaEarlyDischargeForm";
import {
  UsIaEarlyDischargeApproval,
  UsIaEarlyDischargeOfficerDetails,
  UsIaEarlyDischargeStatusDetails,
  UsIaEarlyDischargeSubmission,
} from "../../../../../WorkflowsStore/Opportunity/UsIa/UsIaEarlyDischargeOpportunity/types";
import { OpportunityFormProvider } from "../../../OpportunityFormContext";
import { REACTIVE_INPUT_UPDATE_DELAY } from "../../../utils";
import { FormJurisdictionBlock } from "../FormJurisdictionBlock";
import { narrativeFieldId, officerIdErrorId } from "../utils";

function charge(causeNumber: string): UsIaEarlyDischargeCharge {
  return {
    jurisdiction: "BLACK HAWK",
    causeNumber,
    description: "THEFT IN THE THIRD DEGREE",
    counts: 1,
    chargeExternalId: causeNumber,
    crimeCdOffenseType: "",
    classificationTypeRawText: "Aggravated Misdemeanor",
    statute: "",
    tdd: "",
    sdd: "",
  };
}

function renderBlock(
  charges: UsIaEarlyDischargeCharge[],
  formData: Record<string, string> = {},
  {
    submitAttempted,
    jurisdictionStatus = { status: "ELIGIBLE" },
    sentToIcon = false,
    opportunityOverrides = {},
    currentOfficerDetails = {
      externalId: "OFFICER-001",
      name: "Jane Doe",
      title: "Probation Officer",
    },
    currentApproverDetails = {
      externalId: "SUPERVISOR-002",
      name: "Pat Reviewer",
      title: "District Supervisor",
    },
    sentSubmission,
    approval,
    supervisorNames = {},
  }: {
    submitAttempted?: boolean;
    jurisdictionStatus?: UsIaEarlyDischargeStatusDetails;
    sentToIcon?: boolean;
    opportunityOverrides?: Record<string, unknown>;
    currentOfficerDetails?: UsIaEarlyDischargeOfficerDetails;
    currentApproverDetails?: UsIaEarlyDischargeOfficerDetails;
    sentSubmission?: UsIaEarlyDischargeSubmission;
    approval?: UsIaEarlyDischargeApproval;
    supervisorNames?: Record<string, string>;
  } = {},
) {
  const form = {
    formData,
    formIsDownloading: false,
    formIsReverting: false,
    updateDraftData: vi.fn(),
    currentOfficerDetails,
    currentApproverDetails,
    sentSubmission: vi.fn().mockReturnValue(sentSubmission),
    approval: vi.fn().mockReturnValue(approval),
    supervisorName: vi.fn((officerExternalId?: string) =>
      officerExternalId ? supervisorNames[officerExternalId] : undefined,
    ),
    opportunity: {
      jurisdictionStatus: vi.fn().mockReturnValue(jurisdictionStatus),
      statusOfCharges: vi.fn().mockReturnValue(jurisdictionStatus),
      latestIconCharge: vi
        .fn()
        .mockReturnValue(
          !sentToIcon || jurisdictionStatus.status === "UNKNOWN"
            ? undefined
            : { chargeExternalId: "FECR002891", details: jurisdictionStatus },
        ),
      chargesByJurisdiction: new Map([["BLACK HAWK", charges]]),
      isChargeSendable: vi.fn().mockReturnValue(false),
      canApproveReport: false,
      chargesInReviewByJurisdiction: new Map(),
      hasChargesInSupervisorReview: false,
      ...opportunityOverrides,
    },
  } as unknown as UsIaEarlyDischargeForm;

  render(
    <OpportunityFormProvider value={form}>
      <FormJurisdictionBlock
        jurisdiction="BLACK HAWK"
        charges={charges}
        submitAttempted={submitAttempted}
        sentToIcon={sentToIcon}
      />
    </OpportunityFormProvider>,
  );
  return form;
}

describe("FormJurisdictionBlock", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  describe("last report failed", () => {
    const NOTICE =
      "BLACK HAWK's last report failed in ICON and needs to be entered by hand. Editing this narrative discards the text from that report.";

    it("warns above a draft's narrative when ICON's latest answer was a failure", () => {
      renderBlock(
        [charge("FECR002891")],
        {},
        {
          opportunityOverrides: {
            latestIconCharge: vi.fn().mockReturnValue({
              chargeExternalId: "FECR002891",
              details: {
                status: "FAILURE",
                errorMessage: "ATG: charge not found",
              },
            }),
          },
        },
      );

      const notice = screen.getByText(NOTICE);
      expect(screen.getByText("ATG: charge not found")).toBeInTheDocument();
      expect(notice.closest(".fs-exclude")).not.toBeNull();
      expect(
        notice.compareDocumentPosition(screen.getByRole("textbox")) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it("links the warning to the narrative, so screen readers read it with the field", () => {
      renderBlock(
        [charge("FECR002891")],
        {},
        {
          opportunityOverrides: {
            latestIconCharge: vi.fn().mockReturnValue({
              chargeExternalId: "FECR002891",
              details: {
                status: "FAILURE",
                errorMessage: "ATG: charge not found",
              },
            }),
          },
        },
      );

      const narrative = screen.getByRole("textbox");
      expect(narrative).toHaveAccessibleDescription(
        expect.stringContaining(NOTICE),
      );
      expect(narrative).toHaveAccessibleDescription(
        expect.stringContaining("ATG: charge not found"),
      );
    });

    it("links both the missing-narrative error and the warning after Submit", () => {
      renderBlock(
        [charge("FECR002891")],
        {},
        {
          submitAttempted: true,
          opportunityOverrides: {
            latestIconCharge: vi.fn().mockReturnValue({
              chargeExternalId: "FECR002891",
              details: { status: "FAILURE" },
            }),
          },
        },
      );

      const narrative = screen.getByRole("textbox");
      expect(narrative).toHaveAccessibleDescription(
        expect.stringContaining("Narrative required for BLACK HAWK"),
      );
      expect(narrative).toHaveAccessibleDescription(
        expect.stringContaining(NOTICE),
      );
    });

    it("stays quiet when ICON's latest answer was not a failure", () => {
      renderBlock(
        [charge("FECR002891")],
        {},
        {
          opportunityOverrides: {
            latestIconCharge: vi.fn().mockReturnValue({
              chargeExternalId: "FECR002891",
              details: { status: "SUCCESS" },
            }),
          },
        },
      );

      expect(screen.queryByText(NOTICE)).toBeNull();
    });

    it("isn't shown on a read-only block, which has its own failure warning", () => {
      renderBlock(
        [charge("FECR002891")],
        {},
        {
          jurisdictionStatus: {
            status: "FAILURE",
            errorMessage: "ATG: charge not found",
          },
          sentToIcon: true,
        },
      );

      expect(screen.queryByText(NOTICE)).toBeNull();
    });
  });

  describe("narrative may have changed", () => {
    it("says so on a read-only block whose jurisdiction still has a charge to send", () => {
      renderBlock(
        [charge("FECR002891")],
        {},
        {
          jurisdictionStatus: { status: "FAILURE" },
          sentToIcon: true,
          opportunityOverrides: {
            isChargeSendable: vi.fn().mockReturnValue(true),
          },
        },
      );

      expect(screen.getByRole("textbox")).toHaveAccessibleDescription(
        "Narrative text may have changed since submission.",
      );
      expect(
        screen.queryByText("Submitted as written. Not editable at this stage."),
      ).toBeNull();
    });

    it("isn't shown for an unknown status, which doesn't show the report went out", () => {
      renderBlock(
        [charge("FECR002891")],
        {},
        {
          jurisdictionStatus: { status: "UNKNOWN" },
          sentToIcon: true,
          opportunityOverrides: {
            isChargeSendable: vi.fn().mockReturnValue(true),
          },
        },
      );

      expect(
        screen.queryByText("Narrative text may have changed since submission."),
      ).toBeNull();
    });
  });

  describe("read-only", () => {
    it("shows the narrative as sent, locked, with the submitted note", () => {
      renderBlock(
        [charge("FECR002891")],
        { "narrative-BLACK HAWK": "Paid restitution in full." },
        {
          jurisdictionStatus: { status: "SUCCESS", date: new Date(2026, 8, 1) },
          sentToIcon: true,
        },
      );

      const narrative = screen.getByRole("textbox");
      expect(narrative).toHaveValue("Paid restitution in full.");
      expect(narrative).toHaveAttribute("readonly");
      expect(
        screen.getByText("Submitted as written. Not editable at this stage."),
      ).toBeInTheDocument();
      expect(
        screen.getByText("Accepted by ICON Sep 1, 2026"),
      ).toBeInTheDocument();
    });

    it("drops the required marker and the error color, and links the note to the field", () => {
      renderBlock(
        [charge("FECR002891")],
        { "narrative-BLACK HAWK": "" },
        { jurisdictionStatus: { status: "FAILURE" }, sentToIcon: true },
      );

      expect(screen.queryByText("*Required")).toBeNull();
      expect(screen.getByText("0")).not.toHaveStyle({
        color: palette.data.crimson1,
      });
      expect(screen.getByRole("textbox")).toHaveAccessibleDescription(
        "Submitted as written. Not editable at this stage.",
      );
    });

    it("ignores typing into a submitted narrative", async () => {
      const form = renderBlock(
        [charge("FECR002891")],
        { "narrative-BLACK HAWK": "Paid restitution in full." },
        { jurisdictionStatus: { status: "SUCCESS" }, sentToIcon: true },
      );
      vi.useFakeTimers();

      fireEvent.change(screen.getByRole("textbox"), {
        target: { value: "Edited" },
      });
      act(() => vi.advanceTimersByTime(REACTIVE_INPUT_UPDATE_DELAY + 100));

      expect(form.updateDraftData).not.toHaveBeenCalled();
    });

    it("leaves out the submitted note when every charge's status is unknown", () => {
      renderBlock(
        [charge("FECR002891")],
        { "narrative-BLACK HAWK": "Paid restitution in full." },
        { jurisdictionStatus: { status: "UNKNOWN" }, sentToIcon: true },
      );

      expect(screen.getByRole("textbox")).toHaveAttribute("readonly");
      expect(
        screen.queryByText("Submitted as written. Not editable at this stage."),
      ).toBeNull();
    });

    it("shows ICON's most recent answer rather than the jurisdiction's overall status", () => {
      const form = renderBlock(
        [charge("FECR002891")],
        {},
        {
          jurisdictionStatus: {
            status: "FAILURE",
            date: new Date(2026, 9, 25),
          },
          sentToIcon: true,
        },
      );
      vi.mocked(form.opportunity.latestIconCharge).mockReturnValue({
        chargeExternalId: "FECR002891",
        details: { status: "SUCCESS", date: new Date(2026, 10, 5) },
      });
      cleanup();
      render(
        <OpportunityFormProvider value={form}>
          <FormJurisdictionBlock
            jurisdiction="BLACK HAWK"
            charges={[charge("FECR002891")]}
            sentToIcon
          />
        </OpportunityFormProvider>,
      );

      expect(
        screen.getByText("Accepted by ICON Nov 5, 2026"),
      ).toBeInTheDocument();
      expect(screen.queryByText("Submission failed")).toBeNull();
    });

    it("never flags a submitted narrative as missing after Submit", () => {
      renderBlock(
        [charge("FECR002891")],
        { "narrative-BLACK HAWK": "" },
        {
          jurisdictionStatus: { status: "SUCCESS" },
          sentToIcon: true,
          submitAttempted: true,
        },
      );

      expect(screen.queryByText(/Narrative required/)).toBeNull();
      expect(screen.getByRole("textbox")).not.toHaveAttribute(
        "aria-invalid",
        "true",
      );
    });

    it("still shows an unknown status on a read-only block", () => {
      const form = renderBlock(
        [charge("FECR002891")],
        {},
        { jurisdictionStatus: { status: "UNKNOWN" }, sentToIcon: true },
      );

      expect(screen.getByText("Unknown status")).toBeInTheDocument();
      expect(form.opportunity.latestIconCharge).not.toHaveBeenCalled();
    });

    it("leaves the narrative editable and without the note in a draft block", () => {
      renderBlock([charge("FECR002891")]);

      expect(screen.getByRole("textbox")).not.toHaveAttribute("readonly");
      expect(
        screen.queryByText("Submitted as written. Not editable at this stage."),
      ).toBeNull();
    });
  });

  describe("in review", () => {
    const NOTE = "Submitted as written. Not editable at this stage.";
    const IN_REVIEW = {
      status: "SUPERVISOR_REVIEW",
      date: new Date(2026, 8, 1),
    } as const;
    const renderInReview = (
      formData: Record<string, string> = {
        "narrative-BLACK HAWK": "Paid restitution in full.",
      },
      options: Parameters<typeof renderBlock>[2] = {},
    ) =>
      renderBlock([charge("FECR002891")], formData, {
        jurisdictionStatus: IN_REVIEW,
        sentSubmission: {
          date: IN_REVIEW.date,
          officerDetails: { externalId: "OFFICER-001", name: "Jane Doe" },
        },
        ...options,
        opportunityOverrides: {
          hasChargesInSupervisorReview: true,
          ...options.opportunityOverrides,
        },
      });

    it("shows the narrative read-only with the submitted note, linked to the field", () => {
      renderInReview();

      const narrative = screen.getByRole("textbox");
      expect(narrative).toHaveAttribute("readonly");
      expect(screen.getByText(NOTE)).toBeInTheDocument();
      expect(narrative).toHaveAccessibleDescription(NOTE);
    });

    it("ignores typing", () => {
      const form = renderInReview();
      vi.useFakeTimers();

      fireEvent.change(screen.getByRole("textbox"), {
        target: { value: "Edited" },
      });
      act(() => vi.advanceTimersByTime(REACTIVE_INPUT_UPDATE_DELAY + 100));

      expect(form.updateDraftData).not.toHaveBeenCalled();
    });

    it("drops the required marker and never flags the narrative after Submit", () => {
      renderInReview({ "narrative-BLACK HAWK": "" }, { submitAttempted: true });

      expect(screen.queryByText("*Required")).toBeNull();
      expect(screen.queryByText(/Narrative required/)).toBeNull();
    });

    it("leaves out the failed-report warning when ICON's last answer was a failure", () => {
      renderInReview(undefined, {
        opportunityOverrides: {
          latestIconCharge: vi.fn().mockReturnValue({
            chargeExternalId: "FECR002891",
            details: { status: "FAILURE" },
          }),
        },
      });

      expect(screen.queryByText(/last report failed in ICON/)).toBeNull();
    });

    it("keeps the submitted note when another charge's status is unknown", () => {
      renderInReview(undefined, { jurisdictionStatus: { status: "UNKNOWN" } });

      expect(screen.getByText("Unknown status")).toBeInTheDocument();
      expect(screen.getByText(NOTE)).toBeInTheDocument();
    });

    it("still shows the jurisdiction's in-review status", () => {
      const form = renderInReview();

      expect(
        screen.getByText("Sent for supervisor review on Sep 1, 2026"),
      ).toBeInTheDocument();
      expect(form.opportunity.jurisdictionStatus).toHaveBeenCalledWith(
        "BLACK HAWK",
      );
    });

    it("names the supervisor of the officer who sent this block", () => {
      renderInReview(undefined, {
        supervisorNames: {
          "OFFICER-001": "Pat Reviewer",
          "OFFICER-002": "Sam Other",
        },
      });

      expect(
        screen.getByText("Sent to Pat Reviewer on Sep 1, 2026"),
      ).toHaveClass("fs-exclude");
    });

    describe("for a viewer who can approve", () => {
      const renderForApprover = (
        formData?: Record<string, string>,
        options: Parameters<typeof renderBlock>[2] = {},
      ) =>
        renderInReview(formData, {
          ...options,
          opportunityOverrides: {
            canApproveReport: true,
            ...options.opportunityOverrides,
          },
        });

      it("an approver can edit the narrative, saving it to the jurisdiction's draft field", () => {
        const form = renderForApprover();
        vi.useFakeTimers();

        const narrative = screen.getByRole("textbox");
        expect(narrative).not.toHaveAttribute("readonly");
        expect(screen.getByText("*Required")).toBeInTheDocument();
        expect(screen.queryByText(NOTE)).toBeNull();

        fireEvent.change(narrative, { target: { value: "Edited" } });
        act(() => vi.advanceTimersByTime(REACTIVE_INPUT_UPDATE_DELAY));

        expect(form.updateDraftData).toHaveBeenCalledWith(
          "narrative-BLACK HAWK",
          "Edited",
        );
      });

      it("an approver sees the narrative error after Approve with it empty", () => {
        renderForApprover(
          { "narrative-BLACK HAWK": "" },
          { submitAttempted: true },
        );

        expect(screen.getByRole("textbox")).toHaveAccessibleDescription(
          "Narrative required for BLACK HAWK",
        );
      });

      it("an approver doesn't see the failed-report warning when ICON's last answer was a failure", () => {
        renderForApprover(undefined, {
          opportunityOverrides: {
            latestIconCharge: vi.fn().mockReturnValue({
              chargeExternalId: "FECR002891",
              details: { status: "FAILURE" },
            }),
          },
        });

        expect(screen.queryByText(/last report failed in ICON/)).toBeNull();
      });

      it("a block sent to ICON stays read-only for an approver", () => {
        const form = renderForApprover(undefined, {
          sentToIcon: true,
          jurisdictionStatus: { status: "SUCCESS" },
        });
        vi.useFakeTimers();

        const narrative = screen.getByRole("textbox");
        expect(narrative).toHaveAttribute("readonly");
        expect(screen.queryByText("*Required")).toBeNull();
        fireEvent.change(narrative, { target: { value: "Edited" } });
        act(() => vi.advanceTimersByTime(REACTIVE_INPUT_UPDATE_DELAY + 100));

        expect(form.updateDraftData).not.toHaveBeenCalled();
      });
    });
  });

  describe("submission status", () => {
    const AUG_31 = new Date(2026, 7, 31);

    function renderWithStatus(status: UsIaEarlyDischargeStatusDetails) {
      renderBlock([charge("FECR002891")], {}, { jurisdictionStatus: status });
    }

    it("reads the status of its own jurisdiction", () => {
      const form = renderBlock([charge("FECR002891")]);

      expect(form.opportunity.jurisdictionStatus).toHaveBeenCalledWith(
        "BLACK HAWK",
      );
    });

    it.each([
      ["ELIGIBLE", palette.pine4],
      ["FAILURE", palette.signal.error],
      ["IN_PROGRESS", palette.signal.notification],
    ] as const)("colors the header dot for %s", (status, color) => {
      renderWithStatus({ status });

      const heading = screen.getByRole("heading", { level: 3 });
      expect(heading.previousElementSibling).toHaveStyle({
        backgroundColor: color,
      });
    });

    it("shows no status for an eligible jurisdiction", () => {
      renderWithStatus({ status: "ELIGIBLE" });

      expect(screen.queryByTestId("jurisdiction-status")).toBeNull();
    });

    it.each([
      [
        "SUPERVISOR_REVIEW",
        "Supervisor approval in progress",
        "Sent for supervisor review on Aug 31, 2026",
      ],
      [
        "REVISIONS_REQUESTED",
        "Revisions requested",
        "Sent back for revisions on Aug 31, 2026",
      ],
      [
        "IN_PROGRESS",
        "Submitted to ICON — pending",
        "Sent to ICON Aug 31, 2026",
      ],
      ["SUCCESS", "Submitted to ICON", "Accepted by ICON Aug 31, 2026"],
      ["FAILURE", "Submission failed", "Failed Aug 31, 2026"],
    ] as const)(
      "shows %s with its pill and dated line",
      (status, pill, line) => {
        renderWithStatus({ status, date: AUG_31 });

        const statusArea = screen.getByTestId("jurisdiction-status");
        expect(within(statusArea).getByText(pill)).toBeInTheDocument();
        expect(within(statusArea).getByText(line)).toBeInTheDocument();
      },
    );

    it("a failed block shows the ICON warning and error", () => {
      renderWithStatus({
        status: "FAILURE",
        date: AUG_31,
        errorMessage: "ATG: offender record locked",
      });

      expect(
        screen.getByText(
          "ICON didn't accept this report. Enter it in ICON by hand.",
        ),
      ).toBeInTheDocument();
      expect(
        screen.getByText("ATG: offender record locked"),
      ).toBeInTheDocument();
      expect(screen.getByText("ICON error:")).toBeInTheDocument();
    });

    it("keeps ICON's error out of FullStory and passes axe", async () => {
      renderWithStatus({
        status: "FAILURE",
        date: AUG_31,
        errorMessage: "ATG: offender record locked",
      });

      expect(
        screen.getByText("ATG: offender record locked").closest(".fs-exclude"),
      ).not.toBeNull();
      expect(await axe(document.body)).toHaveNoViolations();
    });

    it("a failure with no message leaves out the ICON error line", () => {
      renderWithStatus({ status: "FAILURE", date: AUG_31 });

      expect(
        screen.getByText(
          "ICON didn't accept this report. Enter it in ICON by hand.",
        ),
      ).toBeInTheDocument();
      expect(screen.queryByText("ICON error:")).toBeNull();
    });

    it("a sent-back block with no date leaves out the date", () => {
      renderWithStatus({ status: "REVISIONS_REQUESTED" });

      expect(screen.getByText("Sent back for revisions")).toBeInTheDocument();
    });

    it("a sent-back block names the sender in its status line", () => {
      renderWithStatus({
        status: "REVISIONS_REQUESTED",
        date: AUG_31,
        revisionsRequestedBy: "Jo Supervisor",
      });

      expect(
        within(screen.getByTestId("jurisdiction-status")).getByText(
          "Sent back by Jo Supervisor on Aug 31, 2026",
        ),
      ).toBeInTheDocument();
    });

    it("a sent-back block shows the supervisor's note under its status line", () => {
      renderWithStatus({
        status: "REVISIONS_REQUESTED",
        date: AUG_31,
        revisionsRequestedBy: "Jo Supervisor",
        revisionsRequestedNote: "Add restitution.",
      });

      const note = within(screen.getByTestId("jurisdiction-status")).getByText(
        /Add restitution\./,
      );
      expect(note.closest(".fs-exclude")).not.toBeNull();
    });

    it("a sent-back block's narrative is described by the supervisor's note", () => {
      renderWithStatus({
        status: "REVISIONS_REQUESTED",
        date: AUG_31,
        revisionsRequestedNote: "Add restitution.",
      });

      expect(screen.getByRole("textbox")).toHaveAccessibleDescription(
        expect.stringContaining("Add restitution."),
      );
    });

    it("keeps the line breaks in the supervisor's note", () => {
      renderWithStatus({
        status: "REVISIONS_REQUESTED",
        date: AUG_31,
        revisionsRequestedNote: "Add restitution.\nFix the TDD.",
      });

      expect(
        within(screen.getByTestId("jurisdiction-status")).getByText(
          /Add restitution\./,
        ),
      ).toHaveStyle({ whiteSpace: "pre-wrap" });
    });

    it("an unknown status shows Unknown status", () => {
      renderWithStatus({ status: "UNKNOWN" });

      expect(
        within(screen.getByTestId("jurisdiction-status")).getByText(
          "Unknown status",
        ),
      ).toBeInTheDocument();
    });

    it("status details don't print", () => {
      renderWithStatus({
        status: "FAILURE",
        date: AUG_31,
        errorMessage: "ATG: offender record locked",
      });

      expect(screen.getByTestId("jurisdiction-status")).toHaveStyleRule(
        "display",
        "none",
        { media: "print" },
      );
    });
  });

  it("labels a one-charge jurisdiction with the charge's meta line", () => {
    renderBlock([charge("FECR002891")]);

    expect(
      screen.getByText("BLACK HAWK · FECR002891 · Count 1"),
    ).toBeInTheDocument();
  });

  it("labels a several-charge jurisdiction with its charge count", () => {
    renderBlock([charge("FECR002891"), charge("FECR004417")]);

    expect(screen.getByText("BLACK HAWK · 2 charges")).toBeInTheDocument();
  });

  it("makes the header a heading, so screen readers can jump between blocks", () => {
    renderBlock([charge("FECR002891"), charge("FECR004417")]);

    expect(
      screen.getByRole("heading", { level: 3, name: "BLACK HAWK · 2 charges" }),
    ).toBeInTheDocument();
  });

  it("names its region after the header, so the narrative has context", () => {
    renderBlock([charge("FECR002891"), charge("FECR004417")]);

    const region = screen.getByRole("region", {
      name: "BLACK HAWK · 2 charges",
    });
    expect(within(region).getByRole("textbox")).toBeInTheDocument();
  });

  it("scrolls the charge table sideways instead of cutting off columns", () => {
    renderBlock([charge("FECR002891")]);

    const scroller = screen.getByRole("group", { name: "BLACK HAWK charges" });
    expect(within(scroller).getByRole("table")).toBeInTheDocument();
    expect(scroller).toHaveStyle({ overflowX: "auto" });
    expect(scroller).toHaveAttribute("tabindex", "0");
  });

  describe("TDD/SDD column", () => {
    function tddSddCell() {
      const headers = screen.getAllByRole("columnheader");
      const column = headers.findIndex((h) => h.textContent === "TDD/SDD");
      expect(column).not.toBe(-1);
      return screen.getAllByRole("cell")[column];
    }

    it("shows the charge's TDD when it has one", () => {
      renderBlock([
        { ...charge("FECR002891"), tdd: "2026-05-05", sdd: "2026-08-08" },
      ]);

      expect(tddSddCell()).toHaveTextContent("May 5, 2026");
    });

    it("falls back to the SDD when the TDD is empty", () => {
      renderBlock([{ ...charge("FECR002891"), sdd: "2026-08-08" }]);

      expect(tddSddCell()).toHaveTextContent("Aug 8, 2026");
    });

    it("shows a dash when both are empty", () => {
      renderBlock([charge("FECR002891")]);

      expect(tddSddCell()).toHaveTextContent("—");
    });
  });

  it("prints the narrative as plain text, so none of it is cut off", () => {
    renderBlock([charge("FECR002891")], {
      "narrative-BLACK HAWK": "Paid restitution in full.",
    });

    const printed = screen.getByText("Paid restitution in full.", {
      selector: "p",
    });
    expect(printed.parentElement).toHaveStyleRule("display", "none");
    expect(printed.parentElement).toHaveStyleRule("display", "block", {
      media: "print",
    });
    expect(printed.closest(".fs-exclude")).not.toBeNull();
    expect(
      screen.getByRole("textbox").closest(".CharacterCountTextField"),
    ).toHaveStyleRule("display", "none", { media: "print" });
  });

  it("lets a long charge table run onto the next printed page", () => {
    renderBlock([charge("FECR002891")]);

    const scroller = screen.getByRole("group", { name: "BLACK HAWK charges" });
    expect(scroller).toHaveStyleRule("overflow", "visible", { media: "print" });
    expect(
      screen.getByRole("region", { name: "BLACK HAWK · FECR002891 · Count 1" }),
    ).toHaveStyleRule("overflow", "visible", { media: "print" });
  });

  it("prints a dash for an empty narrative, like the other blank fields", () => {
    renderBlock([charge("FECR002891")]);

    expect(screen.getByText("—", { selector: "p" })).toBeInTheDocument();
  });

  it("leaves the status dot off the printout", () => {
    renderBlock([charge("FECR002891")]);

    expect(
      screen.getByRole("heading", { level: 3 }).previousElementSibling,
    ).toHaveStyleRule("display", "none", { media: "print" });
  });

  describe("officer signature", () => {
    const officerSignature = () => {
      const signature =
        screen.getByText("Officer").parentElement?.parentElement;
      if (!signature) throw new Error("Officer signature not found");
      return within(signature);
    };

    it("shows the current user in a draft block", () => {
      renderBlock(
        [charge("FECR002891")],
        {},
        {
          currentOfficerDetails: {
            externalId: "NOT-LISTED",
            name: "Some User",
          },
        },
      );

      expect(officerSignature().getByText("Some User")).toBeInTheDocument();
      expect(officerSignature().getByText("—")).toBeInTheDocument();
      expect(officerSignature().getByText("Auto-filled")).toBeInTheDocument();
    });

    const SAVED_OFFICER = {
      externalId: "OFFICER-002",
      name: "Sam Officer",
      title: "Parole Officer",
    };

    it("an in-review block shows the saved officer, not the viewer, without the badge", () => {
      const charges = [charge("FECR002891")];
      const form = renderBlock(
        charges,
        {},
        {
          jurisdictionStatus: { status: "SUPERVISOR_REVIEW" },
          sentSubmission: { date: new Date(), officerDetails: SAVED_OFFICER },
        },
      );

      expect(form.sentSubmission).toHaveBeenCalledWith(charges);
      expect(officerSignature().getByText("Sam Officer")).toBeInTheDocument();
      expect(
        officerSignature().getByText("Parole Officer"),
      ).toBeInTheDocument();
      expect(officerSignature().queryByText("Jane Doe")).toBeNull();
      expect(officerSignature().queryByText("Auto-filled")).toBeNull();
    });

    it("a read-only block shows its submission's officer", () => {
      renderBlock(
        [charge("FECR002891")],
        {},
        {
          sentToIcon: true,
          jurisdictionStatus: { status: "SUCCESS" },
          sentSubmission: { date: new Date(), officerDetails: SAVED_OFFICER },
        },
      );

      expect(officerSignature().getByText("Sam Officer")).toBeInTheDocument();
      expect(officerSignature().queryByText("Jane Doe")).toBeNull();
    });

    it("a sent block whose officer had no name or title shows —, not the viewer", () => {
      renderBlock(
        [charge("FECR002891")],
        {},
        {
          sentToIcon: true,
          jurisdictionStatus: { status: "SUCCESS" },
          sentSubmission: { date: new Date(), officerDetails: {} },
        },
      );

      expect(officerSignature().getAllByText("—")).toHaveLength(2);
      expect(officerSignature().queryByText("Jane Doe")).toBeNull();
      expect(officerSignature().queryByText("Auto-filled")).toBeNull();
    });

    it("hides the auto-filled badge when the officer name is blank", () => {
      renderBlock([charge("FECR002891")], {}, { currentOfficerDetails: {} });

      expect(officerSignature().queryByText("Auto-filled")).toBeNull();
      expect(officerSignature().getAllByText("—")).toHaveLength(2);
    });
  });

  describe("supervisor signature", () => {
    const supervisorSignature = () => {
      const signature =
        screen.getByText("Supervisor").parentElement?.parentElement;
      if (!signature) throw new Error("Supervisor signature not found");
      return within(signature);
    };

    it("an approved block shows the saved approver, without the badge", () => {
      const charges = [charge("FECR002891")];
      const form = renderBlock(
        charges,
        {},
        {
          sentToIcon: true,
          jurisdictionStatus: { status: "SUCCESS" },
          approval: {
            date: new Date(),
            supervisorDetails: {
              externalId: "SUPERVISOR1",
              name: "Jo Smith",
              title: "District Supervisor",
            },
          },
        },
      );

      expect(form.approval).toHaveBeenCalledWith(charges);
      expect(supervisorSignature().getByText("Jo Smith")).toBeInTheDocument();
      expect(
        supervisorSignature().getByText("District Supervisor"),
      ).toBeInTheDocument();
      expect(supervisorSignature().queryByText("Auto-filled")).toBeNull();
    });

    it("a block with no approval shows — for the supervisor, not the submitting officer", () => {
      renderBlock(
        [charge("FECR002891")],
        {},
        {
          jurisdictionStatus: { status: "SUPERVISOR_REVIEW" },
          sentSubmission: {
            date: new Date(),
            officerDetails: { name: "Sam Officer", title: "Parole Officer" },
          },
        },
      );

      expect(supervisorSignature().getAllByText("—")).toHaveLength(2);
    });

    describe("while the block is in review", () => {
      const charges = [charge("FECR002891")];
      const inReview = new Map([["BLACK HAWK", charges]]);

      it("a supervisor who can approve sees their own name and title, Auto-filled", () => {
        renderBlock(
          charges,
          {},
          {
            jurisdictionStatus: { status: "SUPERVISOR_REVIEW" },
            opportunityOverrides: {
              canApproveReport: true,
              chargesInReviewByJurisdiction: inReview,
            },
          },
        );

        expect(
          supervisorSignature().getByText("Pat Reviewer"),
        ).toBeInTheDocument();
        expect(
          supervisorSignature().getByText("District Supervisor"),
        ).toBeInTheDocument();
        expect(
          supervisorSignature().getByText("Auto-filled"),
        ).toBeInTheDocument();
      });

      it("a viewer who can't approve sees —", () => {
        renderBlock(
          charges,
          {},
          {
            jurisdictionStatus: { status: "SUPERVISOR_REVIEW" },
            opportunityOverrides: {
              canApproveReport: false,
              chargesInReviewByJurisdiction: inReview,
            },
          },
        );

        expect(supervisorSignature().queryByText("Pat Reviewer")).toBeNull();
        expect(supervisorSignature().getAllByText("—")).toHaveLength(2);
      });
    });

    it("a supervisor who can approve sees — on a block that isn't in review", () => {
      renderBlock(
        [charge("FECR002891")],
        {},
        {
          jurisdictionStatus: { status: "REVISIONS_REQUESTED" },
          opportunityOverrides: {
            canApproveReport: true,
            chargesInReviewByJurisdiction: new Map([
              ["POLK", [charge("AGCR018870")]],
            ]),
          },
        },
      );

      expect(supervisorSignature().queryByText("Pat Reviewer")).toBeNull();
      expect(supervisorSignature().getAllByText("—")).toHaveLength(2);
    });
  });

  it("leaves the Auto-filled badge off the printout", () => {
    renderBlock([charge("FECR002891")]);

    expect(screen.getByText("Auto-filled").parentElement).toHaveStyleRule(
      "display",
      "none",
      { media: "print" },
    );
  });

  it("has no detectable accessibility violations", async () => {
    renderBlock([charge("FECR002891"), charge("FECR004417")]);

    expect(await axe(document.body)).toHaveNoViolations();
  });

  it("excludes the narrative from session recordings", () => {
    renderBlock([charge("FECR002891")]);

    expect(screen.getByRole("textbox").closest(".fs-exclude")).not.toBeNull();
  });

  it("saves the narrative to a draft field named for the jurisdiction", () => {
    vi.useFakeTimers();
    const form = renderBlock([charge("FECR002891")]);

    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Paid restitution in full." },
    });
    act(() => {
      vi.advanceTimersByTime(REACTIVE_INPUT_UPDATE_DELAY);
    });

    expect(form.updateDraftData).toHaveBeenCalledWith(
      "narrative-BLACK HAWK",
      "Paid restitution in full.",
    );
  });

  it("shows a one-character narrative's count as valid, since only an empty one blocks Submit", () => {
    renderBlock([charge("FECR002891")], { "narrative-BLACK HAWK": "A" });

    expect(screen.getByText("1", { selector: "label span" })).toHaveStyle({
      color: palette.slate85,
    });
  });

  it("gives the narrative the id Submit uses to focus it", () => {
    renderBlock([charge("FECR002891")]);

    expect(screen.getByRole("textbox")).toHaveAttribute(
      "id",
      narrativeFieldId("BLACK HAWK"),
    );
  });

  describe("narrative error", () => {
    const ERROR = "Narrative required for BLACK HAWK";

    it("asks for the narrative once Submit is pressed with none written", () => {
      renderBlock([charge("FECR002891")], {}, { submitAttempted: true });

      expect(screen.getByRole("alert")).toHaveTextContent(ERROR);
      const narrative = screen.getByRole("textbox");
      expect(narrative).toHaveAttribute("aria-invalid", "true");
      expect(narrative).toHaveAccessibleDescription(ERROR);
    });

    it("counts a narrative of only spaces as missing", () => {
      renderBlock(
        [charge("FECR002891")],
        { "narrative-BLACK HAWK": "   " },
        { submitAttempted: true },
      );

      expect(screen.getByRole("alert")).toHaveTextContent(ERROR);
    });

    it("waits for Submit before asking", () => {
      renderBlock([charge("FECR002891")]);

      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(screen.getByRole("textbox")).not.toHaveAttribute(
        "aria-invalid",
        "true",
      );
    });

    it("clears as soon as the officer types, before the text is saved", () => {
      renderBlock([charge("FECR002891")], {}, { submitAttempted: true });

      fireEvent.change(screen.getByRole("textbox"), {
        target: { value: "P" },
      });

      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(screen.getByRole("textbox")).not.toHaveAttribute(
        "aria-invalid",
        "true",
      );
    });

    it("stays off the printed report", () => {
      renderBlock([charge("FECR002891")], {}, { submitAttempted: true });

      expect(screen.getByRole("alert")).toHaveStyleRule("display", "none", {
        media: "print",
      });
    });

    it("has no detectable accessibility violations while shown", async () => {
      renderBlock([charge("FECR002891")], {}, { submitAttempted: true });

      expect(await axe(document.body)).toHaveNoViolations();
    });
  });

  describe("missing officer ID error", () => {
    const ERROR =
      "Your account is missing an officer ID, so this report can't be submitted. Email feedback@recidiviz.org and we'll fix it.";
    const WRITTEN = { "narrative-BLACK HAWK": "Paid restitution in full." };
    const NO_ID = { name: "Some User" };

    it("shows once Submit is pressed by a user with no officer ID", () => {
      renderBlock([charge("FECR002891")], WRITTEN, {
        submitAttempted: true,
        currentOfficerDetails: NO_ID,
      });

      expect(screen.getByRole("alert")).toHaveTextContent(ERROR);
    });

    it("links to the feedback address", () => {
      renderBlock([charge("FECR002891")], WRITTEN, {
        submitAttempted: true,
        currentOfficerDetails: NO_ID,
      });

      expect(
        screen.getByRole("link", { name: "feedback@recidiviz.org" }),
      ).toHaveAttribute("href", "mailto:feedback@recidiviz.org");
    });

    it("waits for Submit before showing", () => {
      renderBlock([charge("FECR002891")], WRITTEN, {
        currentOfficerDetails: NO_ID,
      });

      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("isn't shown to a user with an officer ID", () => {
      renderBlock([charge("FECR002891")], WRITTEN, { submitAttempted: true });

      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("isn't shown on a sent block, which is signed by whoever sent it", () => {
      renderBlock([charge("FECR002891")], WRITTEN, {
        submitAttempted: true,
        currentOfficerDetails: NO_ID,
        jurisdictionStatus: { status: "SUPERVISOR_REVIEW" },
        sentSubmission: { date: new Date(), officerDetails: {} },
      });

      expect(screen.queryByText(/missing an officer ID/)).toBeNull();
    });

    it("has the id Submit uses to focus it, and can take focus", () => {
      renderBlock([charge("FECR002891")], WRITTEN, {
        submitAttempted: true,
        currentOfficerDetails: NO_ID,
      });

      const target = document.getElementById(officerIdErrorId("BLACK HAWK"));
      expect(target).toHaveTextContent(ERROR);
      expect(target).toHaveAttribute("tabindex", "-1");
    });

    it("stays off the printed report", () => {
      renderBlock([charge("FECR002891")], WRITTEN, {
        submitAttempted: true,
        currentOfficerDetails: NO_ID,
      });

      expect(
        document.getElementById(officerIdErrorId("BLACK HAWK")),
      ).toHaveStyleRule("display", "none", { media: "print" });
    });

    it("has no detectable accessibility violations while shown", async () => {
      renderBlock([charge("FECR002891")], WRITTEN, {
        submitAttempted: true,
        currentOfficerDetails: NO_ID,
      });

      expect(await axe(document.body)).toHaveNoViolations();
    });
  });
});
