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

import { useSuspenseQuery } from "@tanstack/react-query";
import { isTRPCClientError } from "@trpc/client";
import { format } from "date-fns";

import { useModuleTrpcQuerier } from "~trpc-client-utils";

// React Query's own default for queries in the browser.
const MAX_RETRIES = 3;

/**
 * Whether a failed classification query tries again. A 4xx answer, such as
 * NOT_FOUND or FORBIDDEN, would only come back the same, so it doesn't.
 */
export function shouldRetryClassificationQuery(
  failureCount: number,
  error: unknown,
): boolean {
  const httpStatus = isTRPCClientError(error)
    ? error.data?.httpStatus
    : undefined;
  if (httpStatus !== undefined && httpStatus < 500) return false;
  return failureCount < MAX_RETRIES;
}

/** Whether error is the module's NOT_FOUND answer. */
export function isNotFoundError(error: unknown): boolean {
  return isTRPCClientError(error) && error.data?.code === "NOT_FOUND";
}

/** Suspends on a resident's completed classifications, newest first. */
export function usePastClassificationList(personExternalId: string) {
  const querier = useModuleTrpcQuerier("Classification");
  return useSuspenseQuery(
    querier.listForResident.queryOptions(
      { personExternalId },
      { retry: shouldRetryClassificationQuery },
    ),
  );
}

/** One completed classification, including its formData. */
export type PastClassification = ReturnType<
  typeof usePastClassification
>["data"];

/** Suspends on one completed classification, including its formData. */
export function usePastClassification(id: string) {
  const querier = useModuleTrpcQuerier("Classification");
  return useSuspenseQuery(
    querier.getById.queryOptions(
      { id },
      { retry: shouldRetryClassificationQuery },
    ),
  );
}

/**
 * Formats an assessmentDate. It is a calendar date that arrives as UTC
 * midnight, so it is read in UTC to avoid showing the day before.
 */
export function formatAssessmentDate(date: Date): string {
  return format(
    new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
    "MMM d, yyyy",
  );
}
