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
import { useEffect, useState } from "react";
import styled from "styled-components";

import { Loading } from "~design-system";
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

const TITLE_ID = "us-ia-ed-approve-and-submit-title";

const SendingSection = styled(ModalSection)`
  align-items: center;
  text-align: center;
`;

function failureMessage(jurisdictions: string[]) {
  const names = new Intl.ListFormat("en-US").format(jurisdictions);
  const notSent =
    jurisdictions.length === 1
      ? `The discharge order for ${names} wasn't sent.`
      : `The discharge orders for ${names} weren't sent.`;
  return (
    <>
      {notSent} Try again, or contact{" "}
      <a href="mailto:feedback@recidiviz.org">feedback@recidiviz.org</a> if this
      keeps happening.
    </>
  );
}

type ApproveAndSubmitModalProps = {
  isOpen: boolean;
  onClose: () => void;
  form: UsIaEarlyDischargeForm;
};

export const ApproveAndSubmitModal = observer(function ApproveAndSubmitModal({
  isOpen,
  onClose,
  form,
}: ApproveAndSubmitModalProps) {
  const { opportunity } = form;
  const { person } = opportunity;
  const [isSending, setIsSending] = useState(false);
  const [failedJurisdictions, setFailedJurisdictions] = useState<string[]>([]);
  const shown = opportunity.chargesInReviewByJurisdiction;
  // A jurisdiction the backend couldn't queue is marked FAILURE and leaves
  // review, and its block says to enter it by hand. Only the rest can be
  // retried here.
  const retryable = failedJurisdictions.filter((jurisdiction) =>
    shown.has(jurisdiction),
  );
  const nothingToRetry =
    failedJurisdictions.length > 0 && retryable.length === 0;

  // The FAILURE status can arrive after the response, so this watches for it
  // rather than checking once.
  useEffect(() => {
    if (nothingToRetry) {
      setFailedJurisdictions([]);
      onClose();
    }
  }, [nothingToRetry, onClose]);

  const handleClose = () => {
    setFailedJurisdictions([]);
    onClose();
  };

  const approve = async () => {
    setIsSending(true);
    setFailedJurisdictions([]);
    try {
      const failedToSend = await opportunity.approveAndSubmitToIcon();
      if (failedToSend.length === 0) onClose();
      else setFailedJurisdictions(failedToSend);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <StyledModal
      isOpen={isOpen}
      onRequestClose={handleClose}
      shouldCloseOnEsc={!isSending}
      shouldCloseOnOverlayClick={!isSending}
      aria={{ labelledby: TITLE_ID }}
    >
      {isSending ? (
        <SendingSection role="status">
          <div aria-hidden>
            <Loading showMessage={false} />
          </div>
          <ModalTitle id={TITLE_ID}>Submitting to ICON...</ModalTitle>
          <ModalText>Do not refresh the page.</ModalText>
        </SendingSection>
      ) : (
        <>
          <ModalSection>
            <ModalTitle id={TITLE_ID}>Approve and submit to ICON</ModalTitle>
            <ModalText>
              This will submit {pluralize(shown.size, "discharge order")} to
              ICON
              {shown.size > 1 && " — one per county —"} for{" "}
              <span className="fs-exclude">
                {formatNameFirstLast(person.fullName)} (DOC ID{" "}
                {person.displayId})
              </span>
              .
            </ModalText>
            <JurisdictionChargeList chargesByJurisdiction={shown} />
            <ModalText>This can't be undone.</ModalText>
            {retryable.length > 0 && (
              <ErrorMessage>{failureMessage(retryable)}</ErrorMessage>
            )}
          </ModalSection>
          <ModalFooter>
            <CancelButton onClick={handleClose}>Cancel</CancelButton>
            <SendButton onClick={approve}>Approve and submit</SendButton>
          </ModalFooter>
        </>
      )}
    </StyledModal>
  );
});
