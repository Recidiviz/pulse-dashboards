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

import type { UsNvResidentDetail, UsNvResidentSearchResponse } from "./types";

/** Synthetic Nevada residents for tests. Every value is invented. */
export const searchResponseFixture: UsNvResidentSearchResponse = {
  residents: [
    {
      pseudonymizedId: "fx-nv-001",
      fullName: { givenNames: "Janice", surname: "Smith" },
      ndocId: "12345",
      bookingNumber: "2403120417",
      imprisonmentStatus: "NEW_COMMIT",
      calculationStatus: "CALCULATED",
      sentencingRegime: "CLASSICAL",
      paroleEligibilityDate: { date: "2027-07-02", isNotApplicable: false },
      maxDischargeDate: { date: "2036-07-16", isNotApplicable: false },
    },
    {
      pseudonymizedId: "fx-nv-002",
      fullName: { givenNames: "Owen", surname: "Castillo" },
      ndocId: "1139045",
      bookingNumber: "2604110127",
      imprisonmentStatus: "SAFEKEEPER",
      calculationStatus: "NOT_APPLICABLE",
      sentencingRegime: null,
      paroleEligibilityDate: { date: null, isNotApplicable: false },
      maxDischargeDate: { date: null, isNotApplicable: false },
    },
    {
      pseudonymizedId: "fx-nv-003",
      fullName: { givenNames: "Grant", surname: "Hall" },
      ndocId: "1011234",
      bookingNumber: "2307190412",
      imprisonmentStatus: "NEW_COMMIT",
      calculationStatus: "CALCULATED",
      sentencingRegime: "CLASSICAL",
      paroleEligibilityDate: { date: "2024-09-03", isNotApplicable: false },
      maxDischargeDate: { date: null, isNotApplicable: true },
    },
  ],
  totalCount: 3,
  page: 1,
  pageSize: 10,
  lastSyncedDate: "2026-10-06",
};

export const residentDetailFixture: UsNvResidentDetail = {
  pseudonymizedId: "fx-nv-001",
  fullName: { givenNames: "Janice", surname: "Smith" },
  ndocId: "12345",
  bookingNumber: "2403120417",
  imprisonmentStatus: "NEW_COMMIT",
  custodyLevel: "MINIMUM",
  facilityName: "Nevada Northern Correctional Center",
  safekeepingAgency: null,
  isServingUnderSb413: false,
  calculationStatus: "CALCULATED",
  calculationErrors: [],
  preSb413Dates: {
    bottomParoleEligibilityDate: {
      date: "2026-02-21",
      isNotApplicable: false,
      derivation: null,
    },
    paroleEligibilityDate: {
      date: "2027-07-02",
      isNotApplicable: false,
      derivation: null,
    },
    mandatoryParoleReleaseDate: {
      date: "2035-07-16",
      isNotApplicable: false,
      derivation: null,
    },
    maxDischargeDate: {
      date: "2036-07-16",
      isNotApplicable: false,
      derivation: null,
    },
  },
  sb413CalculatedDate: "2026-10-06",
  sb413Dates: {
    bottomParoleEligibilityDate: {
      date: "2026-02-21",
      isNotApplicable: false,
      derivation: null,
    },
    paroleEligibilityDate: {
      date: "2029-07-16",
      isNotApplicable: false,
      derivation: {
        label: "parole_eligibility_date",
        value: "2029-07-16",
        formula: "earliest_start_date + controlling_min_days",
        rule: "sb_413_ped",
        derivedFrom: [
          {
            label: "earliest_start_date",
            value: "2024-03-12",
            formula: null,
            rule: null,
            derivedFrom: [],
          },
        ],
      },
    },
    mandatoryParoleReleaseDate: {
      date: "2036-07-26",
      isNotApplicable: false,
      derivation: null,
    },
    maxDischargeDate: {
      date: "2037-07-26",
      isNotApplicable: false,
      derivation: null,
    },
  },
  sentences: [
    {
      sequenceNumber: 1,
      offenseDescription: "Burglary",
      offenseCode: "50402",
      statute: "NRS 205.060",
      caseNumber: "TEST-CASE-10",
      offenderCaseId: "TEST-CASE-ID-10",
      minTerm: { years: 4, months: 0, days: 0 },
      maxTerm: { years: 10, months: 0, days: 0 },
      sentenceType: "OTHER",
      beginDate: "2024-03-12",
      sentencedDate: "2024-02-20",
      jailCreditDays: 210,
      consecutiveToSequenceNumbers: [],
      isMinTermEligible: true,
      status: "ACTIVE",
      isControllingPed: false,
      isControllingPexd: false,
      felonyCategory: "B",
      offenseGroup: "Property",
      offenseDate: "2023-08-19",
      enhancements: [],
      preSb413Dates: null,
      sb413Dates: null,
    },
    {
      sequenceNumber: 2,
      offenseDescription: "Grand larceny",
      offenseCode: "50461",
      statute: "NRS 205.220",
      caseNumber: "TEST-CASE-10",
      offenderCaseId: "TEST-CASE-ID-10",
      minTerm: { years: 2, months: 0, days: 0 },
      maxTerm: { years: 5, months: 0, days: 0 },
      sentenceType: "OTHER",
      beginDate: "2024-03-12",
      sentencedDate: "2024-02-20",
      jailCreditDays: 0,
      consecutiveToSequenceNumbers: [1],
      isMinTermEligible: true,
      status: "ACTIVE",
      isControllingPed: false,
      isControllingPexd: false,
      felonyCategory: "C",
      offenseGroup: "Property",
      offenseDate: "2023-08-19",
      enhancements: [],
      preSb413Dates: null,
      sb413Dates: null,
    },
    {
      sequenceNumber: 3,
      offenseDescription: "Possession of a controlled substance",
      offenseCode: "51127",
      statute: "NRS 453.336",
      caseNumber: "TEST-CASE-08",
      offenderCaseId: "TEST-CASE-ID-08",
      minTerm: { years: 1, months: 6, days: 0 },
      maxTerm: { years: 4, months: 0, days: 0 },
      sentenceType: "OTHER",
      beginDate: "2024-03-12",
      sentencedDate: "2024-02-20",
      jailCreditDays: 210,
      consecutiveToSequenceNumbers: [],
      isMinTermEligible: true,
      status: "DISCHARGED",
      isControllingPed: false,
      isControllingPexd: false,
      felonyCategory: null,
      offenseGroup: null,
      offenseDate: null,
      enhancements: [],
      // A residents file written before finished sentences' dates were left out
      // still has them. The page hides them.
      preSb413Dates: {
        paroleEligibilityDate: {
          date: "2025-03-12",
          isNotApplicable: false,
          derivation: null,
        },
        maxDischargeDate: {
          date: "2027-03-12",
          isNotApplicable: false,
          derivation: null,
        },
      },
      sb413Dates: {
        paroleEligibilityDate: {
          date: "2025-01-15",
          isNotApplicable: false,
          derivation: null,
        },
        maxDischargeDate: {
          date: "2026-06-20",
          isNotApplicable: false,
          derivation: null,
        },
      },
    },
  ],
  aggregates: [
    {
      sequenceNumbers: [1, 2],
      status: "ACTIVE",
      isControllingPed: true,
      isControllingPexd: true,
      countyOfConviction: "Clark",
      convictionDate: "2024-01-22",
      sentencingDate: "2024-03-05",
      retroDate: null,
      paroleEligibilityDate: "2027-07-02",
      maxDischargeDate: "2036-07-16",
      currentLawCredits: {
        workDays: 300,
        meritDays: 90,
        statDays: 840,
        offMinTermDays: 0,
      },
      sb413Credits: {
        offMaxTermPercent: 35,
        offMaxTermDays: 1917,
        offMinTermDays: 0,
      },
      preSb413Dates: {
        paroleEligibilityDate: {
          date: "2027-07-02",
          isNotApplicable: false,
          derivation: null,
        },
        maxDischargeDate: {
          date: "2036-07-16",
          isNotApplicable: false,
          derivation: null,
        },
      },
      sb413Dates: {
        paroleEligibilityDate: {
          date: "2029-07-16",
          isNotApplicable: false,
          derivation: null,
        },
        maxDischargeDate: {
          date: "2037-07-26",
          isNotApplicable: false,
          derivation: null,
        },
      },
    },
  ],
};
