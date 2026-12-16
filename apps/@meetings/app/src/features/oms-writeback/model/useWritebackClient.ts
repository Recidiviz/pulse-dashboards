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
  ACCESS_TOKEN_MIN_TTL_SECONDS,
  useUserContext,
} from "~@meetings/app/entities/user";
import { env } from "~@meetings/app/shared/config";

import { createWritebackClient } from "../api/client";
import type { WritebackClient } from "../api/types";

/**
 * Returns the OMS writeback client, or undefined when this build has no case
 * triage URL or audience.
 */
export function useWritebackClient(): WritebackClient | undefined {
  const { getApiCredentials } = useUserContext();

  const baseUrl = env.EXPO_PUBLIC_CASE_TRIAGE_API_URL;
  const audience = env.EXPO_PUBLIC_CASE_TRIAGE_AUDIENCE;
  if (!baseUrl || !audience) return undefined;
  return createWritebackClient({
    baseUrl,
    getAccessToken: async () =>
      (
        await getApiCredentials(
          audience,
          undefined,
          ACCESS_TOKEN_MIN_TTL_SECONDS,
        )
      )?.accessToken,
  });
}
