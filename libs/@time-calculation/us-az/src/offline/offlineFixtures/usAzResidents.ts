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
  UsAzConditionOutcome,
  UsAzEligibilityChecklist,
  UsAzEligibilityCondition,
  UsAzResidentDetail,
  UsAzSentenceCount,
} from "../../types";
import {
  carrilloHistory,
  delgadoHistory,
  hollowayHistory,
  reyesHistory,
  ruelasHistory,
  yazzieHistory,
} from "./calculationHistory";
import {
  CountFacts,
  earningPeriods,
  ledgerEvents,
  WalkInputs,
} from "./ledgerEvents";
import { worksheetLines } from "./worksheetLines";

/** The day the offline calculation stands at, which the ledger walks to. */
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

/** The day the offline fixture claims ACIS was last synced. */
export const usAzOfflineLastSyncedDate = "2026-11-12";

/** A condition's result and outcome, in the order the checklist lists them. */
type ConditionResult = [result: string, outcome: UsAzConditionOutcome];

/** The results a resident shows for the conditions STP and CSBD share. */
type SharedConditionResults = {
  offense: ConditionResult;
  custody: ConditionResult;
  literacy: ConditionResult;
  majorViolation: ConditionResult;
  pendingViolation: ConditionResult;
  detainers: ConditionResult;
  citizenship: ConditionResult;
};

const SHARED_CONDITIONS: [
  key: keyof SharedConditionResults,
  label: string,
  source: string,
][] = [
  ["offense", "Eligible offense", "ACIS offense table"],
  ["custody", "Custody medium or lower", "ACIS classification"],
  ["literacy", "Mandatory literacy", "Education"],
  [
    "majorViolation",
    "No major violation within 6 months of release",
    "ACIS discipline",
  ],
  ["pendingViolation", "No violation pending resolution", "ACIS discipline"],
  ["detainers", "No active detainers", "ACIS detainers"],
  ["citizenship", "Citizenship", "ACIS"],
];

/**
 * The STP and CSBD checklists for one resident: both list the shared
 * conditions, and STP adds the transition agreement and the home plan.
 */
function standardChecklists({
  owner,
  shared,
  transitionAgreement,
  homePlan,
}: {
  owner: string;
  shared: SharedConditionResults;
  transitionAgreement: ConditionResult;
  homePlan: ConditionResult;
}): UsAzEligibilityChecklist[] {
  const sharedConditions: UsAzEligibilityCondition[] = SHARED_CONDITIONS.map(
    ([key, label, source]) => ({
      label,
      result: shared[key][0],
      outcome: shared[key][1],
      source,
    }),
  );
  return [
    {
      title: "STP eligibility",
      owner,
      conditions: [
        ...sharedConditions,
        {
          label: "Transition agreement signed",
          result: transitionAgreement[0],
          outcome: transitionAgreement[1],
          source: "CO III",
        },
        {
          label: "Home plan approved",
          result: homePlan[0],
          outcome: homePlan[1],
          source: "ACIS release planning",
        },
      ],
    },
    { title: "CSBD eligibility", owner, conditions: sharedConditions },
  ];
}

const NONE_MET: ConditionResult = ["None", "MET"];
const US_CITIZEN: ConditionResult = ["U.S. citizen", "MET"];

/**
 * The six synthetic residents the Arizona pages serve in offline mode. Every
 * person is invented.
 */
export const usAzOfflineResidents: UsAzResidentDetail[] = [
  {
    pseudonymizedId: "cf3b82e6",
    fullName: {
      givenNames: "Daniel",
      surname: "Reyes",
    },
    adcNumber: "312847",
    complex: "ASPC-Lewis",
    unit: "Morey unit",
    calculationStatus: "CALCULATED",
    earliestRelease: {
      type: "STP",
      isDpr: false,
      label: "Standard transition (STP)",
      date: "2029-12-10",
      status: "TENTATIVE",
      note: "Pending: Transition agreement — Not yet signed · Owner: CO III",
    },
    reviewReason:
      "Eligibility change: literacy met, custody Close → Medium · 2 consecutive counts",
    custody: "Medium (from Close 10/19/2026)",
    internalRiskLevel: "3",
    literacy: "Yes · met 10/21/2026",
    violator: null,
    pending: {
      disciplinary: 0,
      forfeitures: "None",
      restorations: "None",
    },
    releaseAudit: [
      {
        label: "Home plan",
        value: "Approved 10/20/2026 · New Freedom, Tucson",
      },
      {
        label: "Victim notification",
        value: "No victim",
      },
      {
        label: "Conditions of supervision",
        value: "Not yet presented",
      },
      {
        label: "DPR criminal history",
        value: "Does not pass · A.R.S. 13-1507 burglary 2nd degree",
      },
    ],
    details: [
      {
        label: "Admission date",
        value: "12/02/2022",
      },
      {
        label: "Citizenship",
        value: "U.S. citizen",
      },
      {
        label: "Detainers",
        value: "None",
      },
      {
        label: "Sex-offender status",
        value: "No",
      },
      {
        label: "Major program completion",
        value: "Substance use treatment · 08/2024",
      },
    ],
    calculation: {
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
    },
    sentences: {
      structure: { stages: [[1], [2]], controllingCount: 2 },
      counts: [
        withTabs(
          {
            number: 1,
            offense: "Burglary 2nd degree",
            statute: "13-1507",
            felonyClass: "Class 3",
            caseNumber: "CR2022-117465-001",
            relationship: "Root · served first",
            sentencingEra: "TIS C",
            isEightyFivePercent: true,
            isDpr: false,
            offenseDate: "2022-06-30",
            dateSentenced: "2022-11-21",
            beginDate: "2022-07-13",
            termDays: 1826,
            termDescription: "5 years",
            jailCreditDays: 131,
            acisJailCreditDays: null,
            communitySupervisionDays: 261,
            dates: {
              STP: "2026-07-07",
              CSBD: "2026-10-05",
              ERCD: "2026-12-21",
              CSED: "2027-09-08",
              SED: "2027-07-13",
            },
            standardEarnedReleaseCreditDate: null,
            tickets: [
              {
                number: "25-000417",
                violationDate: "2025-01-15",
                severity: "Major",
                hearing: {
                  date: "2025-01-22",
                  classIiiDays: 180,
                  classIiiRuns: "Consecutive",
                  forfeitedDays: 15,
                },
                restoration: null,
                rescindedDays: 0,
              },
              {
                number: "26-003105",
                violationDate: "2026-07-21",
                severity: "Minor",
                hearing: {
                  date: "2026-07-28",
                  classIiiDays: 60,
                  classIiiRuns: "Consecutive",
                  forfeitedDays: 20,
                },
                restoration: { days: 20, date: "2026-10-01" },
                rescindedDays: 0,
              },
            ],
          },
          [],
          {
            classIiiDays: 240,
            forfeitedDays: 35,
            restoredDays: 20,
            acisDates: {},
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
            offense: "Possession of dangerous drug for sale",
            statute: "13-3407(A)(2)",
            felonyClass: "Class 2",
            caseNumber: "CR2022-117465-001",
            relationship: "Consecutive to Count 1",
            sentencingEra: "TIS C",
            isEightyFivePercent: true,
            isDpr: false,
            offenseDate: "2022-06-30",
            dateSentenced: "2022-11-21",
            beginDate: "2026-12-21",
            termDays: 1461,
            termDescription: "4 years",
            jailCreditDays: 0,
            acisJailCreditDays: null,
            communitySupervisionDays: 209,
            dates: {
              STP: "2029-12-10",
              CSBD: "2030-03-10",
              ERCD: "2030-05-26",
              CSED: "2030-12-21",
              SED: "2030-12-20",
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
    },
    history: reyesHistory,
    eligibility: standardChecklists({
      owner: "CO III",
      shared: {
        offense: ["Met · Counts 1–2", "MET"],
        custody: ["Medium · changed from Close 10/19/2026", "MET"],
        literacy: ["Met 10/21/2026 · TABE reading 8.1", "MET"],
        majorViolation: ["Met · last major 01/22/2025", "MET"],
        pendingViolation: NONE_MET,
        detainers: NONE_MET,
        citizenship: US_CITIZEN,
      },
      transitionAgreement: ["Not yet signed", "PENDING"],
      homePlan: ["Approved 10/20/2026", "MET"],
    }),
  },
  {
    pseudonymizedId: "91e2f003",
    fullName: {
      givenNames: "Luis",
      surname: "Carrillo",
    },
    adcNumber: "358214",
    complex: "ASPC-Phoenix",
    unit: "Alhambra reception",
    calculationStatus: "CALCULATED",
    earliestRelease: {
      type: "STP",
      isDpr: false,
      label: "Standard transition (STP)",
      date: "2033-06-22",
      status: "TENTATIVE",
      note: "Pending: Custody — Pending · reception classification · Mandatory literacy — Not yet tested · TABE pending · Transition agreement — Not started · Home plan — Not started · Owner: Alhambra reception",
    },
    reviewReason:
      "ACIS mismatch: Count 1 jail credits entered as 74, order says 47 · 3 counts",
    custody: "Pending reception classification",
    internalRiskLevel: "Pending",
    literacy: "No · TABE not yet given",
    violator: null,
    pending: {
      disciplinary: 0,
      forfeitures: "None",
      restorations: "None",
    },
    releaseAudit: [
      {
        label: "Home plan",
        value: "Not started",
      },
      {
        label: "Victim notification",
        value: "Pending · due 20 days before release",
      },
      {
        label: "Conditions of supervision",
        value: "Not yet presented",
      },
      {
        label: "DPR criminal history",
        value: "Does not pass · A.R.S. 13-1204 aggravated assault",
      },
    ],
    details: [
      {
        label: "Admission date",
        value: "10/13/2026",
      },
      {
        label: "Citizenship",
        value: "U.S. citizen",
      },
      {
        label: "Detainers",
        value: "None",
      },
      {
        label: "Sex-offender status",
        value: "No",
      },
      {
        label: "Major program completion",
        value: "None",
      },
    ],
    calculation: {
      calculatedAsOf: "2026-11-12",
      acisSyncedDate: "2026-11-12",
      isDprApplied: false,
      dates: [
        {
          key: "STP",
          label: "Standard transition (STP)",
          derivation: "CSBD − 90 days",
          status: "TENTATIVE",
          date: "2033-06-22",
          standardDate: null,
          acisDate: "2033-05-26",
        },
        {
          key: "CSBD",
          label: "Community supervision begin (CSBD)",
          derivation: "ERCD − 77 days",
          status: "TENTATIVE",
          date: "2033-09-20",
          standardDate: null,
          acisDate: "2033-08-24",
        },
        {
          key: "ERCD",
          label: "Earned release credit (ERCD)",
          derivation: "SED − net release credits",
          status: "CALCULATED",
          date: "2033-12-06",
          standardDate: null,
          acisDate: "2033-11-09",
        },
        {
          key: "CSED",
          label: "Community supervision end (CSED)",
          derivation: "ERCD + 78 days community supervision term",
          status: "CALCULATED",
          date: "2034-02-22",
          standardDate: null,
          acisDate: "2034-01-26",
        },
        {
          key: "SED",
          label: "Sentence expiration (SED)",
          derivation: "100% of sentence",
          status: "CALCULATED",
          date: "2034-02-22",
          standardDate: null,
          acisDate: "2034-01-26",
        },
      ],
    },
    sentences: {
      structure: { stages: [[1], [2, 3]], controllingCount: 2 },
      counts: [
        withTabs(
          {
            number: 1,
            offense: "Aggravated assault",
            statute: "13-1204(A)(2)",
            felonyClass: "Class 3",
            caseNumber: "CR2025-148832-001",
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
            tickets: [],
          },
          [],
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
            number: 2,
            offense: "Possession of dangerous drug",
            statute: "13-3407(A)(1)",
            felonyClass: "Class 4",
            caseNumber: "CR2025-148832-001",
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
            acisDates: {
              STP: "2033-05-26",
              CSBD: "2033-08-24",
              ERCD: "2033-11-09",
              CSED: "2034-01-26",
              SED: "2034-01-26",
            },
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
            caseNumber: "CR2025-148832-001",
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
    },
    history: carrilloHistory,
    eligibility: standardChecklists({
      owner: "Alhambra reception",
      shared: {
        offense: ["Met · Counts 1–3", "MET"],
        custody: ["Pending · reception classification", "PENDING"],
        literacy: ["Not yet tested · TABE pending", "PENDING"],
        majorViolation: ["Met · no tickets on record", "MET"],
        pendingViolation: NONE_MET,
        detainers: NONE_MET,
        citizenship: US_CITIZEN,
      },
      transitionAgreement: ["Not started", "PENDING"],
      homePlan: ["Not started", "PENDING"],
    }),
  },
  {
    pseudonymizedId: "fd116d13",
    fullName: {
      givenNames: "Marcus",
      surname: "Yazzie",
    },
    adcNumber: "340118",
    complex: "ASPC-Douglas",
    unit: "Mohave unit",
    calculationStatus: "CALCULATED",
    earliestRelease: {
      type: "STP",
      isDpr: false,
      label: "Standard transition (STP)",
      date: "2027-04-01",
      status: "TENTATIVE",
      note: "Pending: Home plan — With CO III since 10/14/2026 · Owner: CO III",
    },
    reviewReason: "Restoration: 30 days restored 10/22/2026 · single count",
    custody: "Minimum",
    internalRiskLevel: "2",
    literacy: "Yes · met 11/14/2023",
    violator: null,
    pending: {
      disciplinary: 0,
      forfeitures: "None",
      restorations: "None",
    },
    releaseAudit: [
      {
        label: "Home plan",
        value: "With CO III · 10/14/2026",
      },
      {
        label: "Victim notification",
        value: "Pending · due 20 days before release",
      },
      {
        label: "Conditions of supervision",
        value: "Signed 10/12/2026",
      },
      {
        label: "DPR criminal history",
        value: "Does not pass · A.R.S. 13-1506 burglary 3rd degree",
      },
    ],
    details: [
      {
        label: "Admission date",
        value: "08/02/2023",
      },
      {
        label: "Citizenship",
        value: "U.S. citizen",
      },
      {
        label: "Detainers",
        value: "None",
      },
      {
        label: "Sex-offender status",
        value: "No",
      },
      {
        label: "Major program completion",
        value: "Vocational: welding · 05/2025",
      },
    ],
    calculation: {
      calculatedAsOf: "2026-11-12",
      acisSyncedDate: "2026-11-12",
      isDprApplied: false,
      dates: [
        {
          key: "STP",
          label: "Standard transition (STP)",
          derivation: "CSBD − 90 days",
          status: "TENTATIVE",
          date: "2027-04-01",
          standardDate: null,
          acisDate: "2027-04-01",
        },
        {
          key: "CSBD",
          label: "Community supervision begin (CSBD)",
          derivation: "ERCD − 77 days",
          status: "ELIGIBLE",
          date: "2027-06-30",
          standardDate: null,
          acisDate: "2027-06-30",
        },
        {
          key: "ERCD",
          label: "Earned release credit (ERCD)",
          derivation: "SED − net release credits",
          status: "CALCULATED",
          date: "2027-09-15",
          standardDate: null,
          acisDate: "2027-09-15",
        },
        {
          key: "CSED",
          label: "Community supervision end (CSED)",
          derivation: "ERCD + 261 days community supervision term",
          status: "CALCULATED",
          date: "2028-06-02",
          standardDate: null,
          acisDate: "2028-06-02",
        },
        {
          key: "SED",
          label: "Sentence expiration (SED)",
          derivation: "100% of sentence",
          status: "CALCULATED",
          date: "2028-05-27",
          standardDate: null,
          acisDate: "2028-05-27",
        },
      ],
    },
    sentences: {
      structure: { stages: [[1]], controllingCount: 1 },
      counts: [
        withTabs(
          {
            number: 1,
            offense: "Burglary 3rd degree",
            statute: "13-1506(A)(1)",
            felonyClass: "Class 4",
            caseNumber: "CR20231177-001",
            relationship: "Root · single count",
            sentencingEra: "TIS C",
            isEightyFivePercent: true,
            isDpr: false,
            offenseDate: "2023-02-11",
            dateSentenced: "2023-07-15",
            beginDate: "2023-05-28",
            termDays: 1826,
            termDescription: "5 years",
            jailCreditDays: 48,
            acisJailCreditDays: null,
            communitySupervisionDays: 261,
            dates: {
              STP: "2027-04-01",
              CSBD: "2027-06-30",
              ERCD: "2027-09-15",
              CSED: "2028-06-02",
              SED: "2028-05-27",
            },
            standardEarnedReleaseCreditDate: null,
            tickets: [
              {
                number: "24-006230",
                violationDate: "2024-03-02",
                severity: "Minor",
                hearing: {
                  date: "2024-03-09",
                  classIiiDays: 30,
                  classIiiRuns: "Consecutive",
                  forfeitedDays: 30,
                },
                restoration: { days: 30, date: "2026-10-22" },
                rescindedDays: 0,
              },
            ],
          },
          [],
          {
            classIiiDays: 30,
            forfeitedDays: 30,
            restoredDays: 30,
            acisDates: {},
            standardDates: null,
            violator: null,
          },
          {
            asOfDate: AS_OF_DATE,
            violator: null,
          },
        ),
      ],
    },
    history: yazzieHistory,
    eligibility: standardChecklists({
      owner: "CO III",
      shared: {
        offense: ["Met · Count 1", "MET"],
        custody: ["Minimum", "MET"],
        literacy: ["Met 11/14/2023", "MET"],
        majorViolation: ["Met · last ticket 03/09/2024 (minor)", "MET"],
        pendingViolation: NONE_MET,
        detainers: NONE_MET,
        citizenship: US_CITIZEN,
      },
      transitionAgreement: ["Signed 10/12/2026", "MET"],
      homePlan: ["With CO III since 10/14/2026", "PENDING"],
    }),
  },
  {
    pseudonymizedId: "7ba25ee5",
    fullName: {
      givenNames: "Tomas",
      surname: "Ruelas",
    },
    adcNumber: "123456",
    complex: "ASPC-Safford",
    unit: "Tonto unit",
    calculationStatus: "CALCULATED",
    earliestRelease: {
      type: "STP",
      isDpr: false,
      label: "Standard transition (STP)",
      date: "2029-01-09",
      status: "TENTATIVE",
      note: "Pending: Transition agreement — Not started · Home plan — Not started · Owner: CO III",
    },
    reviewReason: "Forfeitures on 2 tickets · 1 restoration request pending",
    custody: "Medium",
    internalRiskLevel: "3",
    literacy: "Waived",
    violator: null,
    pending: {
      disciplinary: 0,
      forfeitures: "None",
      restorations: "1 · ticket 25-008812, 10 days (requested 11/03/2026)",
    },
    releaseAudit: [
      {
        label: "Home plan",
        value: "Not started",
      },
      {
        label: "Victim notification",
        value: "Pending · due 20 days before release",
      },
      {
        label: "Conditions of supervision",
        value: "Not yet presented",
      },
      {
        label: "DPR criminal history",
        value: "Not applicable · offense is not drug possession",
      },
    ],
    details: [
      {
        label: "Admission date",
        value: "04/02/2025",
      },
      {
        label: "Citizenship",
        value: "U.S. citizen",
      },
      {
        label: "Detainers",
        value: "None",
      },
      {
        label: "Sex-offender status",
        value: "No",
      },
      {
        label: "Major program completion",
        value: "None",
      },
    ],
    calculation: {
      calculatedAsOf: "2026-11-12",
      acisSyncedDate: "2026-11-12",
      isDprApplied: false,
      dates: [
        {
          key: "STP",
          label: "Standard transition (STP)",
          derivation: "CSBD − 90 days",
          status: "TENTATIVE",
          date: "2029-01-09",
          standardDate: null,
          acisDate: "2029-01-09",
        },
        {
          key: "CSBD",
          label: "Community supervision begin (CSBD)",
          derivation: "ERCD − 77 days",
          status: "ELIGIBLE",
          date: "2029-04-09",
          standardDate: null,
          acisDate: "2029-04-09",
        },
        {
          key: "ERCD",
          label: "Earned release credit (ERCD)",
          derivation: "SED − net release credits",
          status: "CALCULATED",
          date: "2029-06-25",
          standardDate: null,
          acisDate: "2029-06-25",
        },
        {
          key: "CSED",
          label: "Community supervision end (CSED)",
          derivation: "ERCD + 261 days community supervision term",
          status: "CALCULATED",
          date: "2030-03-13",
          standardDate: null,
          acisDate: "2030-03-13",
        },
        {
          key: "SED",
          label: "Sentence expiration (SED)",
          derivation: "100% of sentence",
          status: "CALCULATED",
          date: "2030-01-11",
          standardDate: null,
          acisDate: "2030-01-11",
        },
      ],
    },
    sentences: {
      structure: { stages: [[1]], controllingCount: 1 },
      counts: [
        withTabs(
          {
            number: 1,
            offense: "Theft of means of transportation",
            statute: "13-1814(A)(1)",
            felonyClass: "Class 3",
            caseNumber: "P1300CR202500417",
            relationship: "Root · single count",
            sentencingEra: "TIS C",
            isEightyFivePercent: true,
            isDpr: false,
            offenseDate: "2024-11-02",
            dateSentenced: "2025-03-14",
            beginDate: "2025-01-11",
            termDays: 1826,
            termDescription: "5 years",
            jailCreditDays: 62,
            acisJailCreditDays: null,
            communitySupervisionDays: 261,
            dates: {
              STP: "2029-01-09",
              CSBD: "2029-04-09",
              ERCD: "2029-06-25",
              CSED: "2030-03-13",
              SED: "2030-01-11",
            },
            standardEarnedReleaseCreditDate: null,
            tickets: [
              {
                number: "25-008812",
                violationDate: "2025-08-12",
                severity: "Minor",
                hearing: {
                  date: "2025-08-19",
                  classIiiDays: 30,
                  classIiiRuns: "Consecutive",
                  forfeitedDays: 10,
                },
                restoration: null,
                rescindedDays: 0,
              },
              {
                number: "26-001954",
                violationDate: "2026-02-24",
                severity: "Major",
                hearing: {
                  date: "2026-03-03",
                  classIiiDays: 90,
                  classIiiRuns: "Consecutive",
                  forfeitedDays: 30,
                },
                restoration: null,
                rescindedDays: 0,
              },
            ],
          },
          [],
          {
            classIiiDays: 120,
            forfeitedDays: 40,
            restoredDays: 0,
            acisDates: {},
            standardDates: null,
            violator: null,
          },
          {
            asOfDate: AS_OF_DATE,
            violator: null,
          },
        ),
      ],
    },
    history: ruelasHistory,
    eligibility: standardChecklists({
      owner: "CO III",
      shared: {
        offense: ["Met · Count 1", "MET"],
        custody: ["Medium", "MET"],
        literacy: ["Waived", "MET"],
        majorViolation: ["Met · last major 03/03/2026", "MET"],
        pendingViolation: NONE_MET,
        detainers: NONE_MET,
        citizenship: US_CITIZEN,
      },
      transitionAgreement: ["Not started", "PENDING"],
      homePlan: ["Not started", "PENDING"],
    }),
  },
  {
    pseudonymizedId: "5051f0d0",
    fullName: {
      givenNames: "Curtis",
      surname: "Holloway",
    },
    adcNumber: "276530",
    complex: "ASPC-Tucson",
    unit: "Winchester unit",
    calculationStatus: "CALCULATED",
    earliestRelease: {
      type: "SED",
      isDpr: false,
      label: "Sentence expiration (SED)",
      date: "2027-03-01",
      status: "PROJECTED_RELEASE",
      note: "Community supervision revoked 09/02/2026. Returned 09/10/2026 to serve to sentence expiration.",
    },
    reviewReason:
      "Violator: community supervision revoked 09/02/2026 · 1 ticket pending",
    custody: "Medium",
    internalRiskLevel: "4",
    literacy: "Yes · met 06/14/2022",
    violator: {
      text: "Community supervision violator · revoked 09/02/2026",
      revokedOn: "2026-09-02",
      returnedOn: "2026-09-10",
      countNumber: 1,
    },
    pending: {
      disciplinary: 1,
      forfeitures: "1 · ticket 26-007710 (pending DHO)",
      restorations: "None",
    },
    releaseAudit: [
      {
        label: "Home plan",
        value: "Not started",
      },
      {
        label: "Victim notification",
        value: "No victim",
      },
      {
        label: "Conditions of supervision",
        value: "Refused 09/12/2026",
      },
      {
        label: "DPR criminal history",
        value: "Not applicable · offense is not drug possession",
      },
    ],
    details: [
      {
        label: "Admission date",
        value: "04/12/2021 · readmitted 09/10/2026",
      },
      {
        label: "Citizenship",
        value: "U.S. citizen",
      },
      {
        label: "Detainers",
        value: "None",
      },
      {
        label: "Sex-offender status",
        value: "No",
      },
      {
        label: "Major program completion",
        value: "None",
      },
    ],
    calculation: {
      calculatedAsOf: "2026-11-12",
      acisSyncedDate: "2026-11-12",
      isDprApplied: false,
      dates: [
        {
          key: "STP",
          label: "Standard transition (STP)",
          derivation: "CSBD − 90 days",
          status: "NOT_APPLICABLE",
          date: null,
          standardDate: null,
          acisDate: null,
        },
        {
          key: "CSBD",
          label: "Community supervision begin (CSBD)",
          derivation: "ERCD − 77 days",
          status: "RELEASED",
          date: "2026-02-04",
          standardDate: null,
          acisDate: "2026-02-04",
        },
        {
          key: "ERCD",
          label: "Earned release credit (ERCD)",
          derivation: "SED − net release credits",
          status: "PASSED",
          date: "2026-04-22",
          standardDate: null,
          acisDate: "2026-04-22",
        },
        {
          key: "CSED",
          label: "Community supervision end (CSED)",
          derivation: "ERCD + 313 days community supervision term",
          status: "CALCULATED",
          date: "2027-03-01",
          standardDate: null,
          acisDate: "2027-03-01",
        },
        {
          key: "SED",
          label: "Sentence expiration (SED)",
          derivation: "100% of sentence",
          status: "PROJECTED_RELEASE",
          date: "2027-03-01",
          standardDate: null,
          acisDate: "2027-03-01",
        },
      ],
    },
    sentences: {
      structure: { stages: [[1]], controllingCount: 1 },
      counts: [
        withTabs(
          {
            number: 1,
            offense: "Trafficking in stolen property 2nd degree",
            statute: "13-2307(A)",
            felonyClass: "Class 3",
            caseNumber: "CR2020-133905-001",
            relationship: "Root · single count",
            sentencingEra: "TIS C",
            isEightyFivePercent: true,
            isDpr: false,
            offenseDate: "2020-09-14",
            dateSentenced: "2021-03-26",
            beginDate: "2021-03-01",
            termDays: 2191,
            termDescription: "6 years",
            jailCreditDays: 25,
            acisJailCreditDays: null,
            communitySupervisionDays: 313,
            dates: {
              STP: null,
              CSBD: "2026-02-04",
              ERCD: "2026-04-22",
              CSED: "2027-03-01",
              SED: "2027-03-01",
            },
            standardEarnedReleaseCreditDate: null,
            tickets: [
              {
                number: "26-007710",
                violationDate: "2026-11-04",
                severity: "Major",
                hearing: null,
                restoration: null,
                rescindedDays: 0,
              },
            ],
          },
          [],
          {
            classIiiDays: 0,
            forfeitedDays: 0,
            restoredDays: 0,
            acisDates: { STP: null },
            standardDates: null,
            violator: { revokedOn: "2026-09-02", returnedOn: "2026-09-10" },
          },
          {
            asOfDate: AS_OF_DATE,

            violator: {
              releasedOn: "2026-02-04",
              revokedOn: "2026-09-02",
              returnedOn: "2026-09-10",
            },
          },
        ),
      ],
    },
    history: hollowayHistory,
    eligibility: [],
  },
  {
    pseudonymizedId: "768e9cb7",
    fullName: {
      givenNames: "Rosa",
      surname: "Delgado",
    },
    adcNumber: "361207",
    complex: "ASPC-Perryville",
    unit: "Santa Cruz unit",
    calculationStatus: "CALCULATED",
    earliestRelease: {
      type: "STP",
      isDpr: true,
      label: "Standard transition (STP) · DPR",
      date: "2027-08-24",
      status: "TENTATIVE",
      note: "Pending: Home plan — With CRO since 11/05/2026 · Owner: CRO",
    },
    reviewReason:
      "DPR: single drug possession count · alternate calculation applies",
    custody: "Minimum",
    internalRiskLevel: "2",
    literacy: "Yes · met 08/20/2026",
    violator: null,
    pending: {
      disciplinary: 0,
      forfeitures: "None",
      restorations: "None",
    },
    releaseAudit: [
      {
        label: "Home plan",
        value: "With CRO · 11/05/2026",
      },
      {
        label: "Victim notification",
        value: "No victim",
      },
      {
        label: "Conditions of supervision",
        value: "Not yet presented",
      },
      {
        label: "DPR criminal history",
        value: "Passes · no disqualifying prior offenses",
      },
    ],
    details: [
      {
        label: "Admission date",
        value: "07/01/2026",
      },
      {
        label: "Citizenship",
        value: "U.S. citizen",
      },
      {
        label: "Detainers",
        value: "None",
      },
      {
        label: "Sex-offender status",
        value: "No",
      },
      {
        label: "Major program completion",
        value: "None",
      },
    ],
    calculation: {
      calculatedAsOf: "2026-11-12",
      acisSyncedDate: "2026-11-12",
      isDprApplied: true,
      dates: [
        {
          key: "STP",
          label: "Standard transition (STP)",
          derivation: "CSBD − 90 days",
          status: "TENTATIVE",
          date: "2027-08-24",
          standardDate: "2028-01-14",
          acisDate: "2027-08-24",
        },
        {
          key: "CSBD",
          label: "Community supervision begin (CSBD)",
          derivation: "ERCD − 77 days",
          status: "ELIGIBLE",
          date: "2027-11-22",
          standardDate: "2028-04-13",
          acisDate: "2027-11-22",
        },
        {
          key: "ERCD",
          label: "Earned release credit (ERCD)",
          derivation: "SED − net release credits",
          status: "CALCULATED",
          date: "2028-02-07",
          standardDate: "2028-06-29",
          acisDate: "2028-02-07",
        },
        {
          key: "CSED",
          label: "Community supervision end (CSED)",
          derivation: "ERCD + 130 days community supervision term",
          status: "CALCULATED",
          date: "2028-06-16",
          standardDate: "2028-11-06",
          acisDate: "2028-06-16",
        },
        {
          key: "SED",
          label: "Sentence expiration (SED)",
          derivation: "100% of sentence",
          status: "CALCULATED",
          date: "2028-11-06",
          standardDate: "2028-11-06",
          acisDate: "2028-11-06",
        },
      ],
    },
    sentences: {
      structure: { stages: [[1]], controllingCount: 1 },
      counts: [
        withTabs(
          {
            number: 1,
            offense: "Possession of dangerous drug",
            statute: "13-3407(A)(1)",
            felonyClass: "Class 4",
            caseNumber: "CR20260392-001",
            relationship: "Root · single count",
            sentencingEra: "TIS C",
            isEightyFivePercent: true,
            isDpr: true,
            offenseDate: "2026-01-09",
            dateSentenced: "2026-06-18",
            beginDate: "2026-05-08",
            termDays: 913,
            termDescription: "2 years 6 months",
            jailCreditDays: 41,
            acisJailCreditDays: null,
            communitySupervisionDays: 130,
            dates: {
              STP: "2027-08-24",
              CSBD: "2027-11-22",
              ERCD: "2028-02-07",
              CSED: "2028-06-16",
              SED: "2028-11-06",
            },
            standardEarnedReleaseCreditDate: "2028-06-29",
            tickets: [],
          },
          [],
          {
            classIiiDays: 0,
            forfeitedDays: 0,
            restoredDays: 0,
            acisDates: {},
            standardDates: {
              STP: "2028-01-14",
              CSBD: "2028-04-13",
              ERCD: "2028-06-29",
              CSED: "2028-11-06",
              SED: "2028-11-06",
            },
            violator: null,
          },
          { asOfDate: AS_OF_DATE, violator: null },
        ),
      ],
    },
    history: delgadoHistory,
    eligibility: [
      ...standardChecklists({
        owner: "CRO",
        shared: {
          offense: ["Met · Count 1", "MET"],
          custody: ["Minimum", "MET"],
          literacy: ["Met 08/20/2026", "MET"],
          majorViolation: ["Met · no tickets on record", "MET"],
          pendingViolation: NONE_MET,
          detainers: NONE_MET,
          citizenship: US_CITIZEN,
        },
        transitionAgreement: ["Signed 11/03/2026", "MET"],
        homePlan: ["With CRO since 11/05/2026", "PENDING"],
      }),
      {
        title: "DPR eligibility",
        owner: "CRO",
        conditions: [
          {
            label: "Only drug possession counts",
            result: "Met · Count 1, A.R.S. 13-3407(A)(1)",
            outcome: "MET",
            source: "Sentencing order",
          },
          {
            label: "DPR criminal history",
            result: "Passes · no disqualifying prior offenses",
            outcome: "MET",
            source: "DPR · ACIS offense history",
          },
        ],
      },
    ],
  },
];
