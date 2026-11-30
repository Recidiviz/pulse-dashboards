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

import { UsAzResidentDetail } from "../../types";

/** The day the offline fixture claims ACIS was last synced. */
export const usAzOfflineLastSyncedDate = "2026-11-12";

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
  },
];
