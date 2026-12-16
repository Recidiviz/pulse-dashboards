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
import React from "react";
import { View } from "react-native";

import {
  useActiveMeetingStore,
  useAudioRecording,
  useRecordingControls,
} from "~@meetings/app/features/recording";
import { Person } from "~@meetings/app/shared/api";
import PauseSvg from "~@meetings/app/shared/assets/icons/pause.svg";
import PlaySvg from "~@meetings/app/shared/assets/icons/play.svg";
import StopSvg from "~@meetings/app/shared/assets/icons/stop.svg";
import { Button } from "~@meetings/app/shared/ui/Button";
import LinearProgressBar from "~@meetings/app/shared/ui/LinearProgressBar";
import { RecordingIndicator } from "~@meetings/app/shared/ui/RecordingIndicator";
import { Typography } from "~@meetings/app/shared/ui/Typography";

type MeetingInProgressBarProps = {
  recordingState: string;
  startTime: Date;
  endTime: Date | null;
  person: Person;
  meetingId: string;
  className?: string;
};

const PlayIcon = () => <PlaySvg className="!size-4 fill-on-brand" />;
const PauseIcon = () => <PauseSvg className="!size-4 fill-tertiary" />;
const StopIcon = () => <StopSvg className="size-4 fill-on-brand" />;

const formatDuration = (diffMs: number) => {
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((diffMs % (1000 * 60)) / 1000);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(
    2,
    "0",
  )}:${String(seconds).padStart(2, "0")}`;
};

const MeetingInProgressBar = ({
  className = "",
}: MeetingInProgressBarProps) => {
  const { setShowEndModal, isClosing } = useActiveMeetingStore();
  const {
    durationMs,
    pauseRecording,
    resumeRecording,
    state: recorderState,
  } = useAudioRecording();
  const { statusMessage, showResume, resumeDisabled } = useRecordingControls();

  const onEndPress = () => {
    pauseRecording();
    setShowEndModal(true);
  };

  return (
    <View
      className={clsx(
        "flex-row items-center justify-between overflow-hidden rounded-xl bg-secondary px-3 py-2",
        className,
      )}
    >
      <View className="flex flex-row items-center gap-1">
        <RecordingIndicator isRecording={recorderState === "recording"} />
        <Typography variant="body-s-medium" className="leading-4">
          {isClosing ? "Saving..." : statusMessage}
        </Typography>
        {!isClosing && (
          <Typography variant="body-s-regular" className="leading-4">
            {formatDuration(durationMs)}
          </Typography>
        )}
      </View>
      <View className="flex-row items-center space-x-2">
        <Button
          variant={showResume ? "primary" : "tertiary"}
          icon={{ icon: showResume ? PlayIcon : PauseIcon }}
          onPress={() =>
            (showResume ? resumeRecording : pauseRecording)({
              source: "in_progress_bar",
            })
          }
          disabled={showResume ? resumeDisabled : isClosing}
        >
          {showResume ? "Resume" : "Pause"}
        </Button>

        <Button
          variant="destructive"
          shape="circle"
          className="ml-2"
          icon={{ icon: StopIcon }}
          onPress={onEndPress}
          disabled={isClosing}
        />
      </View>
      {isClosing && (
        <View className="absolute inset-x-0 bottom-0 h-1">
          <LinearProgressBar />
        </View>
      )}
    </View>
  );
};

export default MeetingInProgressBar;
