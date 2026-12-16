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

import clsx from "clsx";
import { useState } from "react";
import { Platform, View } from "react-native";

import {
  canMarkReviewed,
  type MeetingDetails,
  useApproveSection,
} from "~@meetings/app/entities/meeting";
import { useAnalytics } from "~@meetings/app/shared/analytics";
import { Button } from "~@meetings/app/shared/ui/Button";
import { CheckboxField } from "~@meetings/app/shared/ui/CheckboxField";
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogHeader,
} from "~@meetings/app/shared/ui/FormDialog";
import { TextInput } from "~@meetings/app/shared/ui/TextInput";
import { Typography } from "~@meetings/app/shared/ui/Typography";

import { getReviewState, type ReviewMode } from "../lib/getReviewState";
import { noteOverLimit } from "../lib/noteOverLimit";
import type { OmsWritebackStateConfig } from "../model/types";
import type { CaseNoteDraft } from "../model/useCaseNoteDraft";

type ReviewStepProps = {
  meetingDetails: MeetingDetails;
  caseNote: CaseNoteDraft;
  config: Pick<OmsWritebackStateConfig, "omsName" | "noteCharacterLimit">;
  mode: ReviewMode;
  /** "Step 1 of 2", when the dialog opened with a note that isn't reviewed. */
  stepLabel?: string;
  onContinue: () => void;
  onClose: () => void;
};

const isWeb = Platform.OS === "web";

const formatCount = (count: number) => count.toLocaleString("en-US");

function getErrorMessage({
  hasSaveError,
  hasApproveError,
}: {
  hasSaveError: boolean;
  hasApproveError: boolean;
}): string | null {
  if (hasSaveError) {
    return "Couldn't save your changes. Check your connection and try again.";
  }
  if (hasApproveError) {
    return "Couldn't mark the note reviewed. Try again.";
  }
  return null;
}

export function ReviewStep({
  meetingDetails,
  caseNote,
  config: { omsName, noteCharacterLimit },
  mode,
  stepLabel,
  onContinue,
  onClose,
}: ReviewStepProps) {
  const { track } = useAnalytics();
  const meetingId = meetingDetails.id;
  const approveSection = useApproveSection(meetingId);
  const [isChecked, setIsChecked] = useState(false);

  const isEdited =
    canMarkReviewed(meetingDetails, "caseNote") || caseNote.isChanged;
  const { hint, canContinue } = getReviewState({
    mode,
    note: caseNote.draft,
    noteCharacterLimit,
    omsName,
    isEdited,
    isChecked: isChecked && isEdited,
  });
  const isBusy = caseNote.isSaving || approveSection.isPending;
  const isOverLimit = noteOverLimit(caseNote.draft, noteCharacterLimit) > 0;

  const error = getErrorMessage({
    hasSaveError: caseNote.hasSaveError,
    hasApproveError: approveSection.isError,
  });

  const handleContinue = async () => {
    if (!canContinue || isBusy) return;
    if (!(await caseNote.save())) return;

    if (mode === "edit") {
      onContinue();
      return;
    }
    approveSection.setApproval("caseNote", "APPROVED", {
      onSuccess: () => {
        track("section_approved", {
          meetingId,
          section: "caseNote",
          source: "oms_writeback",
        });
        onContinue();
      },
    });
  };

  return (
    <>
      <FormDialogHeader
        eyebrow={stepLabel}
        title={mode === "review" ? "Review the note" : "Edit the note"}
        onClose={isWeb || isBusy ? undefined : onClose}
      />
      <FormDialogBody error={error}>
        <Typography variant="body-s-regular">
          {mode === "review"
            ? `Check the AI draft against what happened in the meeting and fix anything that's off. You'll add the ${omsName} contact details next.`
            : "Fix anything that's off before you send it."}
        </Typography>
        <View className="gap-1.5">
          <Typography variant="body-s-medium">Case note</Typography>
          <TextInput
            variant="outlined"
            containerClassName="!p-0 overflow-hidden"
            className="min-h-[240px] p-6 text-base leading-6 tracking-[-0.32px] text-primary outline-none"
            value={caseNote.draft}
            onChangeText={caseNote.setDraft}
            editable={!isBusy}
            textAlignVertical="top"
            multiline
          />
          <Typography
            variant="caption-s-regular"
            className={clsx("self-end", isOverLimit && "!text-attention")}
          >
            {formatCount(caseNote.draft.length)} /{" "}
            {formatCount(noteCharacterLimit)}
          </Typography>
        </View>
        {mode === "review" && (
          <CheckboxField
            checked={isChecked && isEdited}
            onCheckedChange={setIsChecked}
            disabled={!isEdited || isBusy}
            label={
              <>
                I've reviewed the{" "}
                <Typography variant="body-s-medium">Draft Case Note</Typography>{" "}
                for accuracy and it's ready to be written into {omsName}.
              </>
            }
            description={
              <>
                <Typography variant="caption-s-regular">
                  Once it's written to {omsName}, you won't be able to change
                  the note in Meetings.
                </Typography>
                {!isEdited && (
                  <Typography variant="caption-s-regular">
                    Make at least one edit to enable review and {omsName}{" "}
                    transfer
                  </Typography>
                )}
              </>
            }
          />
        )}
      </FormDialogBody>
      <FormDialogFooter hint={hint ?? undefined}>
        {isWeb && (
          <Button variant="secondary" onPress={onClose} disabled={isBusy}>
            Close
          </Button>
        )}
        <Button
          variant="primary"
          onPress={handleContinue}
          disabled={!canContinue}
          loading={isBusy}
        >
          {mode === "review" ? "Mark reviewed and continue" : "Continue"}
        </Button>
      </FormDialogFooter>
    </>
  );
}
