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

/**
 * The fields of an Arizona resident the list and the resident page read. A
 * stand-in until the Time Calculation module's router serves residents; its
 * types replace these.
 */

export type UsAzResidentSortKey =
  | "NAME"
  | "ADC_NUMBER"
  | "EARLIEST_RELEASE_DATE";

export type UsAzSortDirection = "ASC" | "DESC";

export type UsAzResidentSearchRequest = {
  query: string;
  sortKey: UsAzResidentSortKey;
  sortDirection: UsAzSortDirection;
  page: number;
};

/** The release date kinds, as ACIS abbreviates them. */
export type UsAzDateKey = "STP" | "CSBD" | "ERCD" | "CSED" | "SED";

export type UsAzReleaseStatus =
  | "ELIGIBLE"
  | "TENTATIVE"
  | "NOT_ELIGIBLE"
  | "CALCULATED"
  | "PROJECTED_RELEASE"
  | "RELEASED"
  | "PASSED"
  | "NOT_APPLICABLE";

export type UsAzCalculationStatus =
  | "CALCULATED"
  | "CALCULATION_ERROR"
  | "NOT_YET_CALCULATED"
  | "NOT_APPLICABLE";

export type UsAzFullName = { givenNames: string; surname: string };

/**
 * The release the module picks as the resident's earliest from the
 * calculation's dates. Its date equals that row's date; the module is the
 * source of truth for which row that is. It adds the DPR label, the tentative
 * note, and how firm the release is, which the rows do not carry.
 */
export type UsAzEarliestRelease = {
  type: UsAzDateKey;
  isDpr: boolean;
  label: string;
  /** An ISO date, or null when no release date applies yet. */
  date: string | null;
  status: UsAzReleaseStatus;
  note: string;
};

export type UsAzResidentSummary = {
  pseudonymizedId: string;
  fullName: UsAzFullName;
  adcNumber: string;
  complex: string;
  unit: string;
  calculationStatus: UsAzCalculationStatus;
  earliestRelease: UsAzEarliestRelease;
  reviewReason: string;
};

/** A label and the text shown beside it. */
export type UsAzLabeledValue = { label: string; value: string };

/** A resident returned to prison from community supervision. */
export type UsAzViolatorStatus = {
  text: string;
  /** ISO dates. */
  revokedOn: string;
  returnedOn: string;
  countNumber: number;
};

/** Counts and summaries of what is waiting on TCU before a recalculation. */
export type UsAzPendingItems = {
  disciplinary: number;
  forfeitures: string;
  restorations: string;
};

/** One release date in the sentence calculation table. */
export type UsAzCalculatedDate = {
  key: UsAzDateKey;
  label: string;
  /** How the date is derived, as shown under the label, such as "CSBD − 90 days". */
  derivation: string;
  status: UsAzReleaseStatus;
  /** Our date as an ISO date, or null when the date does not apply. */
  date: string | null;
  /**
   * The standard track's ISO date when the drug possession release track
   * applies and date holds the DPR date; otherwise null.
   */
  standardDate: string | null;
  /**
   * ACIS's ISO date for the track that applies, the DPR date when DPR
   * applies, or null when ACIS has none to compare.
   */
  acisDate: string | null;
};

/** The sentence calculation section: the release dates and when they were computed. */
export type UsAzSentenceCalculation = {
  /** The ISO date the dates were last calculated. */
  calculatedAsOf: string;
  /** The ISO date the resident's record was last synced from ACIS. */
  acisSyncedDate: string;
  /** Whether the drug possession release track applies, which adds the DPR column. */
  isDprApplied: boolean;
  /** The dates, in the order the table lists them. */
  dates: UsAzCalculatedDate[];
};

/** A resident as the resident page shows them: the summary plus the page's sections. */
export type UsAzResidentDetail = UsAzResidentSummary & {
  custody: string;
  internalRiskLevel: string;
  /** Mandatory literacy status, as ACIS words it. */
  literacy: string;
  /** Null when the resident is not a violator. */
  violator: UsAzViolatorStatus | null;
  pending: UsAzPendingItems;
  /** The release audit items, in the order the info card lists them. */
  releaseAudit: UsAzLabeledValue[];
  /** Further resident facts, in the order the info card lists them. */
  details: UsAzLabeledValue[];
  calculation: UsAzSentenceCalculation;
};

export type UsAzResidentSearchResponse = {
  residents: UsAzResidentSummary[];
  totalCount: number;
  page: number;
  pageSize: number;
  /** The ISO date the residents' data was last synced from ACIS. */
  lastSyncedDate: string;
};
