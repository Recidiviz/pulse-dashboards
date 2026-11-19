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

import type { Auth0ClientOptions } from "@auth0/auth0-spa-js";

/**
 * Whether the page sits behind Auth0 sign-in: only in staging builds, which PR
 * previews also use, so the page isn't public before launch. Production is the
 * public site, and local dev needs no Auth0 setup; both builds leave out the
 * gate and the Auth0 SDK. The gate hides the page only: the calendar API it
 * reads is anonymous in every environment.
 */
export const AUTH_GATE_ENABLED = import.meta.env.MODE === "staging";

/**
 * The Auth0 client settings for this build, or undefined when the domain or
 * client id isn't set. The gate asks for no API audience, because the page
 * calls no API that takes a token.
 */
export function getAuthSettings(): Auth0ClientOptions | undefined {
  const domain = import.meta.env.VITE_US_CO_PUBLIC_CALENDAR_AUTH0_DOMAIN;
  const clientId = import.meta.env.VITE_US_CO_PUBLIC_CALENDAR_AUTH0_CLIENT_ID;
  if (!domain || !clientId) return undefined;
  return {
    domain,
    clientId,
    authorizationParams: { redirect_uri: window.location.origin },
  };
}
