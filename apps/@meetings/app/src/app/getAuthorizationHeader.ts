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

import {
  ACCESS_TOKEN_MIN_TTL_SECONDS,
  type useUserContext,
} from "~@meetings/app/entities/user";
import { env } from "~@meetings/app/shared/config";
import { extractErrorDetails } from "~@meetings/app/shared/lib/errors";

/**
 * Returns the Authorization header for a tRPC request, or an empty object when
 * Auth0 rejected the session (getCredentials resolved undefined), so the
 * request does not send "Bearer undefined". A temporary credential failure
 * rejects, which fails the request without signing the user out.
 */
export async function getAuthorizationHeader(
  getCredentials: ReturnType<typeof useUserContext>["getCredentials"],
): Promise<{ Authorization?: string }> {
  let creds;
  try {
    creds = await getCredentials(undefined, ACCESS_TOKEN_MIN_TTL_SECONDS, {
      audience: env.EXPO_PUBLIC_AUTH0_AUDIENCE,
    });
  } catch (error) {
    Sentry.logger.warn(
      "auth.request_headers.credentials_error",
      extractErrorDetails(error),
    );
    throw error;
  }
  return creds ? { Authorization: `Bearer ${creds.accessToken}` } : {};
}
