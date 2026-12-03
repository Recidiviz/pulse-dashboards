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
  createGcsObjectReader,
  createGcsResidentSource,
} from "../residents/gcsResidentSource";
import { createInMemoryResidentSource } from "../residents/inMemoryResidentSource";
import { createResidentRouter } from "../residents/residents.router";
import type { ResidentSource } from "../residents/residents.types";
import {
  usNvFixtureLastSyncedDate,
  usNvFixtureResidents,
} from "./fixtures/residents";
import {
  UsNvResidentDetail,
  usNvResidentDetailSchema,
  UsNvResidentSortKey,
  usNvResidentSortKeys,
  UsNvResidentSummary,
  usNvResidentSummarySchema,
} from "./residents.schema";

type TrackedDate = NonNullable<
  UsNvResidentDetail["preSb413Dates"]
>["paroleEligibilityDate"];

/** Returns the list's copy of trackedDate, without its derivation. */
function toListDate(
  trackedDate: TrackedDate | undefined,
): UsNvResidentSummary["paroleEligibilityDate"] {
  return {
    date: trackedDate?.date ?? null,
    isNotApplicable: trackedDate?.isNotApplicable ?? false,
  };
}

/**
 * Returns the row the resident list shows. Its dates are OSM's pre-SB 413
 * dates, and a resident without sentence data has no sentencing regime.
 */
export function toUsNvResidentSummary(
  resident: UsNvResidentDetail,
): UsNvResidentSummary {
  const hasSentenceData =
    resident.calculationStatus === "CALCULATED" ||
    resident.calculationStatus === "CALCULATION_ERROR";
  return {
    pseudonymizedId: resident.pseudonymizedId,
    fullName: resident.fullName,
    ndocId: resident.ndocId,
    bookingNumber: resident.bookingNumber,
    imprisonmentStatus: resident.imprisonmentStatus,
    calculationStatus: resident.calculationStatus,
    sentencingRegime: hasSentenceData ? "CLASSICAL" : null,
    paroleEligibilityDate: toListDate(
      resident.preSb413Dates?.paroleEligibilityDate,
    ),
    maxDischargeDate: toListDate(resident.preSb413Dates?.maxDischargeDate),
  };
}

/** Returns the value resident sorts by under sortKey, or null when they have none. */
function sortValue(
  resident: UsNvResidentDetail,
  sortKey: UsNvResidentSortKey,
): string | number | null {
  const summary = toUsNvResidentSummary(resident);
  switch (sortKey) {
    case "NAME":
      return `${summary.fullName.surname} ${summary.fullName.givenNames}`;
    // NDOC IDs and booking numbers are digits, so they sort as numbers.
    // TODO(NV-128): Validate on the server that both IDs are purely numeric,
    // since Number() turns any other ID into NaN and breaks the sort.
    case "NDOC_ID":
      return Number(summary.ndocId);
    case "BOOKING_NUMBER":
      return Number(summary.bookingNumber);
    case "PAROLE_ELIGIBILITY_DATE":
      return summary.paroleEligibilityDate.date;
    case "MAX_DISCHARGE_DATE":
      return summary.maxDischargeDate.date;
    case "SENTENCING_REGIME":
      return summary.sentencingRegime;
    case "IMPRISONMENT_STATUS":
      return summary.imprisonmentStatus;
  }
}

/** The environment variable naming the residents file, such as gs://bucket/us_nv/residents.json. */
export const US_NV_RESIDENTS_GCS_URI_ENV =
  "TIME_CALCULATION__US_NV_RESIDENTS_GCS_URI";

const listOptions = {
  toSummary: toUsNvResidentSummary,
  searchableFields: (r: UsNvResidentDetail) => [
    `${r.fullName.givenNames} ${r.fullName.surname}`,
    r.ndocId,
    r.bookingNumber,
  ],
  sortValue,
};

// The deploy environments that must serve real residents, never fixtures.
const DEPLOY_ENVS_REQUIRING_RESIDENTS_FILE = ["staging", "production"];

/**
 * Returns where Nevada's residents come from: the residents file in GCS
 * that residentsGcsUri names, or the synthetic fixtures when it's unset, as
 * in local development and tests. Staging and production must set it. There,
 * an unset URI or a missing or invalid file makes every request reject
 * rather than serve the fixtures.
 *
 * @param residentsGcsUri The residents file's gs:// URI, or undefined.
 * @param deployEnv The server's DEPLOY_ENV, such as "production", or
 *   undefined.
 */
export function usNvResidentSource(
  residentsGcsUri: string | undefined,
  deployEnv: string | undefined,
): ResidentSource<
  UsNvResidentSortKey,
  UsNvResidentSummary,
  UsNvResidentDetail
> {
  // TODO(OBT-57306): Read calculated residents from Postgres once the table exists.
  if (residentsGcsUri) {
    return createGcsResidentSource({
      ...listOptions,
      reader: createGcsObjectReader(residentsGcsUri),
      detailSchema: usNvResidentDetailSchema,
    });
  }
  if (deployEnv && DEPLOY_ENVS_REQUIRING_RESIDENTS_FILE.includes(deployEnv)) {
    // Rejecting each request, rather than throwing here, keeps the server's
    // other modules up.
    const unset = new Error(
      `${US_NV_RESIDENTS_GCS_URI_ENV} must name Nevada's residents file in ${deployEnv}`,
    );
    return {
      async searchResidents() {
        throw unset;
      },
      async getResident() {
        throw unset;
      },
    };
  }
  return createInMemoryResidentSource({
    ...listOptions,
    residents: usNvFixtureResidents,
    lastSyncedDate: usNvFixtureLastSyncedDate,
  });
}

/**
 * Nevada's searchResidents and getResident, served as TimeCalculation.usNv.
 * A query matches the name, NDOC ID, or booking number.
 */
export const usNvResidentRouter = createResidentRouter({
  stateCode: "US_NV",
  sortKeys: usNvResidentSortKeys,
  summarySchema: usNvResidentSummarySchema,
  detailSchema: usNvResidentDetailSchema,
  source: usNvResidentSource(
    process.env[US_NV_RESIDENTS_GCS_URI_ENV],
    process.env["DEPLOY_ENV"],
  ),
});
