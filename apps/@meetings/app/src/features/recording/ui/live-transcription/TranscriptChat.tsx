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
import { useRef } from "react";
import { ScrollView, type ScrollViewInstance, View } from "react-native";

import { Typography } from "~@meetings/app/shared/ui/Typography";

import {
  LiveTranscriptionStatus,
  TranscriptTurn,
} from "../../model/live-transcription/types";

const STATUS_LABELS: Record<LiveTranscriptionStatus, string> = {
  idle: "Off",
  connecting: "Connecting…",
  listening: "Listening",
  error: "Unavailable",
};

const STATUS_DOT_CLASSES: Record<LiveTranscriptionStatus, string> = {
  idle: "bg-tertiary",
  connecting: "bg-warning",
  listening: "bg-success",
  error: "bg-attention",
};

type TranscriptChatProps = {
  turns: TranscriptTurn[];
  status: LiveTranscriptionStatus;
  className?: string;
};

export function TranscriptChat({
  turns,
  status,
  className,
}: TranscriptChatProps) {
  const scrollRef = useRef<ScrollViewInstance>(null);

  const getEmptyMessage = () => {
    if (status === "listening") return "Listening… start talking.";
    if (status === "connecting") return "Getting ready…";
    return "Start a test recording and what you say will show up here.";
  };

  return (
    <View
      className={clsx("gap-3 rounded-[20px] bg-secondary p-4", className)}
      testID="transcript-chat"
    >
      <View className="flex-row items-center justify-between">
        <Typography variant="body-s-medium">Live transcript</Typography>
        <View className="flex-row items-center gap-1.5">
          <View
            className={clsx("size-2 rounded-full", STATUS_DOT_CLASSES[status])}
          />
          <Typography variant="caption-s-regular">
            {STATUS_LABELS[status]}
          </Typography>
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        className="h-[220px]"
        contentContainerClassName="gap-2"
        onContentSizeChange={() =>
          scrollRef.current?.scrollToEnd({ animated: true })
        }
      >
        {turns.length === 0 ? (
          <Typography variant="body-s-regular" className="py-2">
            {getEmptyMessage()}
          </Typography>
        ) : (
          turns.map((turn) => (
            <View
              key={turn.id}
              className="max-w-[90%] self-start rounded-2xl rounded-bl-sm bg-primary px-3 py-2"
            >
              <Typography
                variant="body-m-regular"
                className={clsx(!turn.isFinal && "!text-secondary")}
              >
                {turn.text || "…"}
              </Typography>
            </View>
          ))
        )}
      </ScrollView>

      {status === "error" && (
        <Typography variant="caption-s-regular" className="!text-attention">
          Live transcription isn't working right now. You can still play back
          your test recording.
        </Typography>
      )}
    </View>
  );
}
