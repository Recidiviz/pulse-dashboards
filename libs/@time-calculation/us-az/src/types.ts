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

import type {
  ResidentSearchRequest,
  ResidentSearchResponse,
} from "~@time-calculation/common";

/**
 * The fields of an Arizona resident the list and the resident page read. A
 * stand-in until the Time Calculation module's router serves residents; its
 * types replace these.
 */

export type UsAzResidentSortKey =
  | "NAME"
  | "ADC_NUMBER"
  | "EARLIEST_RELEASE_DATE";

export type UsAzResidentSearchRequest =
  ResidentSearchRequest<UsAzResidentSortKey>;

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

/** Whether one eligibility condition is met. */
export type UsAzConditionOutcome = "MET" | "PENDING" | "NOT_MET";

/** One condition on a release eligibility checklist. */
export type UsAzEligibilityCondition = {
  /** The condition as the checklist names it, such as "Mandatory literacy". */
  label: string;
  /** What the record shows for it, such as "Met 10/21/2026 · TABE reading 8.1". */
  result: string;
  outcome: UsAzConditionOutcome;
  /** The system the result was read from, such as "ACIS classification". */
  source: string;
};

/** The conditions one release type's eligibility rests on. */
export type UsAzEligibilityChecklist = {
  /** The checklist's title, such as "STP eligibility". */
  title: string;
  /** Who moves the open conditions along, such as "CO III". */
  owner: string;
  conditions: UsAzEligibilityCondition[];
};

/** One line of a count's worksheet, as the TCU worksheet lays the calculation out. */
export type UsAzWorksheetLine = {
  operator: "" | "+" | "−" | "=";
  label: string;
  /** The value that applies, as shown. */
  value: string;
  /** The standard track's value when the DPR track applies; otherwise null. */
  standardValue: string | null;
  /** The ISO date a date line produces; null for a line of days. */
  date: string | null;
  /** ACIS's ISO date for a date line, or null when ACIS has none to compare. */
  acisDate: string | null;
  /** Whether the line is a result, drawn bold on a tinted ground. */
  isTotal: boolean;
};

/**
 * One event in a count's earning history, with the days of the span that
 * ended on it and the dates the count held after it.
 */
export type UsAzLedgerEvent = {
  date: string;
  /** What happened, such as "Ticket 25-000417 · DHO: Class 3 for 180 days". */
  label: string;
  /** The days from the previous event; null on the sentence begin row. */
  eventDays: number | null;
  /** The days of the span served under Class III; null on the sentence begin row. */
  classIiiDays: number | null;
  /** The days of the span that earned credits; null on the sentence begin row. */
  earningDays: number | null;
  /** The credit days a sanction on this event forfeited; null when none. */
  creditsForfeited: number | null;
  /** The count's ISO CSBD after the event, or null when none applies. */
  csbdDate: string | null;
  /** The count's ISO earned release date after the event. */
  earnedReleaseDate: string;
  /** Whether this is the closing row: the as-of date or the count's completion. */
  isFinal: boolean;
};

/** What the disciplinary hearing officer (DHO) decided on a ticket. */
export type UsAzHearingOutcome = {
  /** The ISO date of the hearing, when the Class III period starts. */
  date: string;
  classIiiDays: number;
  /** How the Class III period runs against the others, as ACIS words it, such as "Consecutive". */
  classIiiRuns: string;
  forfeitedDays: number;
};

/** A disciplinary ticket applied to a count. */
export type UsAzDisciplinaryTicket = {
  number: string;
  violationDate: string;
  /** The violation's severity, as ACIS words it: "Major" or "Minor". */
  severity: string;
  /** The hearing's outcome, or null while the hearing is pending. */
  hearing: UsAzHearingOutcome | null;
  /** The restored days and the ISO date of the restoration, or null. */
  restoration: { days: number; date: string } | null;
  rescindedDays: number;
};

/** Whether a count earns credits on a day, and if not, why. */
export type UsAzEarningStatus =
  | "EARNING"
  | "CLASS_III"
  | "SUPERVISION"
  | "VIOLATOR";

/** A run of days a count spent under one earning status. */
export type UsAzEarningPeriod = {
  startDate: string;
  endDateExclusive: string;
  status: UsAzEarningStatus;
  /** What put the count in this status, such as "25-000417 · major violation"; null when nothing did. */
  trigger: string | null;
  /** Whether the period runs to the as-of date, so it ended with the walk, not with a status change. */
  isOngoing: boolean;
};

/** One count of the resident's sentence, as the Current sentences section lists it. */
export type UsAzSentenceCount = {
  number: number;
  offense: string;
  /** The A.R.S. section, such as "13-1507". */
  statute: string;
  /** The felony class, as ACIS words it, such as "Class 3". */
  felonyClass: string;
  caseNumber: string;
  /** How the count relates to the others, such as "Consecutive to Count 1". */
  relationship: string;
  /** The sentencing era, such as "TIS C". */
  sentencingEra: string;
  isEightyFivePercent: boolean;
  /** Whether the drug possession release track applies to this count. */
  isDpr: boolean;
  offenseDate: string;
  dateSentenced: string;
  /** The ISO date the count begins, projected for a count that has not started. */
  beginDate: string;
  termDays: number;
  /** The term as the order states it, such as "1 year 6 months". */
  termDescription: string;
  jailCreditDays: number;
  /** The jail credit days ACIS holds when they differ from the order; otherwise null. */
  acisJailCreditDays: number | null;
  /** The community supervision term in days; null when it is not imposed. */
  communitySupervisionDays: number | null;
  /** The count's own release dates. Null for a date that does not apply. */
  dates: Record<UsAzDateKey, string | null>;
  /** The standard track's ISO ERCD when the DPR track applies; otherwise null. */
  standardEarnedReleaseCreditDate: string | null;
  /** The worksheet lines, in the order the worksheet lists them. */
  worksheet: UsAzWorksheetLine[];
  /** The earning events in date order. Empty for a count that has not started. */
  events: UsAzLedgerEvent[];
  /** The tickets applied to the count, in number order. */
  tickets: UsAzDisciplinaryTicket[];
  /** The earning periods in date order. Empty for a count that has not started. */
  earningPeriods: UsAzEarningPeriod[];
};

/**
 * The order the counts are served in: each stage holds the counts served
 * together, and the stages run one after another.
 */
export type UsAzSentenceStructure = {
  stages: number[][];
  controllingCount: number;
};

export type UsAzCurrentSentences = {
  structure: UsAzSentenceStructure;
  /** The counts, in number order. */
  counts: UsAzSentenceCount[];
};

/** The kind of change a recalculation history entry records. */
export type UsAzHistoryEntryKind =
  | "ELIGIBILITY"
  | "CREDITS"
  | "DISCIPLINE"
  | "SENTENCE"
  | "COURT_DOCUMENT"
  | "VIOLATOR"
  | "RELEASE";

/** One change to the resident's dates, as the Recalculation history section lists it. */
export type UsAzHistoryEntry = {
  /** The ISO date of the change. */
  date: string;
  kind: UsAzHistoryEntryKind;
  /** What changed, such as "20 days restored · ticket 26-003105". */
  summary: string;
  /**
   * The dates the change moved, one line each as the section prints them,
   * such as "ERCD: 06/15/2030 → 05/26/2030 (−20 days)" or "ERCD set: 04/01/2030".
   */
  changes: string[];
  /** Who made the change, such as "A. Tester", or null when the system recorded it. */
  actor: string | null;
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
  /**
   * The eligibility checklists, in the order the page lists them. Empty for a
   * violator, whose early release does not apply.
   */
  eligibility: UsAzEligibilityChecklist[];
  sentences: UsAzCurrentSentences;
  /** Every change to the resident's dates, newest first. */
  history: UsAzHistoryEntry[];
};

export type UsAzResidentSearchResponse =
  ResidentSearchResponse<UsAzResidentSummary>;
