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

import {
  type Auth0ClientOptions,
  createAuth0Client,
  type User,
} from "@auth0/auth0-spa-js";

/** The Auth0 app_metadata state codes that may view a gated build. */
export const ALLOWED_STATE_CODES = ["RECIDIVIZ", "US_CO"];

/** What the gate shows: the page, a wait while Auth0 answers, or a reason. */
export type GateState =
  | { status: "checking" }
  | { status: "allowed" }
  | { status: "denied"; message: string };

export const NOT_CONFIGURED_MESSAGE = "Sign-in isn't set up for this build.";
export const NOT_ALLOWED_MESSAGE = "Your account can't view this page.";

function stateCodeOf(user: User | undefined): string | undefined {
  const namespace =
    import.meta.env.VITE_US_CO_PUBLIC_CALENDAR_AUTH0_METADATA_NAMESPACE ?? "";
  const appMetadata: unknown = user?.[`${namespace}app_metadata`];
  if (typeof appMetadata !== "object" || appMetadata === null) return;
  const { stateCode } = appMetadata as { stateCode?: unknown };
  return typeof stateCode === "string" ? stateCode.toUpperCase() : undefined;
}

/**
 * Signs the visitor in with Auth0, following public-pathways' flow: finish a
 * redirect back from Auth0 if the URL carries one, send a signed-out visitor
 * to Auth0 (answering "checking", since the page is leaving), and allow a
 * signed-in user whose state code is in ALLOWED_STATE_CODES.
 */
export async function authorize(
  settings: Auth0ClientOptions | undefined,
): Promise<GateState> {
  if (!settings) return { status: "denied", message: NOT_CONFIGURED_MESSAGE };

  const auth0 = await createAuth0Client({
    ...settings,
    refreshTokenMode: "offline",
  });
  try {
    const query = new URLSearchParams(window.location.search);
    const error = query.get("error");
    if (error) {
      return {
        status: "denied",
        message: query.get("error_description") ?? error,
      };
    }
    if (query.has("code") && query.has("state")) {
      const { appState } = await auth0.handleRedirectCallback<{
        targetUrl?: string;
      }>();
      // Auth0's code and state work once, so drop them from the address.
      window.history.replaceState(
        {},
        document.title,
        appState?.targetUrl ??
          `${window.location.origin}${window.location.pathname}`,
      );
    }
  } catch (caught) {
    // A stale callback address (from history or a refresh) fails Auth0's
    // state check; signing in again replaces it.
    if (caught instanceof Error && caught.message === "Invalid state") {
      await auth0.loginWithRedirect();
      return { status: "checking" };
    }
    throw caught;
  }

  if (!(await auth0.isAuthenticated())) {
    await auth0.loginWithRedirect({
      appState: { targetUrl: window.location.href },
    });
    return { status: "checking" };
  }

  const stateCode = stateCodeOf(await auth0.getUser());
  return stateCode && ALLOWED_STATE_CODES.includes(stateCode)
    ? { status: "allowed" }
    : { status: "denied", message: NOT_ALLOWED_MESSAGE };
}
