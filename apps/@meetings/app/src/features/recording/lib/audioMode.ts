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

import * as Sentry from "@sentry/react-native";
import { setAudioModeAsync } from "expo-audio";
import { Platform } from "react-native";

import { requestNotificationPermissions } from "./notifications";

export const configureAudioMode = async (): Promise<{
  allowsBackgroundRecording: boolean;
}> => {
  const notificationStatus = await requestNotificationPermissions();
  const allowsBackgroundRecording =
    Platform.OS !== "android" || notificationStatus === "granted";

  // expo-audio only plays sounds now, but it shares the iOS audio session with
  // the recorder, so its sounds must not switch the session out of recording.
  await setAudioModeAsync({
    playsInSilentMode: true,
    allowsRecording: true,
    shouldPlayInBackground: true,
  });

  if (!allowsBackgroundRecording) {
    Sentry.logger.warn("recording.background.unavailable", {
      reason: "POST_NOTIFICATIONS permission not granted",
      notificationStatus,
    });
  }

  return { allowsBackgroundRecording };
};
