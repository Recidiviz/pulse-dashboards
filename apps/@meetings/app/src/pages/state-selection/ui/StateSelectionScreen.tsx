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

import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  TouchableOpacity,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { useAgencyConfigs } from "~@meetings/app/entities/agency-config";
import {
  StateCode,
  useStateSelection,
} from "~@meetings/app/entities/state-code";
import { feedbackLauncherScrollProps } from "~@meetings/app/features/intercom";
import { useAnalytics } from "~@meetings/app/shared/analytics";
import { theme } from "~@meetings/app/shared/config";
import { RootStackParamList } from "~@meetings/app/shared/config";
import { useSetDocumentTitle } from "~@meetings/app/shared/lib/platform";
import { Typography } from "~@meetings/app/shared/ui/Typography";
import { Header } from "~@meetings/app/widgets/header";

type StateSelectionNavProp = NativeStackNavigationProp<RootStackParamList>;

export const StateSelectionScreen = () => {
  const insets = useSafeAreaInsets();
  useSetDocumentTitle("State Selection - Recidiviz Meetings");
  const navigation = useNavigation<StateSelectionNavProp>();
  const { stateCode, setSelectedStateCode, canSelectStateCode } =
    useStateSelection();
  const [isSaving, setIsSaving] = useState(false);
  const { agencyConfigs } = useAgencyConfigs();
  const { track } = useAnalytics();

  const handleStateCodeSelect = async (stateCode: StateCode) => {
    try {
      setIsSaving(true);
      // StateCodeProvider resets the query cache when the state code changes.
      await setSelectedStateCode(stateCode);
      track("state_switched", { stateCode });
      // Navigate back to Clients screen after selecting
      navigation.navigate("ClientsRoot", { screen: "Clients" });
    } catch (error) {
      console.error("Failed to save state code selection:", error);
    } finally {
      setIsSaving(false);
    }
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
        <View className="mx-auto w-full max-w-2xl">
          <Typography className="mb-2 font-libre-baskerville text-3xl font-bold text-primary">
            Select State
          </Typography>
          <Typography variant="body-m-regular" className="mb-6 text-secondary">
            Choose which state's data you want to view
          </Typography>

          <View className="rounded-lg bg-primary p-4 shadow-sm">
            {Object.values(agencyConfigs).map((stateCodeOption, index) => (
              <React.Fragment key={stateCodeOption.stateCode}>
                <TouchableOpacity
                  onPress={() =>
                    handleStateCodeSelect(stateCodeOption.stateCode)
                  }
                  disabled={isSaving || !canSelectStateCode}
                  className="flex-row items-center justify-between py-4"
                >
                  <View className="flex-1">
                    <Typography className="text-lg text-primary">
                      {stateCodeOption.name}
                    </Typography>
                    <Typography variant="body-s-regular">
                      {stateCodeOption.stateCode}
                    </Typography>
                  </View>
                  <View className="flex-row items-center gap-x-3">
                    {stateCode === stateCodeOption.stateCode && (
                      <View className="rounded-full bg-brand px-3 py-1">
                        <Typography
                          variant="caption-s-regular"
                          className="!text-on-brand"
                        >
                          Current
                        </Typography>
                      </View>
                    )}
                    {isSaving ? (
                      <ActivityIndicator
                        size="small"
                        color={theme["colors"]["brand"]}
                      />
                    ) : (
                      <View className="size-6 items-center justify-center rounded-full border-2 border-subtle">
                        {stateCode === stateCodeOption.stateCode && (
                          <View className="size-3 rounded-full bg-brand" />
                        )}
                      </View>
                    )}
                  </View>
                </TouchableOpacity>
                {index < Object.values(agencyConfigs).length - 1 && (
                  <View className="h-px border-b border-subtle" />
                )}
              </React.Fragment>
            ))}
          </View>

          <Typography variant="body-s-regular" className="mt-4">
            Currently viewing data for {agencyConfigs[stateCode]?.name}
          </Typography>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};
