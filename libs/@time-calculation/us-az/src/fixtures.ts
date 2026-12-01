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
  UsAzResidentDetail,
  UsAzResidentSearchResponse,
  UsAzResidentSummary,
  UsAzSentenceCalculation,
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
};
