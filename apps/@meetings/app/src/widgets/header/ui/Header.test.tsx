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
  NavigationContainer,
  useNavigation,
  useRoute,
} from "@react-navigation/native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import React from "react";

import {
  StateCode,
  StateCodeProvider,
} from "~@meetings/app/entities/state-code";
import { UserContextProvider } from "~@meetings/app/entities/user";

import { Header } from "./Header";

jest.mock("~@meetings/app/shared/analytics", () => ({
  useAnalytics: () => ({ track: jest.fn() }),
}));

jest.mock("~@meetings/app/entities/agency-config", () => ({
  useAgencyConfigs: () => ({ agencyConfigs: {}, isLoading: false }),
  AgencyConfigProvider: ({ children }: { children: React.ReactNode }) =>
    children,
}));

jest.mock("react-native", () => {
  const RN = jest.requireActual("react-native");
  RN.Platform.OS = "web";
  RN.Platform.select = (objs: Record<string, unknown>) =>
    objs["web"] || objs["default"];
  return RN;
});

// Mock react-native-auth0
const mockClearSession = jest.fn();
const mockGetCredentials = jest.fn();
jest.mock("react-native-auth0", () => ({
  useAuth0: () => ({
    user: {
      name: "Test User",
      "https://dashboard.recidiviz.org/app_metadata": {
        stateCode: "US_NE",
        pseudonymizedId: "test-pid",
      },
    },
    isLoading: false,
    clearSession: mockClearSession,
    getCredentials: mockGetCredentials,
  }),
}));

// Mock navigation
const mockNavigate = jest.fn();
const mockRoute = {
  name: "ClientsRoot" as const,
  params: { screen: "Clients" },
};

jest.mock("@react-navigation/native", () => {
  const originalModule = jest.requireActual("@react-navigation/native");

  return {
    ...originalModule,
    useNavigation: jest.fn(),
    useRoute: jest.fn(),
  };
});

// Mock AsyncStorage
// https://react-native-async-storage.github.io/2.0/advanced/Jest-integration/
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("~@meetings/app/features/impersonation", () => ({
  ImpersonationModal: () => null,
  ImpersonationBanner: () => null,
  useImpersonationStore: () => ({
    impersonatedEmail: "",
    impersonatedStateCode: "",
    startImpersonating: jest.fn(),
    stopImpersonating: jest.fn(),
  }),
  useIsImpersonating: () => false,
}));

jest.mock("~@meetings/app/shared/ui/OfflineIndicator", () => ({
  OfflineIndicator: () => <div>Mocked Indicator</div>,
}));
jest.mock("~@meetings/app/shared/ui/Snackbar", () => ({
  useSnackbar: () => ({ showSnackbar: jest.fn() }),
}));
jest.mock("~@meetings/app/features/recording", () => ({
  useActiveMeetingStore: () => ({
    meetingId: null,
  }),
}));

describe("Header", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useNavigation as jest.Mock).mockReturnValue({
      navigate: mockNavigate,
    });
    (useRoute as jest.Mock).mockReturnValue(mockRoute);
  });

  const stateCodeRef = React.createRef<StateCode>();
  stateCodeRef.current = "US_NE";

  describe("navigation changes", () => {
    it("navigates to Clients when logo is pressed (changed from Home)", async () => {
      const { getByTestId } = render(
        <QueryClientProvider client={new QueryClient()}>
          <UserContextProvider isSkipAuthUser={false}>
            <StateCodeProvider
              stateCodeRef={stateCodeRef}
              isSkipAuthUser={false}
              recidivizAllowedStates={["US_NE"]}
              userStateCode="US_NE"
              agencyConfigs={{}}
              configsPending={false}
              configsErrored={false}
            >
              <NavigationContainer>
                <Header />
              </NavigationContainer>
            </StateCodeProvider>
          </UserContextProvider>
        </QueryClientProvider>,
      );

      // Wait for StateCodeProvider's async initialization to complete
      await waitFor(() => {
        expect(getByTestId("logo-button")).toBeTruthy();
      });

      const logoButton = getByTestId("logo-button");
      fireEvent.press(logoButton);

      expect(mockNavigate).toHaveBeenCalledWith("ClientsRoot", {
        screen: "Clients",
      });
    });
  });
});
