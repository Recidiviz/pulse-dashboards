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

import * as Sentry from "@sentry/react";
import { observer } from "mobx-react-lite";
import { useEffect, useRef, useState } from "react";

import { pluralize } from "~utils";

import { formatNameFirstLast } from "../../../../utils";
import { UsIaEarlyDischargeForm } from "../../../../WorkflowsStore/Opportunity/Forms/UsIaEarlyDischargeForm";
import {
  CancelButton,
  ModalFooter,
  ModalSection,
  ModalTitle,
  SendButton,
  StyledModal,
} from "../../ModalStyles";
import { ErrorMessage } from "./ErrorMessage";
import { JurisdictionChargeList, ModalText } from "./ReportModalParts";

const TITLE_ID = "us-ia-ed-submit-for-approval-title";

type SubmitForApprovalModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onSubmitted: () => void;
  form: UsIaEarlyDischargeForm;
};

export const SubmitForApprovalModal = observer(function SubmitForApprovalModal({
  isOpen,
  onClose,
  onSubmitted,
  form,
}: SubmitForApprovalModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [failed, setFailed] = useState(false);
  const submitted = useRef(false);
  const { opportunity, selectedChargesByJurisdiction, selectedChargeCount } =
    form;
  const { person } = opportunity;
  const supervisorName = form.supervisorName(
    form.currentOfficerDetails.externalId,
  );

  // Reset on open rather than on close, because a write still running when the
  // modal closes sets its result afterward.
  useEffect(() => {
    if (isOpen) {
      setFailed(false);
      submitted.current = false;
    }
  }, [isOpen]);

  // Runs once the modal has finished closing, because the modal hands focus
  // back to the Submit button as it closes and would undo any focus moved
  // before then.
  const handleAfterClose = () => {
    if (submitted.current) onSubmitted();
  };

  const submit = async () => {
    setIsSubmitting(true);
    setFailed(false);
    try {
      await opportunity.submitForSupervisorReview(
        [...selectedChargesByJurisdiction.values()]
          .flat()
          .map((charge) => charge.chargeExternalId),
        form.currentOfficerDetails,
      );
      submitted.current = true;
      onClose();
    } catch (e) {
      Sentry.captureException(e);
      setFailed(true);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <StyledModal
      isOpen={isOpen}
      onRequestClose={onClose}
      onAfterClose={handleAfterClose}
      aria={{ labelledby: TITLE_ID }}
    >
      <ModalSection>
        <ModalTitle id={TITLE_ID}>Submit for supervisor approval</ModalTitle>
        <ModalText className="fs-exclude">
          {formatNameFirstLast(person.fullName)} · DOC ID {person.displayId}
        </ModalText>
        <ModalText>
          {pluralize(selectedChargeCount, "charge")} across{" "}
          {pluralize(selectedChargesByJurisdiction.size, "jurisdiction")}. This
          goes to{" "}
          {supervisorName ? (
            <span className="fs-exclude">{supervisorName}</span>
          ) : (
            "your supervisor"
          )}{" "}
          for review.
        </ModalText>
        <JurisdictionChargeList
          chargesByJurisdiction={selectedChargesByJurisdiction}
        />
        <ModalText>
          They will submit them to ICON once approved. You can still see the
          request while it is with them.
        </ModalText>
        {failed && (
          <ErrorMessage>
            The report wasn't submitted. Try again, or contact{" "}
            <a href="mailto:feedback@recidiviz.org">feedback@recidiviz.org</a>{" "}
            if this keeps happening.
          </ErrorMessage>
        )}
      </ModalSection>
      <ModalFooter>
        <CancelButton onClick={onClose}>Cancel</CancelButton>
        <SendButton disabled={isSubmitting} onClick={submit}>
          Submit for approval
        </SendButton>
      </ModalFooter>
    </StyledModal>
  );
});
