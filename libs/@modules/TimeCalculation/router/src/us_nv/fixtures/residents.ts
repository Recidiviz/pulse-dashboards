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

import type { UsNvResidentDetail } from "../residents.schema";

/** The date the synthetic residents claim OSM's sentence data was last synced. */
export const usNvFixtureLastSyncedDate = "2026-10-06";

/**
 * Synthetic Nevada residents from the SB 413 Phase 1 wireframe, which the
 * router serves until calculated dates are stored in Postgres. Every person
 * is invented.
 */
export const usNvFixtureResidents: UsNvResidentDetail[] = [
  {
    pseudonymizedId: "a1f3c9e2",
    fullName: {
      givenNames: "Janice",
      surname: "Smith",
    },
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
          formula: "earliest_start_date + adjusted_min_days",
          rule: "sb_413_parole_eligibility",
          derivedFrom: [
            {
              label: "earliest_start_date",
              value: "2024-03-12",
              formula: null,
              rule: null,
              derivedFrom: [],
            },
            {
              label: "adjusted_min_days",
              value: 1952,
              formula: "original_min_days - jail_credit_days",
              rule: null,
              derivedFrom: [
                {
                  label: "original_min_days",
                  value: 2162,
                  formula: null,
                  rule: null,
                  derivedFrom: [],
                },
                {
                  label: "jail_credit_days",
                  value: 210,
                  formula: null,
                  rule: null,
                  derivedFrom: [],
                },
              ],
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
        caseNumber: "C-23-381044-1",
        minTerm: {
          years: 4,
          months: 0,
          days: 0,
        },
        maxTerm: {
          years: 10,
          months: 0,
          days: 0,
        },
        beginDate: "2024-03-12",
        jailCreditDays: 210,
        consecutiveToSequenceNumbers: [],
        isMinTermEligible: true,
        status: "ACTIVE",
        isControllingPed: false,
        isControllingPexd: false,
        enhancements: [],
      },
      {
        sequenceNumber: 2,
        offenseDescription: "Grand larceny",
        offenseCode: "50461",
        statute: "NRS 205.220",
        caseNumber: "C-23-381044-1",
        minTerm: {
          years: 2,
          months: 0,
          days: 0,
        },
        maxTerm: {
          years: 5,
          months: 0,
          days: 0,
        },
        beginDate: "2024-03-12",
        jailCreditDays: 0,
        consecutiveToSequenceNumbers: [1],
        isMinTermEligible: true,
        status: "ACTIVE",
        isControllingPed: false,
        isControllingPexd: false,
        enhancements: [],
      },
      {
        sequenceNumber: 3,
        offenseDescription: "Possession of a controlled substance",
        offenseCode: "51127",
        statute: "NRS 453.336",
        caseNumber: "C-22-366210-1",
        minTerm: {
          years: 1,
          months: 6,
          days: 0,
        },
        maxTerm: {
          years: 4,
          months: 0,
          days: 0,
        },
        beginDate: "2024-03-12",
        jailCreditDays: 210,
        consecutiveToSequenceNumbers: [],
        isMinTermEligible: true,
        status: "DISCHARGED",
        isControllingPed: false,
        isControllingPexd: false,
        enhancements: [],
      },
    ],
    aggregates: [
      {
        sequenceNumbers: [1, 2],
        isControllingPed: true,
        isControllingPexd: true,
      },
    ],
  },
  {
    pseudonymizedId: "b7d204f1",
    fullName: {
      givenNames: "Owen",
      surname: "Castillo",
    },
    ndocId: "1139045",
    bookingNumber: "2604110127",
    imprisonmentStatus: "SAFEKEEPER",
    custodyLevel: "MEDIUM",
    facilityName: "Nevada Northern Correctional Center",
    safekeepingAgency: "U.S. Marshals Service",
    isServingUnderSb413: false,
    calculationStatus: "NOT_APPLICABLE",
    calculationErrors: [],
    preSb413Dates: null,
    sb413Dates: null,
    sentences: [],
    aggregates: [],
  },
];
