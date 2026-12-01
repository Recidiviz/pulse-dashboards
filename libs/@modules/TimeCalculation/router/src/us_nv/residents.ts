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

import { createInMemoryResidentSource } from "../residents/inMemoryResidentSource";
import { createResidentRouter } from "../residents/residents.router";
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

/**
 * Nevada's searchResidents and getResident, served as TimeCalculation.usNv.
 * A query matches the name, NDOC ID, or booking number.
 */
export const usNvResidentRouter = createResidentRouter({
  stateCode: "US_NV",
  sortKeys: usNvResidentSortKeys,
  summarySchema: usNvResidentSummarySchema,
  detailSchema: usNvResidentDetailSchema,
  // TODO(OBT-57306): Read calculated residents from Postgres once the table exists.
  source: createInMemoryResidentSource({
    residents: usNvFixtureResidents,
    lastSyncedDate: usNvFixtureLastSyncedDate,
    toSummary: toUsNvResidentSummary,
    searchableFields: (r) => [
      `${r.fullName.givenNames} ${r.fullName.surname}`,
      r.ndocId,
      r.bookingNumber,
    ],
    sortValue,
  }),
});
