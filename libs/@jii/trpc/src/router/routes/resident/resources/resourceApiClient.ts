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
import {
  organizationApiSchema,
  OrganizationDetail,
  organizationDetailApiSchema,
  OrganizationSummary,
} from "./types";

type ResourceApiParams = {
  origin: string;
  // The Resource API's two-letter state code, e.g. "NY" for US_NYC
  apiStateCode: string;
};

// Maps state codes to Resource API params.
const RESOURCES_CONFIG: Record<string, ResourceApiParams> = {
  US_NYC: { origin: "NYC_CONNECTIONS", apiStateCode: "NY" },
  US_MA: { origin: "CURATED", apiStateCode: "MA" },
  US_ID: { origin: "CURATED", apiStateCode: "ID" },
};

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

async function requestFailedError(res: Response) {
  const responseBody = await res.text();
  return new TRPCError({
    code: "INTERNAL_SERVER_ERROR",
    message: "Resource API request failed",
    cause: new Error(`${res.status} — ${responseBody.slice(0, 5000)}`),
  });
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
}: ResourceApiParams): Promise<OrganizationSummary[]> {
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

function noResourcesConfigured(stateCode: string) {
  return new TRPCError({
    code: "NOT_FOUND",
    message: `No resources configured for ${stateCode}`,
  });
}

export const resourceApiClient = {
  getOrganizations: (stateCode: string): Promise<OrganizationSummary[]> => {
    const fetcher = cachedFetchersByState[stateCode];
    if (!fetcher) {
      return Promise.reject(noResourcesConfigured(stateCode));
    }
    return fetcher();
  },
  getOrganization: (
    stateCode: string,
    organizationId: number,
  ): Promise<OrganizationDetail> => {
    const config = RESOURCES_CONFIG[stateCode];
    if (!config) {
      return Promise.reject(noResourcesConfigured(stateCode));
    }
    return fetchOrganization(organizationId, config);
  },
  getFactSheet: fetchFactSheet,
};
