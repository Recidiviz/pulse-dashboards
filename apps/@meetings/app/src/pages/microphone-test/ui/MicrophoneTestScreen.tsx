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

import { useIsFocused } from "@react-navigation/native";
import { useEffect, useEffectEvent, useState } from "react";
import { Platform, ScrollView, View } from "react-native";
import MicrophoneIcon from "react-native-heroicons/solid/MicrophoneIcon";
import StopIcon from "react-native-heroicons/solid/StopIcon";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { feedbackLauncherScrollProps } from "~@meetings/app/features/intercom";
import {
  MIC_ERROR_MESSAGES,
  MicErrorType,
  MicIndicator,
  MicStatus,
  TranscriptChat,
  useActiveMeetingStore,
  useAudioRecording,
} from "~@meetings/app/features/recording";
import { formatDurationNumeric } from "~@meetings/app/shared/lib/format";
import { useSetDocumentTitle } from "~@meetings/app/shared/lib/platform";
import AudioPlayer from "~@meetings/app/shared/ui/AudioPlayer";
import { Button } from "~@meetings/app/shared/ui/Button";
import { ErrorBanner } from "~@meetings/app/shared/ui/ErrorBanner";
import { Typography } from "~@meetings/app/shared/ui/Typography";
import { Header } from "~@meetings/app/widgets/header";

// Long enough to say a few sentences, short enough that a forgotten test
// doesn't keep the mic and live transcription running.
const MAX_TEST_MS = 2 * 60 * 1000;

function releasePlaybackUrl(url: string | null) {
  // Web recordings play from in-memory blob URLs; native ones are files that
  // the recorder's discard deletes.
  if (url && Platform.OS === "web") URL.revokeObjectURL(url);
}

export const MicrophoneTestScreen = () => {
  const insets = useSafeAreaInsets();
  useSetDocumentTitle("Microphone Test - Recidiviz Meetings");
  const {
    state,
    audioLevel,
    durationMs,
    transcript,
    tryStartRecording,
    finalizeRecording,
    discardRecording,
  } = useAudioRecording();
  const { meetingId: activeMeetingId } = useActiveMeetingStore();
  const [playbackUrl, setPlaybackUrl] = useState<string | null>(null);
  const [errorType, setErrorType] = useState<MicErrorType | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  // The recorder is shared with meetings, so this page only ever stops or
  // discards a recording it started itself.
  const [ownsRecording, setOwnsRecording] = useState(false);

  const isRecording = ownsRecording && state === "recording";
  const reachedTestLimit = isRecording && durationMs >= MAX_TEST_MS;

  const discardTest = async () => {
    releasePlaybackUrl(playbackUrl);
    setPlaybackUrl(null);

    if (!ownsRecording) {
      return;
    }

    setOwnsRecording(false);
    await discardRecording().catch(() => undefined);
  };

  const startTest = async () => {
    setErrorType(null);
    setIsStarting(true);
    try {
      await discardTest();
      // Set first so a recording that starts is never left unowned.
      setOwnsRecording(true);
      const micError = await tryStartRecording({ liveTranscription: true });
      if (micError) {
        setOwnsRecording(false);
        setErrorType(micError);
      }
    } finally {
      setIsStarting(false);
    }
  };

  const stopTest = async () => {
    if (!ownsRecording) return;
    setOwnsRecording(false);
    // The provider already reports a failed finalize.
    const url = await finalizeRecording().catch(() => null);
    setPlaybackUrl(url);
  };

  const onLeave = useEffectEvent(() => void discardTest());
  const onReachedTestLimit = useEffectEvent(() => void stopTest());

  // Drawer screens stay mounted after the user navigates away, so release the
  // mic and the test recording on blur as well as on unmount.
  const isFocused = useIsFocused();
  useEffect(() => {
    if (!isFocused) return;
    return () => onLeave();
  }, [isFocused]);

  useEffect(() => {
    if (reachedTestLimit) onReachedTestLimit();
  }, [reachedTestLimit]);

  const getMicStatus = (): MicStatus => {
    if (errorType) return "error";
    return isRecording && audioLevel > 0 ? "speaking" : "silent";
  };

  const getRecorderMessage = () => {
    if (activeMeetingId) {
      return "Finish your current meeting before testing your microphone.";
    }
    if (isRecording) {
      return `Recording ${formatDurationNumeric(durationMs)}. Say a few sentences in your normal voice.`;
    }
    if (playbackUrl) {
      return "Play it back to check that your voice sounds clear.";
    }
    return "Record a few sentences, then play them back.";
  };

  return (
    <SafeAreaView
      className="flex-1"
      style={{ marginTop: -insets.top, marginBottom: insets.bottom }}
      edges={["top"]}
    >
      <Header />
      <ScrollView
        {...feedbackLauncherScrollProps}
        className="flex-1 px-4 py-6 md:px-10"
      >
        <View className="mx-auto w-full max-w-4xl gap-6 pb-10">
          <View className="gap-2">
            <Typography variant="heading-2">Microphone Test</Typography>
            <Typography variant="body-m-regular" className="!text-secondary">
              Make sure your microphone picks up your voice before your next
              meeting.
            </Typography>
          </View>

          <View className="flex-col gap-5 md:flex-row">
            <View className="flex-1 gap-4 rounded-[20px] bg-primary p-5 shadow-sm">
              <Typography variant="heading-5">Record a test</Typography>
              <View className="h-[160px] items-center justify-center rounded-[20px] bg-secondary">
                <MicIndicator
                  variant="large"
                  status={getMicStatus()}
                  level={isRecording ? audioLevel : 0}
                />
              </View>
              <Typography variant="body-s-regular">
                {getRecorderMessage()}
              </Typography>

              {errorType && (
                <ErrorBanner
                  title={MIC_ERROR_MESSAGES[errorType].title}
                  message={MIC_ERROR_MESSAGES[errorType].message}
                />
              )}

              {isRecording ? (
                <Button
                  variant="destructive"
                  icon={{ icon: StopIcon }}
                  onPress={stopTest}
                >
                  Stop recording
                </Button>
              ) : (
                <Button
                  variant="primary"
                  icon={{ icon: MicrophoneIcon }}
                  loading={isStarting}
                  disabled={!!activeMeetingId || state !== "idle"}
                  onPress={startTest}
                >
                  {playbackUrl ? "Record again" : "Start test recording"}
                </Button>
              )}

              {playbackUrl && !isRecording && (
                <AudioPlayer key={playbackUrl} url={playbackUrl} />
              )}
            </View>

            <View className="flex-1 gap-4 rounded-[20px] bg-primary p-5 shadow-sm">
              <View className="gap-1">
                <Typography variant="heading-5">
                  Check the live transcript
                </Typography>
                <Typography variant="body-s-regular">
                  While you record, your words appear below. If they match what
                  you said, your mic is ready for meetings.
                </Typography>
              </View>
              <TranscriptChat
                turns={ownsRecording || playbackUrl ? transcript.turns : []}
                status={ownsRecording ? transcript.status : "idle"}
              />
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};
