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

import { SafeAreaProvider } from "react-native-safe-area-context";

import { AudioUpload } from "~@meetings/app/features/audio-upload";
import {
  FeedbackLauncher,
  useIntercom,
} from "~@meetings/app/features/intercom";
import {
  ReconnectStatus,
  useOfflineQueueDrainer,
} from "~@meetings/app/features/offline-sync";
import {
  MeetingModal,
  RecordingProvider,
} from "~@meetings/app/features/recording";
import { useAnalytics } from "~@meetings/app/shared/analytics";
import useIsOnline from "~@meetings/app/shared/lib/useIsOnline";

import DrawerNavigator from "./navigation/DrawerNavigator";

export function AuthenticatedContent() {
  const { isOnline } = useIsOnline();
  const { drain: forceDrain, isDraining } = useOfflineQueueDrainer({
    isOnline,
  });
  const { openMessenger } = useIntercom();
  const { track } = useAnalytics();

  const handleSyncRetry = () => {
    track("offline_sync_retry_clicked");
    forceDrain();
  };

  const handleOpenFeedback = () => {
    track("feedback_launcher_opened");
    openMessenger();
  };

  return (
    <RecordingProvider>
      <SafeAreaProvider>
        <DrawerNavigator />
        <MeetingModal />
        <AudioUpload />
        <ReconnectStatus onRetry={handleSyncRetry} isVisible={isDraining} />
        <FeedbackLauncher onPress={handleOpenFeedback} />
      </SafeAreaProvider>
    </RecordingProvider>
  );
}
