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

import { captureException } from "@sentry/node";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { createCachedCall } from "../../../../helpers/createCachedCall";
import { ResourceApiParams, RESOURCES_CONFIG } from "./config";
import {
  contactDetailsHiddenError,
  omitAddresses,
  requestFailedError,
  resourcesNotConfiguredError,
  toCityOnlyLocations,
} from "./helpers";
import {
  organizationApiSchema,
  OrganizationDetail,
  organizationDetailApiSchema,
  OrganizationSummary,
  OrganizationSummaryWithAddresses,
} from "./types";

function getApiConfig() {
  const baseUrl = process.env["RESOURCE_API_BASE_URL"];
  const apiKey = process.env["RESOURCE_API_KEY"];

  if (!baseUrl || !apiKey) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Resource API is not configured",
    });
  }

  return { baseUrl, apiKey };
}

async function request(path: string, body: unknown): Promise<unknown> {
  const { baseUrl, apiKey } = getApiConfig();

  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "X-API-Key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw await requestFailedError(res);
  }

  return res.json();
}

/** Returns the organization's fact sheet PDF, base64-encoded to fit in JSON. */
async function fetchFactSheet(organizationId: number): Promise<string> {
  const { baseUrl, apiKey } = getApiConfig();

  const res = await fetch(
    `${baseUrl}/api/v1/organizations/${organizationId}/fact-sheet`,
    { headers: { "X-API-Key": apiKey } },
  );

  if (res.status === 404) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Fact sheet not found",
    });
  }
  if (!res.ok) {
    throw await requestFailedError(res);
  }

  return Buffer.from(await res.arrayBuffer()).toString("base64");
}

async function fetchOrganizations({
  origin,
  apiStateCode,
}: ResourceApiParams): Promise<OrganizationSummaryWithAddresses[]> {
  const rawResponse = await request("/api/v1/organizations", {
    origin,
    state_code: apiStateCode,
  });
  // One malformed organization is dropped and reported rather than failing the
  // whole list
  return z
    .array(z.unknown())
    .parse(rawResponse)
    .flatMap((rawOrganization) => {
      const result = organizationApiSchema.safeParse(rawOrganization);
      if (result.error) {
        captureException(result.error);
        return [];
      }
      return [result.data];
    });
}

async function fetchOrganization(
  id: number,
  { apiStateCode }: ResourceApiParams,
): Promise<OrganizationDetail> {
  const rawResponse = await request("/api/v1/organization", {
    id,
    state_code: apiStateCode,
  });
  const result = organizationDetailApiSchema.safeParse(rawResponse);
  if (result.error) {
    captureException(result.error);
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Could not parse organization",
      cause: result.error,
    });
  }
  return result.data;
}

const cachedFetchersByState = Object.fromEntries(
  Object.entries(RESOURCES_CONFIG).map(([stateCode, config]) => [
    stateCode,
    createCachedCall(() => fetchOrganizations(config), 60 * 60),
  ]),
);

export const resourceApiClient = {
  getOrganizations: (stateCode: string): Promise<OrganizationSummary[]> => {
    const config = RESOURCES_CONFIG[stateCode];
    const fetcher = cachedFetchersByState[stateCode];
    if (!fetcher) {
      return Promise.reject(resourcesNotConfiguredError(stateCode));
    }
    if (config.hideContactDetails) {
      return Promise.reject(contactDetailsHiddenError(stateCode));
    }
    return fetcher().then(omitAddresses);
  },
  getCityOnlyLocations: (stateCode: string) => {
    const fetcher = cachedFetchersByState[stateCode];
    if (!fetcher) {
      return Promise.reject(resourcesNotConfiguredError(stateCode));
    }
    return fetcher().then(toCityOnlyLocations);
  },
  getOrganization: (
    stateCode: string,
    organizationId: number,
  ): Promise<OrganizationDetail> => {
    const config = RESOURCES_CONFIG[stateCode];
    if (!config) {
      return Promise.reject(resourcesNotConfiguredError(stateCode));
    }
    if (config.hideContactDetails) {
      return Promise.reject(contactDetailsHiddenError(stateCode));
    }
    return fetchOrganization(organizationId, config);
  },
  getFactSheet: fetchFactSheet,
};
