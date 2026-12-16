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
import { renderHook, waitFor } from "@testing-library/react-native";
import React from "react";
import { AppState } from "react-native";
import { useAuth0 } from "react-native-auth0";

import { useSignOutStore } from "~@meetings/app/shared/lib/auth";

import { logoutIntercom } from "./intercomLogout";
import { UserContextProvider, useUserContext } from "./UserContext";

// Mock AsyncStorage
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

// Mock react-native-auth0
const mockGetCredentials = jest.fn();
const mockClearSession = jest.fn();
const mockClearCredentials = jest.fn();
const mockUser = {
  name: "Test User",
  email: "test@example.com",
  "https://dashboard.recidiviz.org/app_metadata": {
    stateCode: "US_ND",
    routes: {
      meetingsSupervision: true,
      meetingsFacilities: false,
      workflowsSupervision: false,
      insights: false,
      workflowsFacilities: false,
      cpa: false,
    },
  },
};

jest.mock("react-native-auth0", () => ({
  useAuth0: jest.fn(),
}));
const mockUseAuth0 = useAuth0 as jest.Mock;

jest.mock("./intercomLogout", () => ({ logoutIntercom: jest.fn() }));
const mockLogoutIntercom = logoutIntercom as jest.Mock;

describe("UserContext", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("useUserContext", () => {
    it("throws error when used outside of provider", () => {
      // Suppress console.error for this test
      const consoleSpy = jest.spyOn(console, "error").mockImplementation(() => {
        /* do nothing */
      });

      expect(() => {
        renderHook(() => useUserContext());
      }).toThrow("useUserContext must be used within a UserContextProvider");

      consoleSpy.mockRestore();
    });
  });

  describe("UserContextProvider - skip auth mode", () => {
    it("provides skip auth user context", () => {
      mockUseAuth0.mockReturnValue({
        user: null,
        isLoading: false,
        getCredentials: mockGetCredentials,
        clearSession: mockClearSession,
        clearCredentials: mockClearCredentials,
      });

      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <UserContextProvider isSkipAuthUser={true}>
          {children}
        </UserContextProvider>
      );

      const { result } = renderHook(() => useUserContext(), { wrapper });

      expect(result.current).toMatchObject({
        isLoading: false,
        stateCode: "US_NE",
        isSkipAuthUser: true,
        hasSupervisionAccess: true,
        hasFacilitiesAccess: true,
        hasSupervisionAssistantAccess: true,
        hasFacilitiesAssistantAccess: true,
        hasCasePlanningAssistantAccess: true,
      });
      // Skip-auth allowed states are populated from AgencyConfigContext (async tRPC),
      // not from UserContext, so this is always empty here.
      expect(result.current.recidivizAllowedStates).toEqual([]);
    });

    it("does not register a foreground-refresh listener in skip-auth mode", () => {
      const addEventListenerSpy = jest.spyOn(AppState, "addEventListener");

      mockUseAuth0.mockReturnValue({
        user: null,
        isLoading: false,
        getCredentials: mockGetCredentials,
        clearSession: mockClearSession,
        clearCredentials: mockClearCredentials,
      });

      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <UserContextProvider isSkipAuthUser={true}>
          {children}
        </UserContextProvider>
      );

      renderHook(() => useUserContext(), { wrapper });

      expect(addEventListenerSpy).not.toHaveBeenCalledWith(
        "change",
        expect.any(Function),
      );
      addEventListenerSpy.mockRestore();
    });
  });

  describe("UserContextProvider - authenticated mode", () => {
    it("provides authenticated user context with state user", async () => {
      mockUseAuth0.mockReturnValue({
        user: mockUser,
        isLoading: false,
        getCredentials: mockGetCredentials,
        clearSession: mockClearSession,
        clearCredentials: mockClearCredentials,
      });

      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <UserContextProvider isSkipAuthUser={false}>
          {children}
        </UserContextProvider>
      );

      const { result } = renderHook(() => useUserContext(), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current).toMatchObject({
        name: "Test User",
        email: "test@example.com",
        stateCode: "US_ND",
        isSkipAuthUser: false,
        recidivizAllowedStates: ["US_ND"],
        hasSupervisionAccess: true,
        hasFacilitiesAccess: false,
        hasSupervisionAssistantAccess: false,
        hasFacilitiesAssistantAccess: false,
        hasCasePlanningAssistantAccess: false,
      });
      // getCredentials is wrapped, so it's no longer the raw mock.
      expect(typeof result.current.getCredentials).toBe("function");
    });

    it("provides authenticated user context with recidiviz user", async () => {
      const recidivizUser = {
        ...mockUser,
        "https://dashboard.recidiviz.org/app_metadata": {
          stateCode: "recidiviz",
          allowedStates: ["US_ND", "US_PA", "US_TN"],
        },
      };

      mockUseAuth0.mockReturnValue({
        user: recidivizUser,
        isLoading: false,
        getCredentials: mockGetCredentials,
        clearSession: mockClearSession,
        clearCredentials: mockClearCredentials,
      });

      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <UserContextProvider isSkipAuthUser={false}>
          {children}
        </UserContextProvider>
      );

      const { result } = renderHook(() => useUserContext(), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current).toMatchObject({
        stateCode: "recidiviz",
        isSkipAuthUser: false,
        recidivizAllowedStates: ["US_ND", "US_PA", "US_TN"],
        hasSupervisionAccess: true,
        hasFacilitiesAccess: true,
        hasSupervisionAssistantAccess: true,
        hasFacilitiesAssistantAccess: true,
        hasCasePlanningAssistantAccess: true,
      });
    });

    it("shows loading state when app_metadata is not yet loaded", () => {
      const userWithoutMetadata = {
        name: "Test User",
        email: "test@example.com",
      };

      mockUseAuth0.mockReturnValue({
        user: userWithoutMetadata,
        isLoading: false,
        getCredentials: mockGetCredentials,
        clearSession: mockClearSession,
        clearCredentials: mockClearCredentials,
      });

      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <UserContextProvider isSkipAuthUser={false}>
          {children}
        </UserContextProvider>
      );

      const { result } = renderHook(() => useUserContext(), { wrapper });

      expect(result.current.isLoading).toBe(true);
    });

    it("calls getCredentials on mount to populate app_metadata", () => {
      mockUseAuth0.mockReturnValue({
        user: mockUser,
        isLoading: false,
        getCredentials: mockGetCredentials,
        clearSession: mockClearSession,
        clearCredentials: mockClearCredentials,
      });

      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <UserContextProvider isSkipAuthUser={false}>
          {children}
        </UserContextProvider>
      );

      renderHook(() => useUserContext(), { wrapper });

      expect(mockGetCredentials).toHaveBeenCalledWith(undefined, undefined, {
        audience: expect.any(String),
      });
    });

    it("clears credentials and resolves to undefined when getCredentials hits login_required", async () => {
      const loginRequiredError = Object.assign(new Error("Login required"), {
        name: "login_required",
        code: "login_required",
      });
      mockGetCredentials.mockRejectedValue(loginRequiredError);
      mockClearCredentials.mockResolvedValue(undefined);

      mockUseAuth0.mockReturnValue({
        user: mockUser,
        isLoading: false,
        getCredentials: mockGetCredentials,
        clearSession: mockClearSession,
        clearCredentials: mockClearCredentials,
      });

      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <UserContextProvider isSkipAuthUser={false}>
          {children}
        </UserContextProvider>
      );

      const { result } = renderHook(() => useUserContext(), { wrapper });

      // The mount effect's request hits login_required, so the wrapper clears
      // credentials (which makes AppNavigator redirect to login).
      await waitFor(() => {
        expect(mockClearCredentials).toHaveBeenCalled();
      });
      expect(mockClearSession).not.toHaveBeenCalled();

      await expect(
        result.current.getCredentials(undefined, undefined, {
          audience: "test-audience",
        }),
      ).resolves.toBeUndefined();
    });

    it("still resolves to undefined when clearCredentials itself fails", async () => {
      const loginRequiredError = Object.assign(new Error("Login required"), {
        name: "login_required",
        code: "login_required",
      });
      mockGetCredentials.mockRejectedValue(loginRequiredError);
      mockClearCredentials.mockRejectedValue(new Error("clear failed"));

      mockUseAuth0.mockReturnValue({
        user: mockUser,
        isLoading: false,
        getCredentials: mockGetCredentials,
        clearSession: mockClearSession,
        clearCredentials: mockClearCredentials,
      });

      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <UserContextProvider isSkipAuthUser={false}>
          {children}
        </UserContextProvider>
      );

      const { result } = renderHook(() => useUserContext(), { wrapper });

      await expect(
        result.current.getCredentials(undefined, undefined, {
          audience: "test-audience",
        }),
      ).resolves.toBeUndefined();
    });

    describe("transient failure retries", () => {
      const RETRY_WINDOW_MS = 250 + 1000;
      const credentials = { accessToken: "token" };
      const networkError = Object.assign(new Error("Network error"), {
        name: "NO_NETWORK",
        code: "NO_NETWORK",
        type: "NO_NETWORK",
      });

      beforeEach(() => {
        jest.useFakeTimers({ advanceTimers: true });
      });

      afterEach(() => {
        jest.useRealTimers();
      });

      const renderAfterMount = async () => {
        mockGetCredentials.mockResolvedValue(credentials);
        mockUseAuth0.mockReturnValue({
          user: mockUser,
          isLoading: false,
          getCredentials: mockGetCredentials,
          clearSession: mockClearSession,
          clearCredentials: mockClearCredentials,
        });

        const wrapper = ({ children }: { children: React.ReactNode }) => (
          <UserContextProvider isSkipAuthUser={false}>
            {children}
          </UserContextProvider>
        );

        const { result } = renderHook(() => useUserContext(), { wrapper });
        await waitFor(() =>
          expect(mockGetCredentials).toHaveBeenCalledTimes(1),
        );
        mockGetCredentials.mockClear();
        return result;
      };

      it("retries a transient failure and resolves once getCredentials succeeds", async () => {
        const result = await renderAfterMount();
        mockGetCredentials.mockRejectedValueOnce(networkError);

        const call = result.current.getCredentials(undefined, undefined, {
          audience: "test-audience",
        });
        await jest.advanceTimersByTimeAsync(RETRY_WINDOW_MS);

        await expect(call).resolves.toEqual(credentials);
        expect(mockGetCredentials).toHaveBeenCalledTimes(2);
        expect(mockClearCredentials).not.toHaveBeenCalled();
      });

      it("rethrows once retries run out, without redirecting", async () => {
        const result = await renderAfterMount();
        mockGetCredentials.mockRejectedValue(networkError);

        const rejection = result.current
          .getCredentials(undefined, undefined, { audience: "test-audience" })
          .then(
            () => undefined,
            (error: unknown) => error,
          );
        await jest.advanceTimersByTimeAsync(RETRY_WINDOW_MS);

        expect(await rejection).toBe(networkError);
        expect(mockGetCredentials).toHaveBeenCalledTimes(3);
        expect(mockClearCredentials).not.toHaveBeenCalled();
      });

      it("shares one retry sequence between concurrent callers", async () => {
        const result = await renderAfterMount();
        mockGetCredentials.mockRejectedValueOnce(networkError);

        const call1 = result.current.getCredentials(undefined, undefined, {
          audience: "test-audience",
        });
        const call2 = result.current.getCredentials(undefined, undefined, {
          audience: "test-audience",
        });
        await jest.advanceTimersByTimeAsync(RETRY_WINDOW_MS);

        await expect(call1).resolves.toEqual(credentials);
        await expect(call2).resolves.toEqual(credentials);
        expect(mockGetCredentials).toHaveBeenCalledTimes(2);
      });

      it.each([
        [
          "login_required",
          Object.assign(new Error("Login required"), {
            name: "login_required",
            code: "login_required",
          }),
        ],
        [
          "CRYPTO_EXCEPTION",
          Object.assign(new Error("Crypto exception"), {
            name: "CRYPTO_EXCEPTION",
            code: "CRYPTO_EXCEPTION",
            type: "CRYPTO_EXCEPTION",
          }),
        ],
      ])("does not retry %s", async (_, error) => {
        const result = await renderAfterMount();
        mockGetCredentials.mockRejectedValueOnce(error);

        const call = result.current
          .getCredentials(undefined, undefined, { audience: "test-audience" })
          .catch(() => undefined);
        await jest.advanceTimersByTimeAsync(RETRY_WINDOW_MS);
        await call;

        expect(mockGetCredentials).toHaveBeenCalledTimes(1);
      });
    });

    it.each([
      ["iOS/web invalid_grant", "invalid_grant", "RENEW_FAILED"],
      ["Android invalid_grant", "RENEW_FAILED", "RENEW_FAILED"],
      ["an empty credential store", "NO_CREDENTIALS", "NO_CREDENTIALS"],
    ])("signs out on %s (code %s, type %s)", async (_label, code, type) => {
      mockGetCredentials.mockRejectedValue(
        Object.assign(new Error("Rejected"), { name: code, code, type }),
      );
      mockClearCredentials.mockResolvedValue(undefined);

      mockUseAuth0.mockReturnValue({
        user: mockUser,
        isLoading: false,
        getCredentials: mockGetCredentials,
        clearSession: mockClearSession,
        clearCredentials: mockClearCredentials,
      });

      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <UserContextProvider isSkipAuthUser={false}>
          {children}
        </UserContextProvider>
      );

      const { result } = renderHook(() => useUserContext(), { wrapper });

      await expect(
        result.current.getCredentials(undefined, undefined, {
          audience: "test-audience",
        }),
      ).resolves.toBeUndefined();
      expect(mockClearCredentials).toHaveBeenCalled();
    });

    it.each([
      ["iOS offline renewal", "a0.sdk.internal_error.plain", "UNKNOWN_ERROR"],
      ["Android offline renewal", "NO_NETWORK", "NO_NETWORK"],
      ["iOS Action denial", "access_denied", "UNKNOWN_ERROR"],
      ["Android server error", "API_ERROR", "API_ERROR"],
      ["web timeout", "timeout", "UNKNOWN_ERROR"],
    ])(
      "keeps the session and rethrows on %s (code %s, type %s)",
      async (_label, code, type) => {
        const transientError = Object.assign(new Error("Transient"), {
          name: code,
          code,
          type,
        });
        mockGetCredentials.mockRejectedValue(transientError);

        const warnLogSpy = jest
          .spyOn(Sentry.logger, "warn")
          .mockImplementation(() => undefined);

        mockUseAuth0.mockReturnValue({
          user: mockUser,
          isLoading: false,
          getCredentials: mockGetCredentials,
          clearSession: mockClearSession,
          clearCredentials: mockClearCredentials,
        });

        const wrapper = ({ children }: { children: React.ReactNode }) => (
          <UserContextProvider isSkipAuthUser={false}>
            {children}
          </UserContextProvider>
        );

        const { result } = renderHook(() => useUserContext(), { wrapper });

        await expect(
          result.current.getCredentials(undefined, undefined, {
            audience: "test-audience",
          }),
        ).rejects.toBe(transientError);
        expect(mockClearCredentials).not.toHaveBeenCalled();
        expect(mockClearSession).not.toHaveBeenCalled();
        expect(warnLogSpy).toHaveBeenCalledWith(
          "auth.refresh_transient_failure",
          expect.objectContaining({ errorCode: code, errorType: type }),
        );

        warnLogSpy.mockRestore();
      },
    );

    it("logs a distinct keystore failure and rethrows on CRYPTO_EXCEPTION, without clearing", async () => {
      // On Android the SDK has already wiped the stored credentials before
      // throwing this, so it must not be mislabeled as a plain session expiry.
      const cryptoError = Object.assign(new Error("Crypto exception"), {
        name: "CRYPTO_EXCEPTION",
        code: "CRYPTO_EXCEPTION",
        type: "CRYPTO_EXCEPTION",
        cause: new Error("android.security.KeyStoreException: Key not found"),
      });
      mockGetCredentials.mockRejectedValue(cryptoError);

      const errorLogSpy = jest
        .spyOn(Sentry.logger, "error")
        .mockImplementation(() => undefined);

      mockUseAuth0.mockReturnValue({
        user: mockUser,
        isLoading: false,
        getCredentials: mockGetCredentials,
        clearSession: mockClearSession,
        clearCredentials: mockClearCredentials,
      });

      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <UserContextProvider isSkipAuthUser={false}>
          {children}
        </UserContextProvider>
      );

      const { result } = renderHook(() => useUserContext(), { wrapper });

      await expect(
        result.current.getCredentials(undefined, undefined, {
          audience: "test-audience",
        }),
      ).rejects.toThrow("Crypto exception");
      expect(mockClearCredentials).not.toHaveBeenCalled();
      expect(errorLogSpy).toHaveBeenCalledWith(
        "auth.keystore_failure",
        expect.objectContaining({
          errorType: "CRYPTO_EXCEPTION",
          errorCause: "android.security.KeyStoreException: Key not found",
        }),
      );

      errorLogSpy.mockRestore();
    });

    it("calls clearSession when onLogout is called", async () => {
      mockUseAuth0.mockReturnValue({
        user: mockUser,
        isLoading: false,
        getCredentials: mockGetCredentials,
        clearSession: mockClearSession,
        clearCredentials: mockClearCredentials,
      });

      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <UserContextProvider isSkipAuthUser={false}>
          {children}
        </UserContextProvider>
      );

      const { result } = renderHook(() => useUserContext(), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      await result.current.onLogout();

      expect(mockClearSession).toHaveBeenCalled();
    });

    it("saves the open meeting before clearing credentials on login_required", async () => {
      const loginRequiredError = Object.assign(new Error("Login required"), {
        name: "login_required",
        code: "login_required",
      });
      mockGetCredentials.mockRejectedValue(loginRequiredError);
      mockClearCredentials.mockResolvedValue(undefined);
      let clearedBeforeHandler: boolean | undefined;
      const handler = jest.fn(async () => {
        clearedBeforeHandler = mockClearCredentials.mock.calls.length > 0;
      });
      const unregister = useSignOutStore.getState().setSaveOpenMeeting(handler);

      mockUseAuth0.mockReturnValue({
        user: mockUser,
        isLoading: false,
        getCredentials: mockGetCredentials,
        clearSession: mockClearSession,
        clearCredentials: mockClearCredentials,
      });

      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <UserContextProvider isSkipAuthUser={false}>
          {children}
        </UserContextProvider>
      );

      renderHook(() => useUserContext(), { wrapper });

      await waitFor(() => {
        expect(mockClearCredentials).toHaveBeenCalled();
      });
      expect(handler).toHaveBeenCalledTimes(1);
      expect(clearedBeforeHandler).toBe(false);
      unregister();
    });

    it("saves the open meeting before clearing the session on logout", async () => {
      let clearedBeforeHandler: boolean | undefined;
      const handler = jest.fn(async () => {
        clearedBeforeHandler = mockClearSession.mock.calls.length > 0;
      });
      const unregister = useSignOutStore.getState().setSaveOpenMeeting(handler);
      mockGetCredentials.mockResolvedValue({ accessToken: "token" });

      mockUseAuth0.mockReturnValue({
        user: mockUser,
        isLoading: false,
        getCredentials: mockGetCredentials,
        clearSession: mockClearSession,
        clearCredentials: mockClearCredentials,
      });

      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <UserContextProvider isSkipAuthUser={false}>
          {children}
        </UserContextProvider>
      );

      const { result } = renderHook(() => useUserContext(), { wrapper });
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      await result.current.onLogout();

      expect(handler).toHaveBeenCalledTimes(1);
      expect(clearedBeforeHandler).toBe(false);
      expect(mockClearSession).toHaveBeenCalled();
      unregister();
    });

    it("handles user with no stateCode", async () => {
      const userWithNoStateCode = {
        ...mockUser,
        "https://dashboard.recidiviz.org/app_metadata": {},
      };

      mockUseAuth0.mockReturnValue({
        user: userWithNoStateCode,
        isLoading: false,
        getCredentials: mockGetCredentials,
        clearSession: mockClearSession,
        clearCredentials: mockClearCredentials,
      });

      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <UserContextProvider isSkipAuthUser={false}>
          {children}
        </UserContextProvider>
      );

      const { result } = renderHook(() => useUserContext(), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.recidivizAllowedStates).toEqual([]);
      expect(result.current.hasSupervisionAccess).toBe(false);
      expect(result.current.hasFacilitiesAccess).toBe(false);
      expect(result.current.hasSupervisionAssistantAccess).toBe(false);
      expect(result.current.hasFacilitiesAssistantAccess).toBe(false);
      expect(result.current.hasCasePlanningAssistantAccess).toBe(false);
    });

    it("deduplicates concurrent getCredentials calls into a single underlying exchange", async () => {
      const credentials = { accessToken: "token-1" };
      mockGetCredentials.mockResolvedValueOnce(credentials);

      mockUseAuth0.mockReturnValue({
        user: mockUser,
        isLoading: false,
        getCredentials: mockGetCredentials,
        clearSession: mockClearSession,
        clearCredentials: mockClearCredentials,
      });

      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <UserContextProvider isSkipAuthUser={false}>
          {children}
        </UserContextProvider>
      );

      const { result } = renderHook(() => useUserContext(), { wrapper });

      // Let the mount effect's own call settle before testing concurrency.
      await waitFor(() => expect(mockGetCredentials).toHaveBeenCalledTimes(1));
      mockGetCredentials.mockClear();

      let resolvePending: (value: typeof credentials) => void = () => undefined;
      const pending = new Promise<typeof credentials>((resolve) => {
        resolvePending = resolve;
      });
      mockGetCredentials.mockReturnValueOnce(pending);

      const call1 = result.current.getCredentials(undefined, undefined, {
        audience: "test-audience",
      });
      const call2 = result.current.getCredentials(undefined, undefined, {
        audience: "test-audience",
      });

      // Both calls share the one in-flight exchange rather than racing the
      // refresh token with a second concurrent call.
      expect(mockGetCredentials).toHaveBeenCalledTimes(1);

      resolvePending(credentials);
      await expect(call1).resolves.toEqual(credentials);
      await expect(call2).resolves.toEqual(credentials);
      expect(mockGetCredentials).toHaveBeenCalledTimes(1);
    });

    it("clears credentials and resolves to undefined when getApiCredentials hits login_required", async () => {
      const loginRequiredError = Object.assign(new Error("Login required"), {
        name: "login_required",
        code: "login_required",
      });
      const mockGetApiCredentials = jest
        .fn()
        .mockRejectedValue(loginRequiredError);
      mockGetCredentials.mockResolvedValue({ accessToken: "meetings-token" });
      mockClearCredentials.mockResolvedValue(undefined);
      mockUseAuth0.mockReturnValue({
        user: mockUser,
        isLoading: false,
        getCredentials: mockGetCredentials,
        getApiCredentials: mockGetApiCredentials,
        clearSession: mockClearSession,
        clearCredentials: mockClearCredentials,
      });

      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <UserContextProvider isSkipAuthUser={false}>
          {children}
        </UserContextProvider>
      );

      const { result } = renderHook(() => useUserContext(), { wrapper });
      await waitFor(() => expect(mockGetCredentials).toHaveBeenCalled());

      await expect(
        result.current.getApiCredentials("case-triage-audience"),
      ).resolves.toBeUndefined();
      expect(mockClearCredentials).toHaveBeenCalled();
    });

    it("does not reuse a settled exchange for a later, separate call", async () => {
      mockGetCredentials.mockResolvedValue({ accessToken: "token" });

      mockUseAuth0.mockReturnValue({
        user: mockUser,
        isLoading: false,
        getCredentials: mockGetCredentials,
        clearSession: mockClearSession,
        clearCredentials: mockClearCredentials,
      });

      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <UserContextProvider isSkipAuthUser={false}>
          {children}
        </UserContextProvider>
      );

      const { result } = renderHook(() => useUserContext(), { wrapper });

      await waitFor(() => expect(mockGetCredentials).toHaveBeenCalledTimes(1));
      mockGetCredentials.mockClear();

      await result.current.getCredentials(undefined, undefined, {
        audience: "test-audience",
      });
      await result.current.getCredentials(undefined, undefined, {
        audience: "test-audience",
      });

      expect(mockGetCredentials).toHaveBeenCalledTimes(2);
    });

    it("refreshes credentials when the app returns to foreground from background", async () => {
      const addEventListenerSpy = jest
        .spyOn(AppState, "addEventListener")
        .mockReturnValue({ remove: jest.fn() });
      mockGetCredentials.mockResolvedValue({ accessToken: "token" });

      mockUseAuth0.mockReturnValue({
        user: mockUser,
        isLoading: false,
        getCredentials: mockGetCredentials,
        clearSession: mockClearSession,
        clearCredentials: mockClearCredentials,
      });

      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <UserContextProvider isSkipAuthUser={false}>
          {children}
        </UserContextProvider>
      );

      renderHook(() => useUserContext(), { wrapper });

      await waitFor(() => expect(mockGetCredentials).toHaveBeenCalledTimes(1));
      mockGetCredentials.mockClear();

      const changeListener = addEventListenerSpy.mock.calls.find(
        ([event]) => event === "change",
      )?.[1] as (state: string) => void;
      expect(changeListener).toBeDefined();

      changeListener("background");
      expect(mockGetCredentials).not.toHaveBeenCalled();

      changeListener("active");
      await waitFor(() => expect(mockGetCredentials).toHaveBeenCalledTimes(1));
      expect(mockGetCredentials).toHaveBeenCalledWith(undefined, 60, {
        audience: expect.any(String),
      });

      addEventListenerSpy.mockRestore();
    });

    it("does not refresh on transitions that aren't background/inactive -> active", async () => {
      const addEventListenerSpy = jest
        .spyOn(AppState, "addEventListener")
        .mockReturnValue({ remove: jest.fn() });
      mockGetCredentials.mockResolvedValue({ accessToken: "token" });

      mockUseAuth0.mockReturnValue({
        user: mockUser,
        isLoading: false,
        getCredentials: mockGetCredentials,
        clearSession: mockClearSession,
        clearCredentials: mockClearCredentials,
      });

      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <UserContextProvider isSkipAuthUser={false}>
          {children}
        </UserContextProvider>
      );

      renderHook(() => useUserContext(), { wrapper });

      await waitFor(() => expect(mockGetCredentials).toHaveBeenCalledTimes(1));
      mockGetCredentials.mockClear();

      const changeListener = addEventListenerSpy.mock.calls.find(
        ([event]) => event === "change",
      )?.[1] as (state: string) => void;
      expect(changeListener).toBeDefined();

      // active -> background: no refresh (only background/inactive -> active does).
      changeListener("background");
      expect(mockGetCredentials).not.toHaveBeenCalled();

      // background -> inactive: still not "active", no refresh.
      changeListener("inactive");
      expect(mockGetCredentials).not.toHaveBeenCalled();

      addEventListenerSpy.mockRestore();
    });
  });

  describe("onLogout", () => {
    const renderAuthenticated = async () => {
      mockUseAuth0.mockReturnValue({
        user: mockUser,
        isLoading: false,
        getCredentials: mockGetCredentials,
        clearSession: mockClearSession,
        clearCredentials: mockClearCredentials,
      });
      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <UserContextProvider isSkipAuthUser={false}>
          {children}
        </UserContextProvider>
      );
      const { result } = renderHook(() => useUserContext(), { wrapper });
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      return result;
    };

    const webAuthError = (type: string) =>
      Object.assign(new Error("The user cancelled the Web Auth operation."), {
        name: type,
        type,
      });

    it("logs out of Intercom after the session is cleared", async () => {
      mockClearSession.mockResolvedValue(undefined);
      const result = await renderAuthenticated();

      await result.current.onLogout();

      expect(mockClearSession).toHaveBeenCalled();
      expect(mockLogoutIntercom).toHaveBeenCalled();
    });

    // MEETINGS-APP-17Z: dismissing the iOS logout prompt rejected onLogout,
    // which callers don't await, so it reached Sentry as an unhandled rejection.
    it("resolves without logging out of Intercom when the user cancels", async () => {
      mockClearSession.mockRejectedValue(webAuthError("USER_CANCELLED"));
      const result = await renderAuthenticated();

      await expect(result.current.onLogout()).resolves.toBeUndefined();
      expect(mockLogoutIntercom).not.toHaveBeenCalled();
    });

    it("rejects on any other logout failure", async () => {
      const error = webAuthError("NETWORK_ERROR");
      mockClearSession.mockRejectedValue(error);
      const result = await renderAuthenticated();

      await expect(result.current.onLogout()).rejects.toBe(error);
      expect(mockLogoutIntercom).not.toHaveBeenCalled();
    });
  });
});
