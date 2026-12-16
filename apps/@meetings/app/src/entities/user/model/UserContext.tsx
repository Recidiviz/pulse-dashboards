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
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
} from "react";
import { AppState, AppStateStatus } from "react-native";
import type { ApiCredentials, Credentials } from "react-native-auth0";
import { useAuth0 } from "react-native-auth0";

import { env } from "~@meetings/app/shared/config";
import {
  isKeystoreCredentialError,
  isLoginRequiredError,
  useSignOutStore,
} from "~@meetings/app/shared/lib/auth";
import { extractErrorDetails } from "~@meetings/app/shared/lib/errors";
import type { FeatureVariantRecord } from "~@meetings/trpc-types";

import { logoutIntercom } from "./intercomLogout";

// react-native-auth0's getCredentials(scope, minTtl, ...) minTtl is in seconds.
// The SDK refreshes an access token with less than 60s left, so a request
// never goes out with a token that expires in flight.
export const ACCESS_TOKEN_MIN_TTL_SECONDS = 60;

// Delays before each retry of a getCredentials() failure that is neither
// session expiry nor a keystore failure (e.g. a dropped network request or a
// web IndexedDB race). Rethrowing those immediately fails the tRPC request the
// credentials were for, even though a moment later the call would succeed.
const TRANSIENT_RETRY_DELAYS_MS = [250, 1000];

interface UserContextType {
  isLoading: boolean;
  /**
   * The user's state code (e.g., "US_ND", "US_CO", or "recidiviz").
   * For state users, this is their single assigned state and determines their data access.
   * For Recidiviz staff, this is always "recidiviz" and they can select which state's data to view.
   */
  stateCode: string | undefined;
  name?: string | undefined;
  email?: string | undefined;
  isSkipAuthUser: boolean;
  recidivizAllowedStates: string[];
  hasSupervisionAccess: boolean;
  hasFacilitiesAccess: boolean;
  hasSupervisionAssistantAccess: boolean;
  hasFacilitiesAssistantAccess: boolean;
  hasCasePlanningAssistantAccess: boolean;
  isRecidivizUser: boolean;
  onLogout: ReturnType<typeof useAuth0>["clearSession"];
  /**
   * Wrapped Auth0 `getCredentials`. When Auth0 rejected the session it clears
   * the local session, redirects to login, and resolves to `undefined`
   * instead of rejecting, so callers must handle a missing token. Any other
   * failure (offline, timeout, Action error) rejects and keeps the session.
   */
  getCredentials: (
    scope?: string,
    minTtl?: number,
    parameters?: Record<string, unknown>,
    forceRefresh?: boolean,
  ) => Promise<Credentials | undefined>;
  /**
   * Wrapped Auth0 getApiCredentials, which uses Multi-Resource Refresh Tokens
   * to get an access token for a second API (e.g. case triage) from the same
   * refresh token. Same session-expiry contract as getCredentials.
   */
  getApiCredentials: (
    audience: string,
    scope?: string,
    minTtl?: number,
  ) => Promise<ApiCredentials | undefined>;
  featureVariants?: FeatureVariantRecord;
  segmentId?: string;
  /** Deprecated Intercom Identity Verification hash; prefer intercomJwt. */
  intercomId?: string;
  /** Intercom Messenger Security JWT for the web Messenger. */
  intercomJwt?: string;
  /**
   * Intercom scopes Messenger Security secrets per platform, so the native
   * SDKs reject a token signed with the Web SDK secret. These are the same
   * payload signed with the iOS and Android secrets.
   */
  intercomJwtIos?: string;
  intercomJwtAndroid?: string;
}

/** Returns whether error is a react-native-auth0 WebAuthError for a dismissed prompt. */
function isUserCancelled(error: unknown): boolean {
  return (
    error instanceof Error && "type" in error && error.type === "USER_CANCELLED"
  );
}

const UserContext = createContext<UserContextType | undefined>(undefined);

export const UserContextProvider: React.FC<{
  isSkipAuthUser: boolean;
  children: React.ReactNode;
}> = ({ isSkipAuthUser, children }) => {
  const {
    user,
    isLoading,
    clearSession,
    getCredentials,
    getApiCredentials,
    clearCredentials,
  } = useAuth0();
  const saveMeetingAndSignOut = useSignOutStore(
    (state) => state.saveMeetingAndSignOut,
  );

  // Concurrent getCredentials() calls (e.g. several tRPC requests firing close
  // together) share one in-flight promise, so the SDK runs one exchange for
  // all of them instead of one each.
  const inFlightRef = useRef<Promise<Credentials | undefined> | null>(null);

  // When Auth0 rejected the session, clear local credentials so `user` becomes null and
  // AppNavigator routes to login. clearCredentials (not clearSession) avoids a
  // federated-logout page redirect on web.
  const getCredentialsWithReauth = useCallback(
    async <T,>(
      request: string,
      fetchFromAuth0: () => Promise<T>,
      attempt = 0,
    ): Promise<T | undefined> => {
      try {
        return await fetchFromAuth0();
      } catch (error) {
        if (isLoginRequiredError(error)) {
          // extractErrorDetails surfaces the normalized `errorType`
          // (NO_CREDENTIALS vs NO_REFRESH_TOKEN vs RENEW_FAILED), which
          // distinguishes a truly-empty store from a failed renewal — the
          // free-text message alone is scrubbed to `[Filtered]` on Android.
          Sentry.logger.warn("auth.session_expired.redirect_to_login", {
            ...extractErrorDetails(error),
            request,
          });
          // Honor the resolve-to-undefined contract even if clearing fails.
          try {
            await saveMeetingAndSignOut(clearCredentials);
          } catch (clearError) {
            Sentry.logger.error(
              "auth.clear_credentials.error",
              extractErrorDetails(clearError),
            );
            Sentry.captureException(clearError);
          }
          return undefined;
        }
        // A Keystore/secure-store crypto failure. This is on-device (never
        // reaches Auth0's servers) and, on Android, the SDK has already
        // wiped the stored credentials before throwing — so a later
        // getCredentials() will throw NO_CREDENTIALS and force a logout.
        // Logging it distinctly (with the native `errorCause`) is what makes
        // that otherwise-invisible root cause diagnosable. Still rethrow so
        // callers keep their existing non-session-expiry handling.
        if (isKeystoreCredentialError(error)) {
          Sentry.logger.error(
            "auth.keystore_failure",
            extractErrorDetails(error),
          );
          throw error;
        }
        if (attempt >= TRANSIENT_RETRY_DELAYS_MS.length) {
          // Keep the stored session: signing out here would end an
          // in-progress recording over a failure the next attempt can
          // recover from.
          Sentry.logger.warn("auth.refresh_transient_failure", {
            ...extractErrorDetails(error),
            request,
          });
          throw error;
        }
        Sentry.logger.warn("auth.get_credentials.transient_retry", {
          ...extractErrorDetails(error),
          attempt: attempt + 1,
          request,
        });
        await new Promise((resolve) =>
          setTimeout(resolve, TRANSIENT_RETRY_DELAYS_MS[attempt]),
        );
        return getCredentialsWithReauth(request, fetchFromAuth0, attempt + 1);
      }
    },
    [clearCredentials, saveMeetingAndSignOut],
  );

  const getMeetingsCredentials = useCallback<UserContextType["getCredentials"]>(
    (...args) => {
      if (inFlightRef.current) return inFlightRef.current;

      const request = getCredentialsWithReauth("credentials", () =>
        getCredentials(...args),
      );
      inFlightRef.current = request;
      const clearInFlight = () => {
        inFlightRef.current = null;
      };
      request.then(clearInFlight, clearInFlight);
      return request;
    },
    [getCredentialsWithReauth, getCredentials],
  );

  const getApiCredentialsWithReauth = useCallback<
    UserContextType["getApiCredentials"]
  >(
    (audience, scope, minTtl) =>
      getCredentialsWithReauth("api_credentials", () =>
        getApiCredentials(audience, scope, minTtl),
      ),
    [getCredentialsWithReauth, getApiCredentials],
  );

  // Fetch credentials when user first loads to populate app_metadata. For some reason this only
  // gets populated on the user if we request credentials.
  useEffect(() => {
    if (!isSkipAuthUser && user && !isLoading) {
      // Fire-and-forget; .catch prevents an unhandled rejection.
      void getMeetingsCredentials(undefined, undefined, {
        audience: env.EXPO_PUBLIC_AUTH0_AUDIENCE,
      }).catch((error) => {
        Sentry.logger.error(
          "auth.populate_metadata.error",
          extractErrorDetails(error),
        );
        Sentry.captureException(error);
      });
    }
  }, [isSkipAuthUser, user, isLoading, getMeetingsCredentials]);

  // Proactively refresh credentials whenever the app returns to the
  // foreground. Without this, a token that quietly expires while the app is
  // backgrounded (e.g. during a long recording) isn't noticed until whatever
  // the user's next action happens to be, which can hit a dead token even
  // with the minTtl buffer above — that buffer only helps if a
  // getCredentials() call actually happens before expiry.
  // Defaults to "active" if the native module hasn't reported a real state
  // yet (e.g. in tests, where AppState is mocked and currentState isn't
  // necessarily a string), so we never spuriously treat the very first
  // "change" event as a background -> active transition.
  const appStateRef = useRef<string>(
    typeof AppState.currentState === "string"
      ? AppState.currentState
      : "active",
  );
  useEffect(() => {
    if (isSkipAuthUser || !user) return;

    const subscription = AppState.addEventListener(
      "change",
      (next: AppStateStatus) => {
        if (
          appStateRef.current.match(/inactive|background/) &&
          next === "active"
        ) {
          void getMeetingsCredentials(undefined, ACCESS_TOKEN_MIN_TTL_SECONDS, {
            audience: env.EXPO_PUBLIC_AUTH0_AUDIENCE,
          }).catch((error) => {
            Sentry.logger.error(
              "auth.foreground_refresh.error",
              extractErrorDetails(error),
            );
            Sentry.captureException(error);
          });
        }
        appStateRef.current = next;
      },
    );

    return () => subscription?.remove();
  }, [isSkipAuthUser, user, getMeetingsCredentials]);

  useEffect(() => {
    if (isSkipAuthUser) {
      Sentry.setUser({ email: "skip-auth-user" });
      return;
    }
    if (user?.email) {
      Sentry.setUser({ email: user.email });
    } else {
      Sentry.setUser(null);
    }
  }, [user?.email, isSkipAuthUser]);

  if (isSkipAuthUser) {
    return (
      <UserContext.Provider
        value={{
          isLoading: false,
          stateCode: "US_NE",
          isSkipAuthUser: true,
          // Agency configs are loaded asynchronously via AgencyConfigContext (which lives inside
          // the tRPC provider, below UserContextProvider in the tree). Skip-auth state selection
          // is still enabled via isSkipAuthUser, so this can safely be empty here.
          recidivizAllowedStates: [],
          hasSupervisionAccess: true,
          hasFacilitiesAccess: true,
          hasSupervisionAssistantAccess: true,
          hasFacilitiesAssistantAccess: true,
          hasCasePlanningAssistantAccess: true,
          onLogout: () => Promise.resolve(),
          getCredentials: getMeetingsCredentials,
          getApiCredentials: getApiCredentialsWithReauth,
          isRecidivizUser: true,
          featureVariants: undefined,
          email: "staff-email-1@example.com",
          name: "Unauthenticated Staff",
          segmentId: undefined,
          intercomId: undefined,
          intercomJwt: undefined,
          intercomJwtIos: undefined,
          intercomJwtAndroid: undefined,
        }}
      >
        {children}
      </UserContext.Provider>
    );
  }

  const userAppMetadata =
    user?.[`https://dashboard.recidiviz.org/app_metadata`];

  const isRecidiviz = userAppMetadata?.stateCode === "recidiviz";
  let allowedStateCodes;
  if (isRecidiviz) {
    allowedStateCodes = userAppMetadata?.allowedStates ?? [];
  } else if (userAppMetadata?.stateCode) {
    allowedStateCodes = [userAppMetadata.stateCode];
  } else {
    allowedStateCodes = [];
  }

  const featureVariants =
    userAppMetadata?.featureVariants ?? ({} as FeatureVariantRecord);

  const routes = userAppMetadata?.routes as Record<string, boolean> | undefined;
  return (
    <UserContext.Provider
      value={{
        // If user exists but app_metadata hasn't loaded yet, keep showing loading state
        isLoading: isLoading || (!!user && !userAppMetadata),
        stateCode: userAppMetadata?.stateCode,
        name: user?.name,
        email: user?.email,
        isSkipAuthUser: false,
        recidivizAllowedStates: allowedStateCodes,
        hasSupervisionAccess: isRecidiviz || !!routes?.["meetingsSupervision"],
        hasFacilitiesAccess: isRecidiviz || !!routes?.["meetingsFacilities"],
        hasSupervisionAssistantAccess:
          isRecidiviz ||
          !!routes?.["workflowsSupervision"] ||
          !!routes?.["insights"],
        hasFacilitiesAssistantAccess:
          isRecidiviz || !!routes?.["workflowsFacilities"],
        hasCasePlanningAssistantAccess: isRecidiviz || !!routes?.["cpa"],
        onLogout: async () => {
          try {
            await saveMeetingAndSignOut(async () => {
              await clearSession();
              logoutIntercom();
            });
          } catch (error) {
            // On iOS, logout shows a system "wants to use ... to Sign In"
            // prompt; dismissing it leaves the user signed in, so it is not
            // an error.
            if (isUserCancelled(error)) return;
            throw error;
          }
        },
        getCredentials: getMeetingsCredentials,
        getApiCredentials: getApiCredentialsWithReauth,
        isRecidivizUser: isRecidiviz,
        featureVariants,
        segmentId: userAppMetadata?.segmentId,
        intercomId: userAppMetadata?.intercomId,
        intercomJwt: userAppMetadata?.intercomJwt,
        intercomJwtIos: userAppMetadata?.intercomJwtIos,
        intercomJwtAndroid: userAppMetadata?.intercomJwtAndroid,
      }}
    >
      {children}
    </UserContext.Provider>
  );
};

export const useUserContext = () => {
  const context = useContext(UserContext);
  if (context === undefined) {
    throw new Error("useUserContext must be used within a UserContextProvider");
  }
  return context;
};
