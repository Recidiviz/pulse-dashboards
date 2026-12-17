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

import { observer } from "mobx-react-lite";
import { useState } from "react";

import { Opportunity } from "../../../../WorkflowsStore";
import { UsIaEarlyDischargeOpportunity } from "../../../../WorkflowsStore/Opportunity/UsIa";
import {
  FormContainer,
  SubmitButton,
  SubmitButtonText,
} from "../../FormContainer";
import { ApproveAndSubmitModal } from "./ApproveAndSubmitModal";
import { FormChargesStep } from "./FormChargesStep";
import { FormOrderStep } from "./FormOrderStep";
import { RequestRevisionsModal } from "./RequestRevisionsModal";
import { SubmitForApprovalModal } from "./SubmitForApprovalModal";
import {
  CHARGES_STEP_ID,
  FORM_HEADING_ID,
  narrativeFieldId,
  officerIdErrorId,
} from "./utils";

export const FormUsIaEarlyDischargeV2 = observer(
  function FormUsIaEarlyDischargeV2({
    opportunity,
  }: {
    opportunity: Opportunity;
  }) {
    const [showSubmitModal, setShowSubmitModal] = useState(false);
    const [showApproveModal, setShowApproveModal] = useState(false);
    const [showRevisionsModal, setShowRevisionsModal] = useState(false);
    const [emptySelectionAction, setEmptySelectionAction] = useState<
      "submit" | "print"
    >();
    const [submitAttempted, setSubmitAttempted] = useState(false);

    if (!(opportunity instanceof UsIaEarlyDischargeOpportunity)) {
      return null;
    }

    const { form } = opportunity;
    const heading =
      opportunity.person.supervisionType === "PAROLE"
        ? "Early Discharge from Parole"
        : "Early Discharge from Probation";

    // Submit and Print stay enabled so officers aren't left stuck on a
    // disabled button. With nothing to submit or print, Step 1 says what's
    // missing. Print prints whatever Step 2 shows, submitted blocks included.
    // Focus then moves to the first problem, which scrolls it into view in
    // case its error is off screen, and lets a screen reader read the error.
    const showEmptySelection = (action: "submit" | "print") => {
      setEmptySelectionAction(action);
      document
        .querySelector<HTMLInputElement>(
          `#${CHARGES_STEP_ID} input[type="checkbox"]`,
        )
        ?.focus();
    };
    const handleSubmitClick = async () => {
      if (!form) return;
      setSubmitAttempted(true);
      // A narrative typed in the last moment hasn't been saved yet, and
      // would read as empty.
      await form.flushPendingInputs();
      const [firstMissingNarrative] = form.jurisdictionsMissingNarrative;
      if (form.selectedChargeCount === 0) {
        showEmptySelection("submit");
      } else if (firstMissingNarrative) {
        document
          .getElementById(narrativeFieldId(firstMissingNarrative))
          ?.focus();
      } else if (!form.currentOfficerDetails.externalId) {
        const [firstJurisdiction] = form.selectedChargesByJurisdiction.keys();
        document.getElementById(officerIdErrorId(firstJurisdiction))?.focus();
      } else {
        setShowSubmitModal(true);
      }
    };
    const handleApproveClick = async () => {
      if (!form) return;
      setSubmitAttempted(true);
      await form.flushPendingInputs();
      const [firstMissingNarrative] =
        form.jurisdictionsInReviewMissingNarrative;
      if (firstMissingNarrative) {
        document
          .getElementById(narrativeFieldId(firstMissingNarrative))
          ?.focus();
      } else {
        setShowApproveModal(true);
      }
    };
    // The button that opened the modal is gone once the report is sent, so
    // without this, focus would fall to the page body.
    const focusHeading = () =>
      document.getElementById(FORM_HEADING_ID)?.focus();
    const handlePrintClick = () => {
      if (form?.hasJurisdictionBlocks) window.print();
      else showEmptySelection("print");
    };
    // Submit hides when it has nothing to do: the report is with the
    // supervisor, or every charge has already gone to ICON.
    const submitButton = form &&
      !opportunity.hasChargesInSupervisorReview &&
      form.hasSendableCharges && (
        <SubmitButton onClick={handleSubmitClick}>
          <SubmitButtonText>Submit for supervisor approval</SubmitButtonText>
        </SubmitButton>
      );
    const approveButton = form && opportunity.canApproveReport && (
      <SubmitButton onClick={handleApproveClick}>
        <SubmitButtonText>Approve and submit to ICON</SubmitButtonText>
      </SubmitButton>
    );

    return (
      <FormContainer
        heading={heading}
        headingId={FORM_HEADING_ID}
        agencyName="IDOC"
        opportunity={opportunity}
        hideDownloadButton
        downloadButtonLabel=""
        onClickDownload={async () => undefined}
        additionalHeaderButtons={submitButton || approveButton}
        menuActions={[
          ...(form && opportunity.canApproveReport
            ? [
                {
                  label: "Request revisions",
                  onClick: () => setShowRevisionsModal(true),
                },
              ]
            : []),
          { label: "Print", onClick: handlePrintClick },
        ]}
        printable
      >
        <FormChargesStep emptySelectionAction={emptySelectionAction} />
        <FormOrderStep submitAttempted={submitAttempted} />
        {form && (
          <SubmitForApprovalModal
            isOpen={showSubmitModal}
            onClose={() => setShowSubmitModal(false)}
            onSubmitted={focusHeading}
            form={form}
          />
        )}
        {form && (
          <ApproveAndSubmitModal
            isOpen={showApproveModal}
            onClose={() => setShowApproveModal(false)}
            onSendFinished={focusHeading}
            form={form}
          />
        )}
        {form && (
          <RequestRevisionsModal
            isOpen={showRevisionsModal}
            onClose={() => setShowRevisionsModal(false)}
            onSent={focusHeading}
            form={form}
          />
        )}
      </FormContainer>
    );
  },
);
