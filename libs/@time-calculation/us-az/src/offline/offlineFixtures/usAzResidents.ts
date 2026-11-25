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

import { UsAzResidentSummary } from "../../types";

/** The day the offline fixture claims ACIS was last synced. */
export const usAzOfflineLastSyncedDate = "2026-11-12";

/**
 * The six synthetic residents the Arizona list serves in offline mode. Every
 * person is invented. This contains only the fields for the list of residents;
 * the fields for the resident page come with that page.
 */
export const usAzOfflineResidents: UsAzResidentSummary[] = [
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
  },
];
