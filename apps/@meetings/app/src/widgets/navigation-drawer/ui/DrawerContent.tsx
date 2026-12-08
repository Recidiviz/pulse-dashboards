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

import {
  DrawerContentComponentProps,
  DrawerContentScrollView,
} from "@react-navigation/drawer";
import React, { useState } from "react";
import { ImageBackground, TouchableOpacity, View } from "react-native";
import XIcon from "react-native-heroicons/outline/XIcon";
import UsersIcon from "react-native-heroicons/solid/UsersIcon";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAdminNavigationStore } from "~@meetings/app/admin/navigation";
import { useStateSelection } from "~@meetings/app/entities/state-code";
import { useUserContext } from "~@meetings/app/entities/user";
import {
  ImpersonationModal,
  useIsImpersonating,
} from "~@meetings/app/features/impersonation";
import { useAnalytics } from "~@meetings/app/shared/analytics";
import BgAvatarImage from "~@meetings/app/shared/assets/images/bg-avatar.png";
import { getInitials } from "~@meetings/app/shared/lib/format";
import { usePlatform } from "~@meetings/app/shared/lib/platform";
import { Typography } from "~@meetings/app/shared/ui/Typography";

import MobileMenuItem from "./MobileMenuItem";
import MobileMenuTextItem from "./MobileMenuTextItem";

export const DrawerContent = (props: DrawerContentComponentProps) => {
  const insets = useSafeAreaInsets();
  const { navigation } = props;
  const { canSelectStateCode, currentStateName } = useStateSelection();
  const [showImpersonationModal, setShowImpersonationModal] = useState(false);
  const { isWeb } = usePlatform();
  const { track } = useAnalytics();
  const isImpersonating = useIsImpersonating();
  const lastAdminScreen = useAdminNavigationStore((s) => s.lastScreen);
  const {
    name,
    email,
    hasSupervisionAccess,
    hasFacilitiesAccess,
    onLogout,
    isRecidivizUser,
  } = useUserContext();

  return (
    <DrawerContentScrollView
      {...props}
      contentContainerStyle={{
        flex: 1,
        paddingBottom: 0,
        paddingStart: 0,
        paddingEnd: 0,
      }}
    >
      <View className="flex-row items-center justify-between bg-primary px-4 pb-4">
        <TouchableOpacity onPress={() => navigation.closeDrawer()}>
          <XIcon className="stroke-tertiary" />
        </TouchableOpacity>
        <Typography className="text-lg font-semibold leading-[22px] text-primary">
          Navigation
        </Typography>
        <View />
      </View>
      <View className="w-full px-2">
        <View className="m-[15px] h-[78px] w-full flex-row items-center self-center rounded-[15px] bg-brand-light-secondary p-4">
          <ImageBackground
            source={BgAvatarImage}
            className="mr-3 size-12 items-center justify-center overflow-hidden rounded-full"
          >
            <Typography className="text-on-brand">
              {name ? getInitials(name) : "SS"}
            </Typography>
          </ImageBackground>
          <View>
            <Typography variant="button-l">
              {name ?? "User name not found"}
            </Typography>
            <Typography variant="body-s-regular">
              {email ?? "User email not found"}
            </Typography>
          </View>
        </View>
      </View>
      <View className="flex-1 px-4">
        {hasSupervisionAccess && (
          <MobileMenuItem
            icon={UsersIcon}
            title="Clients"
            screen="ClientsRoot"
            onPress={navigation.closeDrawer}
          />
        )}
        {hasFacilitiesAccess && (
          <MobileMenuItem
            icon={UsersIcon}
            title="Residents"
            screen="ResidentsRoot"
            onPress={navigation.closeDrawer}
          />
        )}
      </View>
      <View
        className="flex flex-col gap-1.5 bg-screen px-4"
        style={{ paddingBottom: insets.bottom || 16, paddingTop: 16 }}
      >
        {canSelectStateCode && (
          <>
            <MobileMenuTextItem
              title="Settings"
              onPress={() => navigation.navigate("StateSelection")}
            />
            {currentStateName && (
              <Typography variant="caption-s-regular" className="px-4">
                Current state: {currentStateName}
              </Typography>
            )}
            <MobileMenuTextItem
              title="Set Up"
              onPress={() => navigation.navigate("Onboarding")}
            />
          </>
        )}
        <MobileMenuTextItem
          title="Microphone Test"
          onPress={() => navigation.navigate("MicrophoneTest")}
        />
        {/* Web only: the admin screens are not registered on native. They are
            also hidden while impersonating, since admin actions always run as
            the Recidiviz user. */}
        {isRecidivizUser && isWeb && !isImpersonating && (
          <MobileMenuTextItem
            title="Admin"
            onPress={() => navigation.navigate(lastAdminScreen)}
          />
        )}
        {isRecidivizUser && (
          <MobileMenuTextItem
            title="Impersonate User"
            onPress={() => setShowImpersonationModal(true)}
          />
        )}
        <MobileMenuTextItem
          title="Log Out"
          onPress={() => {
            track("logged_out", { source: "navigation_drawer" });
            onLogout();
          }}
          color="danger"
        />
        <ImpersonationModal
          visible={showImpersonationModal}
          onClose={() => setShowImpersonationModal(false)}
        />
      </View>
    </DrawerContentScrollView>
  );
};
