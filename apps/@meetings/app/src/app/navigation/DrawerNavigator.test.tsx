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

import { render, screen } from "@testing-library/react-native";
import React from "react";

import { useAgencyConfigs } from "~@meetings/app/entities/agency-config";
import { useStateSelection } from "~@meetings/app/entities/state-code";
import * as UserContext from "~@meetings/app/entities/user";
import * as UserModule from "~@meetings/app/entities/user";
import { usePlatform } from "~@meetings/app/shared/lib/platform";

import DrawerNavigator from "./DrawerNavigator";

// Mock useSetDocumentTitle since it modifies document.title, and usePlatform
// so tests can control the native/web branch
jest.mock("~@meetings/app/shared/lib/platform", () => ({
  useSetDocumentTitle: () => null,
  usePlatform: jest.fn(),
}));
// Mock AsyncStorage
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

// Mock react-native-auth0
jest.mock("react-native-auth0", () => ({
  useAuth0: jest.fn(),
}));

// Mock the Drawer Navigator to just render children - we only care about the logic in DrawerNavigator
jest.mock("@react-navigation/drawer", () => ({
  createDrawerNavigator: () => ({
    Navigator: ({ children }: { children: React.ReactNode }) => children,
    Screen: () => null,
  }),
}));

// Mock all screen components since they import native modules
jest.mock("~@meetings/app/pages/clients", () => null);
jest.mock("~@meetings/app/pages/residents", () => null);
jest.mock("~@meetings/app/pages/state-selection", () => ({
  StateSelectionScreen: null,
}));
jest.mock("~@meetings/app/pages/client-profile", () => null);
jest.mock("~@meetings/app/pages/resident-profile", () => null);
jest.mock("~@meetings/app/pages/client-meeting", () => null);
jest.mock("~@meetings/app/pages/resident-meeting", () => null);
jest.mock("~@meetings/app/pages/meeting-case-note-edit", () => null);
jest.mock("~@meetings/app/pages/microphone-test", () => ({
  MicrophoneTestScreen: null,
}));
jest.mock("~@meetings/app/pages/client-new-meeting", () => null);
jest.mock("~@meetings/app/pages/resident-new-meeting", () => null);
jest.mock("~@meetings/app/widgets/navigation-drawer", () => ({
  DrawerContent: null,
}));
jest.mock("~@meetings/app/pages/onboarding", () => ({
  OnboardingScreen: null,
}));
jest.mock("~@meetings/app/admin", () => ({
  AgencyConfigScreen: null,
  DemoMeetingsScreen: null,
  FlaggedMeetingScreen: null,
  FlaggedMeetingsScreen: null,
}));
jest.mock("~@meetings/app/features/impersonation", () => ({
  useIsImpersonating: () => false,
}));

jest.mock("~@meetings/app/entities/agency-config", () => ({
  useAgencyConfigs: jest.fn(),
}));

jest.mock("~@meetings/app/entities/user", () => ({
  useGetUser: jest.fn(),
  useUserContext: jest.fn(),
}));

jest.mock("~@meetings/app/entities/state-code", () => ({
  useStateSelection: jest.fn(),
}));

describe("DrawerNavigator", () => {
  const mockUseUserContext = jest.spyOn(UserContext, "useUserContext");
  const mockUseStateSelection = useStateSelection as jest.Mock;
  const mockUseAgencyConfigs = useAgencyConfigs as jest.Mock;
  const mockUseGetUser = UserModule.useGetUser as jest.Mock;
  const mockUsePlatform = usePlatform as jest.Mock;

  mockUsePlatform.mockReturnValue({ isWeb: false, isMobile: true });

  mockUseAgencyConfigs.mockReturnValue({
    agencyConfigs: {
      US_NE: {
        name: "Nebraska",
        stateCode: "US_NE",
        version: 1,
        baseVersion: 1,
      },
    } as never,
    isLoading: false,
    isPending: false,
  });

  mockUseGetUser.mockReturnValue({
    data: { email: "test@example.com", hasSeenOnboarding: true },
    isLoading: false,
  } as never);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("loading states", () => {
    it("shows loading when user context is loading", () => {
      mockUseUserContext.mockReturnValue({
        hasSupervisionAccess: false,
        hasFacilitiesAccess: false,
        hasSupervisionAssistantAccess: false,
        hasFacilitiesAssistantAccess: false,
        hasCasePlanningAssistantAccess: false,
        isLoading: true,
        stateCode: undefined,
        isSkipAuthUser: false,
        recidivizAllowedStates: [],
        onLogout: jest.fn(),
        getCredentials: jest.fn(),
        getApiCredentials: jest.fn(),
        isRecidivizUser: false,
      });
      mockUseStateSelection.mockReturnValue({
        isLoading: false,
        stateCode: "US_NE",
        setSelectedStateCode: jest.fn(),
        canSelectStateCode: false,
        currentStateName: "Nebraska",
      });

      render(<DrawerNavigator />);
      expect(screen.getByText("Loading...")).toBeTruthy();
    });

    it("shows loading when state context is loading", () => {
      mockUseUserContext.mockReturnValue({
        hasSupervisionAccess: true,
        hasFacilitiesAccess: false,
        hasSupervisionAssistantAccess: false,
        hasFacilitiesAssistantAccess: false,
        hasCasePlanningAssistantAccess: false,
        isLoading: false,
        stateCode: "US_NE",
        isSkipAuthUser: false,
        recidivizAllowedStates: ["US_NE"],
        onLogout: jest.fn(),
        getCredentials: jest.fn(),
        getApiCredentials: jest.fn(),
        isRecidivizUser: false,
      });
      mockUseStateSelection.mockReturnValue({
        isLoading: true,
        stateCode: "US_NE",
        setSelectedStateCode: jest.fn(),
        canSelectStateCode: false,
        currentStateName: "Nebraska",
      });

      render(<DrawerNavigator />);
      expect(screen.getByText("Loading...")).toBeTruthy();
    });

    it("shows loading when agency configs are pending, even if isLoading is false", () => {
      mockUseUserContext.mockReturnValue({
        hasSupervisionAccess: true,
        hasFacilitiesAccess: false,
        hasSupervisionAssistantAccess: false,
        hasFacilitiesAssistantAccess: false,
        hasCasePlanningAssistantAccess: false,
        isLoading: false,
        stateCode: "US_NE",
        isSkipAuthUser: false,
        recidivizAllowedStates: ["US_NE"],
        onLogout: jest.fn(),
        getCredentials: jest.fn(),
        getApiCredentials: jest.fn(),
        isRecidivizUser: false,
      });
      mockUseStateSelection.mockReturnValue({
        isLoading: false,
        stateCode: "US_NE",
        setSelectedStateCode: jest.fn(),
        canSelectStateCode: false,
        currentStateName: "Nebraska",
      });
      mockUseAgencyConfigs.mockReturnValueOnce({
        agencyConfigs: {} as never,
        isLoading: false,
        isPending: true,
      });

      render(<DrawerNavigator />);
      expect(screen.getByText("Loading...")).toBeTruthy();
    });
  });

  describe("unsupported state code", () => {
    it("shows NoAccessScreen for state user with unsupported state code", () => {
      mockUseUserContext.mockReturnValue({
        hasSupervisionAccess: true,
        hasFacilitiesAccess: false,
        hasSupervisionAssistantAccess: false,
        hasFacilitiesAssistantAccess: false,
        hasCasePlanningAssistantAccess: false,
        isLoading: false,
        stateCode: "US_TX", // Texas is not in AVAILABLE_STATE_CODES
        isSkipAuthUser: false,
        recidivizAllowedStates: ["US_TX"],
        onLogout: jest.fn(),
        getCredentials: jest.fn(),
        getApiCredentials: jest.fn(),
        isRecidivizUser: false,
      });
      mockUseStateSelection.mockReturnValue({
        isLoading: false,
        stateCode: "US_NE",
        setSelectedStateCode: jest.fn(),
        canSelectStateCode: false,
        currentStateName: "Nebraska",
      });

      render(<DrawerNavigator />);
      expect(screen.getByText("Access Denied")).toBeTruthy();
    });

    it("does not show NoAccessScreen for Recidiviz user regardless of state code", () => {
      mockUseUserContext.mockReturnValue({
        hasSupervisionAccess: true,
        hasFacilitiesAccess: true,
        hasSupervisionAssistantAccess: false,
        hasFacilitiesAssistantAccess: false,
        hasCasePlanningAssistantAccess: false,
        isLoading: false,
        stateCode: "recidiviz",
        isSkipAuthUser: false,
        recidivizAllowedStates: ["US_NE", "US_CO", "US_NC"],
        onLogout: jest.fn(),
        getCredentials: jest.fn(),
        getApiCredentials: jest.fn(),
        isRecidivizUser: false,
      });
      mockUseStateSelection.mockReturnValue({
        isLoading: false,
        stateCode: "US_NE",
        setSelectedStateCode: jest.fn(),
        canSelectStateCode: true,
        currentStateName: "Nebraska",
      });

      render(<DrawerNavigator />);
      expect(screen.queryByText("Access Denied")).toBeFalsy();
    });

    it("does not show NoAccessScreen for state user with supported state code", () => {
      mockUseUserContext.mockReturnValue({
        hasSupervisionAccess: true,
        hasFacilitiesAccess: false,
        hasSupervisionAssistantAccess: false,
        hasFacilitiesAssistantAccess: false,
        hasCasePlanningAssistantAccess: false,
        isLoading: false,
        stateCode: "US_NE", // Nebraska is supported
        isSkipAuthUser: false,
        recidivizAllowedStates: ["US_NE"],
        onLogout: jest.fn(),
        getCredentials: jest.fn(),
        getApiCredentials: jest.fn(),
        isRecidivizUser: false,
      });
      mockUseStateSelection.mockReturnValue({
        isLoading: false,
        stateCode: "US_NE",
        setSelectedStateCode: jest.fn(),
        canSelectStateCode: false,
        currentStateName: "Nebraska",
      });

      render(<DrawerNavigator />);
      expect(screen.queryByText("Access Denied")).toBeFalsy();
    });

    it("handles lowercase state codes correctly", () => {
      mockUseUserContext.mockReturnValue({
        hasSupervisionAccess: true,
        hasFacilitiesAccess: false,
        hasSupervisionAssistantAccess: false,
        hasFacilitiesAssistantAccess: false,
        hasCasePlanningAssistantAccess: false,
        isLoading: false,
        stateCode: "us_ne", // lowercase but should still match
        isSkipAuthUser: false,
        recidivizAllowedStates: ["us_ne"],
        onLogout: jest.fn(),
        getCredentials: jest.fn(),
        getApiCredentials: jest.fn(),
        isRecidivizUser: false,
      });
      mockUseStateSelection.mockReturnValue({
        isLoading: false,
        stateCode: "US_NE",
        setSelectedStateCode: jest.fn(),
        canSelectStateCode: false,
        currentStateName: "Nebraska",
      });

      render(<DrawerNavigator />);
      expect(screen.queryByText("Access Denied")).toBeFalsy();
    });
  });

  describe("mobile app disabled for state", () => {
    beforeEach(() => {
      mockUseUserContext.mockReturnValue({
        hasSupervisionAccess: true,
        hasFacilitiesAccess: false,
        hasSupervisionAssistantAccess: false,
        hasFacilitiesAssistantAccess: false,
        hasCasePlanningAssistantAccess: false,
        isLoading: false,
        stateCode: "US_NE",
        isSkipAuthUser: false,
        recidivizAllowedStates: ["US_NE"],
        onLogout: jest.fn(),
        getCredentials: jest.fn(),
        getApiCredentials: jest.fn(),
        isRecidivizUser: false,
      });
      mockUseStateSelection.mockReturnValue({
        isLoading: false,
        stateCode: "US_NE",
        setSelectedStateCode: jest.fn(),
        canSelectStateCode: false,
        currentStateName: "Nebraska",
      });
      mockUseAgencyConfigs.mockReturnValueOnce({
        agencyConfigs: {
          US_NE: {
            name: "Nebraska",
            stateCode: "US_NE",
            version: 1,
            baseVersion: 1,
            mobileAppEnabled: false,
          },
        } as never,
        isLoading: false,
      });
    });

    it("shows NoAccessScreen on mobile when mobileAppEnabled is false", () => {
      render(<DrawerNavigator />);
      expect(
        screen.getByText(
          "Recidiviz for Android / iOS isn't available yet in your state. For more details, contact your account manager.",
        ),
      ).toBeTruthy();
    });

    it("does not block web access when mobileAppEnabled is false", () => {
      mockUsePlatform.mockReturnValueOnce({ isWeb: true, isMobile: false });

      render(<DrawerNavigator />);
      expect(screen.queryByText("Access Denied")).toBeFalsy();
    });

    it("does not block Recidiviz users on mobile when mobileAppEnabled is false", () => {
      mockUseUserContext.mockReturnValue({
        hasSupervisionAccess: true,
        hasFacilitiesAccess: true,
        hasSupervisionAssistantAccess: false,
        hasFacilitiesAssistantAccess: false,
        hasCasePlanningAssistantAccess: false,
        isLoading: false,
        stateCode: "US_NE", // e.g. the skip-auth user has a state code but is internal
        isSkipAuthUser: false,
        recidivizAllowedStates: ["US_NE"],
        onLogout: jest.fn(),
        getCredentials: jest.fn(),
        getApiCredentials: jest.fn(),
        isRecidivizUser: true,
      });

      render(<DrawerNavigator />);
      expect(screen.queryByText("Access Denied")).toBeFalsy();
    });
  });

  describe("route access control", () => {
    it("shows the mobile message on mobile when user has no route access", () => {
      mockUseUserContext.mockReturnValue({
        hasSupervisionAccess: false,
        hasFacilitiesAccess: false,
        hasSupervisionAssistantAccess: false,
        hasFacilitiesAssistantAccess: false,
        hasCasePlanningAssistantAccess: false,
        isLoading: false,
        stateCode: "US_NE",
        isSkipAuthUser: false,
        recidivizAllowedStates: ["US_NE"],
        onLogout: jest.fn(),
        getCredentials: jest.fn(),
        getApiCredentials: jest.fn(),
        isRecidivizUser: false,
      });
      mockUseStateSelection.mockReturnValue({
        isLoading: false,
        stateCode: "US_NE",
        setSelectedStateCode: jest.fn(),
        canSelectStateCode: false,
        currentStateName: "Nebraska",
      });

      render(<DrawerNavigator />);
      expect(
        screen.getByText(
          "Recidiviz for Android / iOS isn't available yet in your state. For more details, contact your account manager.",
        ),
      ).toBeTruthy();
    });
  });
});
