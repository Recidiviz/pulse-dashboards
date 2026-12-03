// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2025 Recidiviz, Inc.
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

import React, { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  View,
} from "react-native";
import { useAuth0 } from "react-native-auth0";
import { SafeAreaView } from "react-native-safe-area-context";

import LogoSvg from "~@meetings/app/shared/assets/icons/logo.svg";
import { env } from "~@meetings/app/shared/config";
import {
  isAccessDeniedError,
  useSignOutStore,
} from "~@meetings/app/shared/lib/auth";
import { useSetDocumentTitle } from "~@meetings/app/shared/lib/platform";
import { Button } from "~@meetings/app/shared/ui/Button";
import { Typography } from "~@meetings/app/shared/ui/Typography";
import { NoAccessError } from "~@meetings/app/widgets/no-access";

import { LearnMoreModal, LearnMoreSheet } from "./ui/LearnMore";

export function LoginScreen({ onSkipAuth }: { onSkipAuth?: () => void }) {
  const { authorize, error, clearCredentials } = useAuth0();
  const endSignOut = useSignOutStore((state) => state.endSignOut);
  const [learnMoreModalVisible, setLearnMoreModalVisible] = useState(false);
  const [learnMoreSheetVisible, setLearnMoreSheetVisible] = useState(false);
  const [accessDeniedMessage, setAccessDeniedMessage] = useState<
    string | undefined
  >(undefined);

  useSetDocumentTitle(
    accessDeniedMessage !== undefined
      ? "Access Denied - Recidiviz Meetings"
      : "Login - Recidiviz Meetings",
  );

  // On web, `authorize()` triggers a full-page redirect and its promise never
  // settles in this JS context - the Action's access_denied error surfaces
  // here instead, once the app reloads after the redirect back.
  useEffect(
    function surfaceAuth0AccessErrorOnWeb() {
      if (error && isAccessDeniedError(error)) {
        setAccessDeniedMessage(error.message);
      }
    },
    [error],
  );

  // On native, `authorize()` resolves/rejects in the same JS context, so this
  // catch handles the access_denied case there.
  const handleContinue = async () => {
    // The user is signed out on this screen, so any earlier sign-out is over.
    // Ending it before sign-in lets the new session drain the offline queue.
    endSignOut();
    try {
      await authorize({
        audience: env.EXPO_PUBLIC_AUTH0_AUDIENCE,
        scope: "openid profile email offline_access",
      });
    } catch (caught) {
      if (isAccessDeniedError(caught)) {
        setAccessDeniedMessage(
          caught instanceof Error ? caught.message : undefined,
        );
      }
    }
  };

  const handleSkipAuth = () => {
    // Skipping sign-in starts a session too, so it also ends any sign-out.
    endSignOut();
    if (onSkipAuth) {
      onSkipAuth();
    }
  };

  const openSheet = () => {
    switch (Platform.OS) {
      case "web":
        setLearnMoreModalVisible(true);
        break;
      case "ios":
      case "android":
        setLearnMoreSheetVisible(true);
        break;
    }
  };

  if (accessDeniedMessage !== undefined) {
    return (
      <SafeAreaView className="flex-1 bg-gray-50" edges={["top"]}>
        <NoAccessError
          errorMessage={accessDeniedMessage}
          nextActionButtonLabel="Back to Sign In"
          nextAction={() => {
            setAccessDeniedMessage(undefined);
            clearCredentials();
          }}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1 items-center justify-center px-2"
      >
        <View className="w-full max-w-[500px] items-center rounded-3xl bg-white py-12">
          <LogoSvg className="size-60" />
          <Typography variant="heading-1" className="mb-8 text-center">
            Sign In to Recidiviz
          </Typography>

          <Button
            variant="primary"
            className="mb-3 w-80 self-center"
            size="lg"
            onPress={handleContinue}
          >
            Continue
          </Button>

          {/* Skip Auth Link for Local Mode */}
          {env.EXPO_PUBLIC_LOCAL_MODE && (
            <TouchableOpacity onPress={handleSkipAuth} className="mt-4">
              <Typography
                variant="body-s-medium"
                className="text-center !text-blue-600"
              >
                Skip Authentication (Local Mode)
              </Typography>
            </TouchableOpacity>
          )}
        </View>
      </KeyboardAvoidingView>
      {/* Footer: restricted notice */}
      <View className="mb-6 flex-row items-center justify-center">
        <Typography variant="body-s-regular" className="!text-gray-400">
          Restricted to authorized users
        </Typography>
        <Button onPress={openSheet} variant="ghost">
          Learn more
        </Button>
      </View>
      <LearnMoreModal
        visible={learnMoreModalVisible}
        onClose={() => setLearnMoreModalVisible(false)}
      />
      <LearnMoreSheet
        visible={learnMoreSheetVisible}
        onClose={() => setLearnMoreSheetVisible(false)}
      />
    </SafeAreaView>
  );
}
