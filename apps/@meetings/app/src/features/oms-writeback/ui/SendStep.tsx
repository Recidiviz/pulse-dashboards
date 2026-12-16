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

import { format } from "date-fns";
import { Platform, Pressable, View } from "react-native";
import LockClosedIcon from "react-native-heroicons/outline/LockClosedIcon";

import type { MeetingDetails } from "~@meetings/app/entities/meeting";
import { Button } from "~@meetings/app/shared/ui/Button";
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogHeader,
} from "~@meetings/app/shared/ui/FormDialog";
import { Typography } from "~@meetings/app/shared/ui/Typography";

import { formatContactSubtitle } from "../lib/formatContactSubtitle";
import { getMissingFields } from "../lib/getMissingFields";
import { getSendState } from "../lib/getSendState";
import type { OmsFormValues, OmsWritebackStateConfig } from "../model/types";

type SendStepProps = {
  meetingDetails: MeetingDetails;
  personName: string;
  note: string;
  config: OmsWritebackStateConfig;
  values: OmsFormValues;
  onValuesChange: (values: OmsFormValues) => void;
  sending: boolean;
  error: string | null;
  /** "Step 2 of 2", when the dialog opened with a note that isn't reviewed. */
  stepLabel?: string;
  onSend: () => void;
  onEditNote: () => void;
  onClose: () => void;
};

const isWeb = Platform.OS === "web";

export function SendStep({
  meetingDetails,
  personName,
  note,
  config,
  values,
  onValuesChange,
  sending,
  error,
  stepLabel,
  onSend,
  onEditNote,
  onClose,
}: SendStepProps) {
  const { omsName, Form } = config;
  const { hint, canSend } = getSendState({
    note,
    noteCharacterLimit: config.noteCharacterLimit,
    omsName,
    missingFields: getMissingFields(config.schema, values),
  });
  const { approvedAt } = meetingDetails.approvals.caseNote;

  return (
    <>
      <FormDialogHeader
        eyebrow={stepLabel}
        title={`Send note to ${omsName}`}
        subtitle={formatContactSubtitle({
          personName,
          startTime: meetingDetails.startTime,
          endTime: meetingDetails.endTime,
          durationMs: meetingDetails.durationMs,
        })}
        onClose={isWeb || sending ? undefined : onClose}
      />
      <FormDialogBody error={error}>
        <View className="z-10">
          <Form values={values} onChange={onValuesChange} disabled={sending} />
        </View>
        <View className="gap-2 border-t border-subtle pt-5">
          <Typography variant="body-s-medium">Case note</Typography>
          <View className="rounded-lg bg-secondary p-3">
            <Typography variant="body-s-regular">{note}</Typography>
          </View>
          <View className="flex-row items-center justify-between gap-3">
            <Typography variant="caption-s-regular">
              {approvedAt
                ? `Reviewed by you on ${format(approvedAt, "MMM d, yyyy")}`
                : "Reviewed by you"}
            </Typography>
            <Pressable onPress={onEditNote} disabled={sending}>
              <Typography
                variant="caption-s-medium"
                className="!text-brand underline"
              >
                Edit note
              </Typography>
            </Pressable>
          </View>
        </View>
        <View className="flex-row items-start gap-2.5 rounded-lg border border-subtle p-3">
          <LockClosedIcon className="mt-0.5 size-4 stroke-tertiary" />
          <Typography variant="caption-s-regular" className="flex-1">
            This note will be locked in Meetings once it's written to {omsName}.
          </Typography>
        </View>
      </FormDialogBody>
      <FormDialogFooter hint={hint}>
        {isWeb && (
          <Button variant="secondary" onPress={onClose} disabled={sending}>
            Cancel
          </Button>
        )}
        <Button
          variant="primary"
          onPress={onSend}
          disabled={!canSend}
          loading={sending}
        >
          Send to {omsName}
        </Button>
      </FormDialogFooter>
    </>
  );
}
