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

import { TouchableOpacity, View } from "react-native";
import XIcon from "react-native-heroicons/outline/XIcon";

import { MeetingTypeTag } from "~@meetings/app/entities/meeting-type";

import MaximizeSvg from "../../../shared/assets/icons/arrows-poin-outting-in.svg";
import PauseSvg from "../../../shared/assets/icons/pause.svg";
import PlaySvg from "../../../shared/assets/icons/play.svg";
import StopSvg from "../../../shared/assets/icons/stop.svg";
import { formatDurationNumeric } from "../../../shared/lib/format";
import { Button } from "../../../shared/ui/Button";
import { FloatingCard } from "../../../shared/ui/FloatingCard";
import LinearProgressBar from "../../../shared/ui/LinearProgressBar";
import { RecordingIndicator } from "../../../shared/ui/RecordingIndicator";
import { Typography } from "../../../shared/ui/Typography";
import {
  useActiveMeetingStore,
  useAudioRecording,
  useTrackRecordingEvent,
} from "../model";

const PauseIcon = () => <PauseSvg className="size-6 fill-primary" />;
const PlayIcon = () => <PlaySvg className="size-4 fill-on-brand" />;
const StopIcon = () => <StopSvg className="size-6 fill-on-brand" />;
const DiscardIcon = () => <XIcon className="size-5 stroke-secondary" />;

export function MeetingMinimizedModal() {
  const {
    meetingType,
    meetingTypeCategory,
    person,
    setIsMinimized,
    setShowEndModal,
    setShowDiscardModal,
    controlsDisabled,
  } = useActiveMeetingStore();

  const {
    durationMs,
    pauseRecording,
    resumeRecording,
    state: recorderState,
    durationReached,
  } = useAudioRecording();
  const trackRecordingEvent = useTrackRecordingEvent();

  const onExpand = () => {
    trackRecordingEvent("meeting_modal_expanded");
    setIsMinimized(false);
  };

  const onEnd = () => {
    pauseRecording();
    setShowEndModal(true);
  };

  const onDiscard = () => {
    pauseRecording();
    setShowDiscardModal(true);
  };

  if (!person) return null;

  return (
    <FloatingCard position="bottom-right" className="h-[158px] w-[360px]">
      <View className="grow">
        <View className="mb-1 w-full flex-row justify-between">
          <Typography className="flex flex-row items-center gap-2 text-lg font-medium text-primary">
            {person.fullName}{" "}
            <MeetingTypeTag
              type={meetingType}
              typeCategory={meetingTypeCategory}
            />
          </Typography>
          <TouchableOpacity
            className="relative -right-1 -top-1"
            onPress={onExpand}
          >
            <MaximizeSvg className="size-5 text-secondary" />
          </TouchableOpacity>
        </View>
        <View className="flex-row items-center gap-2">
          <RecordingIndicator isRecording={recorderState === "recording"} />
          <Typography className="font-medium text-primary">
            {recorderState === "recording" ? "Recording in progress" : "Paused"}
          </Typography>
          <Typography className="font-semibold text-tertiary">
            {formatDurationNumeric(durationMs)}
          </Typography>
        </View>
        <View className="mt-auto w-full flex-row justify-around">
          {recorderState === "recording" ? (
            <Button
              variant="secondary"
              className="w-[130px]"
              size="md"
              icon={{ icon: PauseIcon }}
              onPress={() => pauseRecording({ source: "minimized_modal" })}
              disabled={controlsDisabled}
            >
              Pause
            </Button>
          ) : (
            <Button
              variant="primary"
              className="w-[130px]"
              size="md"
              icon={{ icon: PlayIcon }}
              onPress={() => resumeRecording({ source: "minimized_modal" })}
              disabled={controlsDisabled || durationReached}
            >
              Resume
            </Button>
          )}
          <Button
            variant="destructive"
            className="w-[130px]"
            size="md"
            icon={{ icon: StopIcon }}
            onPress={onEnd}
            disabled={controlsDisabled}
          >
            Stop
          </Button>
          <Button
            variant="secondary"
            shape="circle"
            size="md"
            icon={{ icon: DiscardIcon }}
            className="size-12"
            onPress={onDiscard}
            disabled={controlsDisabled}
          />
        </View>
      </View>
      <View className="mt-2 h-1">
        {controlsDisabled && recorderState === "idle" && <LinearProgressBar />}
      </View>
    </FloatingCard>
  );
}
