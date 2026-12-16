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

import "../../global.css";
import "./nativewind-interop";

import { PortalHost } from "@rn-primitives/portal";
import * as Sentry from "@sentry/react-native";
import React from "react";
import { Auth0Provider } from "react-native-auth0";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";

import { PrPreviewProvider } from "~@meetings/app/features/pr-preview";
import {
  getCredentialsFailedCause,
  offlineTransport,
  sentryDsn,
  sentryRelease,
  useSentryAppLifecycle,
} from "~@meetings/app/shared/lib/monitoring";

import { env } from "../shared/config";
import { AUTH0_SCOPE } from "../shared/lib/auth";
import { SnackbarProvider } from "../shared/ui/Snackbar";
import AppErrorBoundary from "./AppErrorBoundary";
import AppNavigator from "./navigation/AppNavigator";

// Strip URL hash fragments before sending to Sentry to prevent OAuth token leakage.
function sanitizeUrl(url: string): string {
  try {
    const urlObj = new URL(url);
    urlObj.hash = "";
    return urlObj.toString();
  } catch {
    // If URL parsing fails, attempt basic string replacement as fallback
    return url.replace(/#.*$/, "");
  }
}

Sentry.init({
  dsn: sentryDsn,
  // Local development stays out of Sentry, where it would otherwise create a
  // release that looks like the project's latest. If you turn this back on
  // locally, also set EXPO_PUBLIC_SENTRY_RELEASE to a fixed name such as
  // "development"; otherwise the SDK invents one from the app name and version.
  enabled: env.EXPO_PUBLIC_SENTRY_ENV !== "development",
  environment: env.EXPO_PUBLIC_SENTRY_ENV,
  release: sentryRelease,
  // Web-only: cache events that fail while offline and replay on reconnect.
  // Undefined on native, which keeps the SDK's built-in offline caching.
  transport: offlineTransport,
  tracesSampleRate: 1,
  // Without this the SDK propagates trace headers to every request on native,
  // but only to same-origin ones on web, which drops them on the cross-origin server
  tracePropagationTargets: [env.EXPO_PUBLIC_SERVER_URL],
  profilesSampleRate: 0,
  // Adds more context data to events (IP address, cookies, user, etc.)
  // For more information, visit: https://docs.sentry.io/platforms/react-native/data-management/data-collected/
  sendDefaultPii: true,
  enableLogs: true,
  beforeSend(event, hint) {
    // Split web GetCredentialsFailed events by their underlying cause
    const credentialsFailedCause = getCredentialsFailedCause(
      hint.originalException,
    );
    if (credentialsFailedCause) {
      event.fingerprint = ["{{ default }}", credentialsFailedCause];
      event.tags = { ...event.tags, auth0_cause: credentialsFailedCause };
    }

    // Expo native-module errors (e.g. expo-audio, expo-file-system) can share a
    // single CodedError stack frame and get merged, so also group by `code`.
    const error = hint.originalException;
    if (
      error instanceof Error &&
      "code" in error &&
      typeof error.code === "string" &&
      !event.fingerprint?.length
    ) {
      event.fingerprint = ["{{ default }}", error.code];
      // The SDK doesn't send `code`, so tag it to make these errors filterable.
      event.tags = { ...event.tags, expo_error_code: error.code };
    }

    if (event.request?.url) {
      event.request.url = sanitizeUrl(event.request.url);
    }

    if (event.breadcrumbs) {
      event.breadcrumbs = event.breadcrumbs.map((breadcrumb) => {
        if (!breadcrumb.data) return breadcrumb;
        const data = { ...breadcrumb.data };
        if (data["url"]) data["url"] = sanitizeUrl(data["url"]);
        if (data["to"]) data["to"] = sanitizeUrl(data["to"]);
        if (data["from"]) data["from"] = sanitizeUrl(data["from"]);
        return { ...breadcrumb, data };
      });
    }

    if (event.contexts?.["browser"]?.["url"]) {
      event.contexts["browser"]["url"] = sanitizeUrl(
        event.contexts["browser"]["url"] as string,
      );
    }

    return event;
  },
});

// @ts-expect-error BigInt may not have toJSON in all environments
// eslint-disable-next-line no-extend-native
BigInt.prototype.toJSON = function () {
  const int = Number.parseInt(this.toString());
  return Number.isNaN(int) ? this.toString() : int;
};

const App = () => {
  useSentryAppLifecycle();
  return (
    <GestureHandlerRootView>
      <KeyboardProvider>
        <SnackbarProvider>
          <Auth0Provider
            domain={env.EXPO_PUBLIC_AUTH0_DOMAIN}
            clientId={env.EXPO_PUBLIC_AUTH0_CLIENT_ID}
            // Credentials saved before react-native-auth0 6 are DPoP-bound, and
            // reading them with DPoP off fails with DPOP_NOT_CONFIGURED, which
            // would strand every logged-in user.
            useDPoP
            // These are web-only props (WebAuth0Options), not in the shared
            // Auth0Options type, but read by WebAuth0Client on web and ignored
            // on native.
            {...{
              useRefreshTokens: true,
              // Lets getApiCredentials get a token for another API (case
              // triage) from the Meetings refresh token.
              useMrrt: true,
              cacheLocation: "localstorage",
              legacySameSiteCookie: false,
              audience: env.EXPO_PUBLIC_AUTH0_AUDIENCE,
              scope: AUTH0_SCOPE,
            }}
          >
            <PrPreviewProvider>
              <AppErrorBoundary>
                <AppNavigator />
              </AppErrorBoundary>
            </PrPreviewProvider>
          </Auth0Provider>
        </SnackbarProvider>
        <PortalHost />
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
};

export default Sentry.wrap(App);
