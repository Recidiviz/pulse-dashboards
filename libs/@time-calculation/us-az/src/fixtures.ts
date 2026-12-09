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
  CountFacts,
  earningPeriods,
  ledgerEvents,
  WalkInputs,
} from "./offline/offlineFixtures/ledgerEvents";
import { worksheetLines } from "./offline/offlineFixtures/worksheetLines";
import {
  UsAzCurrentSentences,
  UsAzEligibilityChecklist,
  UsAzHistoryEntry,
  UsAzResidentDetail,
  UsAzResidentSearchResponse,
  UsAzResidentSummary,
  UsAzSentenceCalculation,
  UsAzSentenceCount,
} from "./types";

/** Synthetic residents for tests. Every value is invented. */
export const residentSummaryFixture: UsAzResidentSummary = {
  pseudonymizedId: "fx-az-001",
  fullName: { givenNames: "Test", surname: "Resident" },
  adcNumber: "100001",
  complex: "ASPC-Test",
  unit: "North unit",
  calculationStatus: "CALCULATED",
  earliestRelease: {
    type: "STP",
    isDpr: false,
    label: "Standard transition (STP)",
    date: "2029-12-10",
    status: "TENTATIVE",
    note: "",
  },
  reviewReason: "Single count · fixture",
};

export const secondResidentSummaryFixture: UsAzResidentSummary = {
  ...residentSummaryFixture,
  pseudonymizedId: "fx-az-002",
  fullName: { givenNames: "Other", surname: "Person" },
  adcNumber: "100002",
  earliestRelease: {
    ...residentSummaryFixture.earliestRelease,
    type: "SED",
    label: "Sentence expiration (SED)",
    date: "2027-03-01",
    status: "PROJECTED_RELEASE",
  },
  reviewReason: "Violator · fixture",
};

export const searchResponseFixture: UsAzResidentSearchResponse = {
  residents: [residentSummaryFixture, secondResidentSummaryFixture],
  totalCount: 2,
  page: 1,
  pageSize: 10,
  lastSyncedDate: "2026-11-12",
};

/** A calculation whose every date matches ACIS, on the standard track. */
export const calculationFixture: UsAzSentenceCalculation = {
  calculatedAsOf: "2026-11-12",
  acisSyncedDate: "2026-11-12",
  isDprApplied: false,
  dates: [
    {
      key: "STP",
      label: "Standard transition (STP)",
      derivation: "CSBD − 90 days",
      status: "TENTATIVE",
      date: "2029-12-10",
      standardDate: null,
      acisDate: "2029-12-10",
    },
    {
      key: "CSBD",
      label: "Community supervision begin (CSBD)",
      derivation: "ERCD − 77 days",
      status: "ELIGIBLE",
      date: "2030-03-10",
      standardDate: null,
      acisDate: "2030-03-10",
    },
    {
      key: "ERCD",
      label: "Earned release credit (ERCD)",
      derivation: "SED − net release credits",
      status: "CALCULATED",
      date: "2030-05-26",
      standardDate: null,
      acisDate: "2030-05-26",
    },
    {
      key: "CSED",
      label: "Community supervision end (CSED)",
      derivation: "ERCD + 209 days community supervision term",
      status: "CALCULATED",
      date: "2030-12-21",
      standardDate: null,
      acisDate: "2030-12-21",
    },
    {
      key: "SED",
      label: "Sentence expiration (SED)",
      derivation: "100% of sentence",
      status: "CALCULATED",
      date: "2030-12-20",
      standardDate: null,
      acisDate: "2030-12-20",
    },
  ],
};

/** STP waits on the transition agreement; CSBD's conditions are all met. */
export const eligibilityChecklistsFixture: UsAzEligibilityChecklist[] = [
  {
    title: "STP eligibility",
    owner: "CO III",
    conditions: [
      {
        label: "Eligible offense",
        result: "Met · Count 1",
        outcome: "MET",
        source: "ACIS offense table",
      },
      {
        label: "Transition agreement signed",
        result: "Not yet signed",
        outcome: "PENDING",
        source: "CO III",
      },
    ],
  },
  {
    title: "CSBD eligibility",
    owner: "CO III",
    conditions: [
      {
        label: "Eligible offense",
        result: "Met · Count 1",
        outcome: "MET",
        source: "ACIS offense table",
      },
    ],
  },
];

/** The day the test calculation stands at, matching calculationFixture. */
const AS_OF_DATE = "2026-11-12";

/** A count with its worksheet lines, events, and earning periods built from its facts. */
function withTabs(
  count: CountFacts,
  parentCounts: number[],
  worksheetInputs: Parameters<typeof worksheetLines>[2],
  walkInputs: WalkInputs,
): UsAzSentenceCount {
  const isRoot = parentCounts.length === 0;
  return {
    ...count,
    worksheet: worksheetLines(count, parentCounts, worksheetInputs),
    events: ledgerEvents(count, isRoot, walkInputs),
    earningPeriods: earningPeriods(count, isRoot, walkInputs),
  };
}

/** A three-count sentence: a root count, then two concurrent counts consecutive to it. */
export const currentSentencesFixture: UsAzCurrentSentences = {
  structure: { stages: [[1], [2, 3]], controllingCount: 2 },
  counts: [
    withTabs(
      {
        number: 1,
        offense: "Aggravated assault",
        statute: "13-1204(A)(2)",
        felonyClass: "Class 3",
        caseNumber: "CR2025-100000-001",
        relationship: "Root · served first",
        sentencingEra: "TIS C",
        isEightyFivePercent: true,
        isDpr: false,
        offenseDate: "2026-03-13",
        dateSentenced: "2026-10-09",
        beginDate: "2026-08-23",
        termDays: 2557,
        termDescription: "7 years",
        jailCreditDays: 47,
        acisJailCreditDays: 74,
        communitySupervisionDays: 365,
        dates: {
          STP: "2032-03-09",
          CSBD: "2032-06-07",
          ERCD: "2032-08-23",
          CSED: "2033-08-23",
          SED: "2033-08-23",
        },
        standardEarnedReleaseCreditDate: null,
        tickets: [
          {
            number: "26-000100",
            violationDate: "2026-09-24",
            severity: "Minor",
            hearing: {
              date: "2026-10-01",
              classIiiDays: 30,
              classIiiRuns: "Consecutive",
              forfeitedDays: 10,
            },
            restoration: null,
            rescindedDays: 0,
          },
        ],
      },
      [],
      {
        classIiiDays: 30,
        forfeitedDays: 10,
        restoredDays: 0,
        acisDates: {
          STP: "2032-02-11",
          CSBD: "2032-05-11",
          ERCD: "2032-07-27",
          CSED: "2033-07-27",
          SED: "2033-07-27",
        },
        standardDates: null,
        violator: null,
      },
      {
        asOfDate: AS_OF_DATE,
        violator: null,
      },
    ),
    withTabs(
      {
        number: 2,
        offense: "Possession of dangerous drug",
        statute: "13-3407(A)(1)",
        felonyClass: "Class 4",
        caseNumber: "CR2025-100000-001",
        relationship: "Concurrent with Count 3 · consecutive to Count 1",
        sentencingEra: "TIS C",
        isEightyFivePercent: true,
        isDpr: false,
        offenseDate: "2026-03-13",
        dateSentenced: "2026-10-09",
        beginDate: "2032-08-23",
        termDays: 548,
        termDescription: "1 year 6 months",
        jailCreditDays: 0,
        acisJailCreditDays: null,
        communitySupervisionDays: 78,
        dates: {
          STP: "2033-06-22",
          CSBD: "2033-09-20",
          ERCD: "2033-12-06",
          CSED: "2034-02-22",
          SED: "2034-02-22",
        },
        standardEarnedReleaseCreditDate: null,
        tickets: [],
      },
      [1],
      {
        classIiiDays: 0,
        forfeitedDays: 0,
        restoredDays: 0,
        acisDates: {},
        standardDates: null,
        violator: null,
      },
      { asOfDate: AS_OF_DATE, violator: null },
    ),
    withTabs(
      {
        number: 3,
        offense: "Possession of drug paraphernalia",
        statute: "13-3415(A)",
        felonyClass: "Class 6",
        caseNumber: "CR2025-100000-001",
        relationship: "Concurrent with Count 2 · consecutive to Count 1",
        sentencingEra: "TIS C",
        isEightyFivePercent: true,
        isDpr: false,
        offenseDate: "2026-03-13",
        dateSentenced: "2026-10-09",
        beginDate: "2032-08-23",
        termDays: 365,
        termDescription: "1 year",
        jailCreditDays: 0,
        acisJailCreditDays: null,
        communitySupervisionDays: 52,
        dates: {
          STP: "2033-01-16",
          CSBD: "2033-04-16",
          ERCD: "2033-07-02",
          CSED: "2033-08-23",
          SED: "2033-08-23",
        },
        standardEarnedReleaseCreditDate: null,
        tickets: [],
      },
      [1],
      {
        classIiiDays: 0,
        forfeitedDays: 0,
        restoredDays: 0,
        acisDates: {},
        standardDates: null,
        violator: null,
      },
      { asOfDate: AS_OF_DATE, violator: null },
    ),
  ],
};

export const calculationHistoryFixture: UsAzHistoryEntry[] = [
  {
    date: "2026-10-21",
    kind: "ELIGIBILITY",
    summary: "Mandatory literacy met 10/21/2026",
    changes: ["CSBD: Not eligible → 03/10/2030"],
    actor: null,
  },
  {
    date: "2026-10-01",
    kind: "CREDITS",
    summary: "20 days restored · ticket 26-000100",
    changes: [
      "ERCD: 06/15/2030 → 05/26/2030 (−20 days)",
      "SED: 01/09/2031 → 12/20/2030 (−20 days)",
    ],
    actor: "C. Fixture",
  },
  {
    date: "2026-08-23",
    kind: "SENTENCE",
    summary: "Intake audit approved · Counts 1–3",
    changes: ["ERCD set: 06/15/2030", "SED set: 01/09/2031"],
    actor: "A. Tester",
  },
];

export const residentDetailFixture: UsAzResidentDetail = {
  ...residentSummaryFixture,
  custody: "Medium",
  internalRiskLevel: "3",
  literacy: "Yes · met 10/21/2026",
  violator: null,
  pending: { disciplinary: 0, forfeitures: "None", restorations: "None" },
  releaseAudit: [{ label: "Home plan", value: "Approved" }],
  details: [{ label: "Admission date", value: "12/02/2022" }],
  calculation: calculationFixture,
  eligibility: eligibilityChecklistsFixture,
  sentences: currentSentencesFixture,
  history: calculationHistoryFixture,
};
