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

import { useState } from "react";

import type { MeetingDetails } from "~@meetings/app/entities/meeting";
import type { Person } from "~@meetings/app/shared/api";
import { FormDialog } from "~@meetings/app/shared/ui/FormDialog";

import type { OmsFormValues, OmsWritebackStateConfig } from "../model/types";
import { useCaseNoteDraft } from "../model/useCaseNoteDraft";
import { ReviewStep } from "./ReviewStep";
import { SendStep } from "./SendStep";

// TODO(MM-786): add the "success" phase
type Phase = "review" | "form";

type WriteNoteFlowProps = {
  visible: boolean;
  meetingDetails: MeetingDetails;
  person: Person;
  config: OmsWritebackStateConfig;
  onClose: () => void;
  onDismissed?: () => void;
};

export function WriteNoteFlow({
  visible,
  meetingDetails,
  person,
  config,
  onClose,
  onDismissed,
}: WriteNoteFlowProps) {
  const caseNote = useCaseNoteDraft({
    meetingId: meetingDetails.id,
    personId: person.personId.toString(),
    savedNote: meetingDetails.caseNote ?? "",
  });
  // Kept here rather than read from meetingDetails, which lags behind the
  // approval until getDetails refetches
  const [isReviewed, setIsReviewed] = useState(
    meetingDetails.approvals.caseNote.isApproved,
  );
  const [phase, setPhase] = useState<Phase>(isReviewed ? "form" : "review");
  // Steps are numbered only when the dialog opened on a note that isn't reviewed
  const [isTwoStep] = useState(!isReviewed);
  const [values, setValues] = useState<OmsFormValues>(config.defaultValues);

  const handleClose = () => {
    caseNote.saveInBackground();
    onClose();
  };

  return (
    <FormDialog
      visible={visible}
      onClose={handleClose}
      onDismissed={onDismissed}
      dismissible={!caseNote.isSaving}
    >
      {phase === "review" ? (
        <ReviewStep
          meetingDetails={meetingDetails}
          caseNote={caseNote}
          config={config}
          mode={isReviewed ? "edit" : "review"}
          stepLabel={isTwoStep ? "Step 1 of 2 · Review" : undefined}
          onContinue={() => {
            setIsReviewed(true);
            setPhase("form");
          }}
          onClose={handleClose}
        />
      ) : (
        <SendStep
          meetingDetails={meetingDetails}
          personName={person.fullName}
          note={caseNote.draft}
          config={config}
          values={values}
          onValuesChange={setValues}
          // TODO(MM-786): send with useOmsWrite and the case triage client
          sending={false}
          error={null}
          stepLabel={
            isTwoStep ? `Step 2 of 2 · ${config.omsName} details` : undefined
          }
          onSend={() => undefined}
          onEditNote={() => setPhase("review")}
          onClose={handleClose}
        />
      )}
    </FormDialog>
  );
}
