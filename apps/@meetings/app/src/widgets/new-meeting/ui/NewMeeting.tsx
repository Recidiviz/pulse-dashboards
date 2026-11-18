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

import { ReactNode, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MeetingTypeTag } from "~@meetings/app/entities/meeting-type";
import { useFeedbackLauncherBottomOffset } from "~@meetings/app/features/intercom";
import {
  MeetingControlsMobile,
  useActiveMeetingStore,
} from "~@meetings/app/features/recording";
import { useAnalytics } from "~@meetings/app/shared/analytics";
import { Person } from "~@meetings/app/shared/api";
import { Typography } from "~@meetings/app/shared/ui/Typography";

import { MeetingCaseNoteSummary } from "./MeetingCaseNoteSummary";
import { NotepadCard } from "./NotepadCard";
import { NotepadSheet } from "./NotepadSheet";

type Props = {
  person: Person;
  navigateToPersonProfile: () => void;
  header: (props: { onGoBack: () => void }) => ReactNode;
};

export const NewMeeting = ({
  person,
  navigateToPersonProfile,
  header,
}: Props) => {
  const insets = useSafeAreaInsets();
  const [controlsHeight, setControlsHeight] = useState(0);
  const [isNotepadOpen, setIsNotepadOpen] = useState(false);
  useFeedbackLauncherBottomOffset(controlsHeight);

  const {
    meetingId,
    meetingType,
    meetingTypeCategory,
    note,
    setNote,
    controlsDisabled,
  } = useActiveMeetingStore();
  const { track } = useAnalytics();

  const handleNotepadConfirm = (nextNote: string) => {
    if (meetingId) {
      track("meeting_notepad_updated", {
        meetingId,
        personId: person.personId.toString(),
        source: "mobile_sheet",
        noteLength: nextNote.length,
      });
    }
    setNote(nextNote);
  };

  if (controlsDisabled) {
    return (
      <View className="flex-1 flex-row items-center justify-center bg-primary">
        <ActivityIndicator size="small" color="text-primary" />
        <Typography className="p-4 text-lg font-medium text-primary">
          Meeting ending...
        </Typography>
      </View>
    );
  }

  return (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
      <View className="flex-1 bg-secondary" style={{ marginTop: -insets.top }}>
        {header({ onGoBack: navigateToPersonProfile })}
        <View className="rounded-b-3xl bg-primary">
          <View className="flex flex-col gap-1 p-4 md:px-0 md:pt-0">
            <Typography variant="body-m-regular">
              {person.fullName.toUpperCase()}
            </Typography>
            <View className="flex flex-row items-center justify-between">
              <Typography className="font-libre-baskerville text-3xl font-semibold text-primary">
                New Meeting
              </Typography>
              <MeetingTypeTag
                type={meetingType}
                typeCategory={meetingTypeCategory}
              />
            </View>
            <Typography variant="body-m-regular" className="text-secondary">
              ID: {person.displayPersonExternalId} • {person.primaryMetadata}
            </Typography>
          </View>
        </View>
        <View className="flex-1 gap-4 bg-secondary px-4 pt-4">
          <NotepadCard
            note={note ?? ""}
            onPress={() => setIsNotepadOpen(true)}
          />
          <NotepadSheet
            note={note ?? ""}
            onConfirm={handleNotepadConfirm}
            visible={isNotepadOpen}
            onClose={() => setIsNotepadOpen(false)}
          />
          <MeetingCaseNoteSummary person={person} />
        </View>
        <MeetingControlsMobile onHeightChange={setControlsHeight} />
      </View>
    </TouchableWithoutFeedback>
  );
};
