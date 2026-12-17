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
import styled from "styled-components";

import { CharacterCountTextField } from "../../../../components/CharacterCountTextField/CharacterCountTextField";
import { UsIaEarlyDischargeForm } from "../../../../WorkflowsStore/Opportunity/Forms/UsIaEarlyDischargeForm";
import { DEFAULT_MAX_CHAR_LENGTH } from "../../../constants";
import {
  CancelButton,
  ModalFooter,
  ModalSection,
  ModalTitle,
  SendButton,
  StyledModal,
} from "../../ModalStyles";
import { ErrorMessage } from "./ErrorMessage";
import {
  JurisdictionChargeList,
  ModalText,
  RetryOrContact,
} from "./ReportModalParts";

const TITLE_ID = "us-ia-ed-request-revisions-title";
const NOTE_FIELD_ID = "us-ia-ed-revisions-note";
const NOTE_ERROR_ID = `${NOTE_FIELD_ID}-error`;

// The modal section is a flex column that doesn't stretch its children.
const NoteField = styled(CharacterCountTextField).attrs({
  className: "fs-exclude",
})`
  align-self: stretch;
`;

type RequestRevisionsModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onSent: () => void;
  form: UsIaEarlyDischargeForm;
};

export const RequestRevisionsModal = observer(function RequestRevisionsModal({
  isOpen,
  onClose,
  onSent,
  form,
}: RequestRevisionsModalProps) {
  const [note, setNote] = useState("");
  const [showNoteError, setShowNoteError] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const sent = useRef(false);
  const { opportunity } = form;
  const { chargesInReviewByJurisdiction } = opportunity;
  const officerName = form.sentSubmission(
    [...chargesInReviewByJurisdiction.values()].flat(),
  )?.officerDetails.name;

  // Reset on open rather than on close, because a write still running when the
  // modal closes sets its result afterward.
  useEffect(() => {
    if (isOpen) {
      setNote("");
      setShowNoteError(false);
      setFailed(false);
      sent.current = false;
    }
  }, [isOpen]);

  // Runs once the modal has finished closing, because the modal hands focus
  // back to the menu as it closes and would undo any focus moved before then.
  const handleAfterClose = () => {
    if (sent.current) onSent();
  };

  const updateNote = (text: string) => {
    setNote(text);
    setShowNoteError(false);
  };

  const send = async () => {
    if (!note.trim()) {
      setShowNoteError(true);
      document.getElementById(NOTE_FIELD_ID)?.focus();
      return;
    }
    setIsSending(true);
    setFailed(false);
    try {
      await opportunity.requestRevisions(note);
      sent.current = true;
      onClose();
    } catch (e) {
      Sentry.captureException(e);
      setFailed(true);
    } finally {
      setIsSending(false);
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
        <ModalTitle id={TITLE_ID}>Request revisions</ModalTitle>
        <ModalText>
          Sends the report back to{" "}
          {officerName ? (
            <span className="fs-exclude">{officerName}</span>
          ) : (
            "the officer"
          )}
          .
        </ModalText>
        <JurisdictionChargeList
          chargesByJurisdiction={chargesInReviewByJurisdiction}
        />
        <NoteField
          id={NOTE_FIELD_ID}
          label="Note to the officer"
          placeholder="Say what to change."
          value={note}
          onChange={updateNote}
          minLength={1}
          maxLength={DEFAULT_MAX_CHAR_LENGTH}
          showRequired
          showCountBottomRight
          ariaInvalid={showNoteError}
          ariaDescribedBy={showNoteError ? NOTE_ERROR_ID : undefined}
        />
        {showNoteError && (
          <ErrorMessage id={NOTE_ERROR_ID}>
            Add a note so the officer knows what to change.
          </ErrorMessage>
        )}
        {failed && (
          <RetryOrContact>The report wasn't sent back.</RetryOrContact>
        )}
      </ModalSection>
      <ModalFooter>
        <CancelButton onClick={onClose}>Cancel</CancelButton>
        <SendButton disabled={isSending} onClick={send}>
          Send back to officer
        </SendButton>
      </ModalFooter>
    </StyledModal>
  );
});
