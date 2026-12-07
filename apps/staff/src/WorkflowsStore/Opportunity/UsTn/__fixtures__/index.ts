// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2024 Recidiviz, Inc.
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

import { ClientRecord, WorkflowsResidentRecord } from "~datatypes";

import { CombinedUserRecord } from "../../../../FirestoreStore";
import { UsTnExpirationReferralRecordRaw } from "../UsTnExpirationOpportunity";

export const usTnVerifiedOpportunities = {
  usTnExpirationOpportunity: {
    type: "usTnExpiration",
    isLoading: false,
    isHydrated: true,
  },
};

export const ineligibleClientRecord: ClientRecord = {
  recordId: "us_xx_001",
  personName: {
    givenNames: "Betty",
    surname: "Rubble",
  },
  personExternalId: "001",
  displayId: "d001",
  pseudonymizedId: "p001",
  stateCode: "US_XX",
  officerId: "OFFICER3",
  supervisionType: "PROBATION",
  supervisionLevel: "MEDIUM",
  supervisionLevelStart: new Date("2019-12-20"),
  address: "123 Bedrock Lane",
  phoneNumber: "5555555678",
  expirationDate: new Date("2022-02-02"),
  allEligibleOpportunities: [],
  personType: "CLIENT",
};

export const residentRecordBase: WorkflowsResidentRecord = {
  recordId: "us_tn_002",
  personName: {
    givenNames: "Barney",
    surname: "Rubble",
  },
  gender: "MALE",
  personExternalId: "002",
  displayId: "d002",
  pseudonymizedId: "p002",
  stateCode: "US_TN",
  officerId: "CASEMANAGER1",
  custodyLevel: "MEDIUM",
  releaseDate: new Date("2024-12-31"),
  allEligibleOpportunities: [],
  personType: "RESIDENT",
  facilityId: null,
  unitId: null,
  metadata: {},
};

export const usTnUserRecord: CombinedUserRecord = {
  info: {
    email: "test-officer@example.com",
    district: "DISTRICT 50",
    staffExternalId: "OFFICER1",
    stateCode: "US_TN",
    givenNames: "Test",
    surname: "Officer1",
    recordType: "supervisionStaff",
    pseudonymizedId: "p001",
  },
};

export const UsTnExpirationEligibleClientRecord: ClientRecord = {
  ...ineligibleClientRecord,
  allEligibleOpportunities: ["usTnExpiration"],
  supervisionLevelStart: new Date("2022-02-02"),
};

export const UsTnExpirationReferralRecordFixture: UsTnExpirationReferralRecordRaw =
  {
    stateCode: "US_TN",
    externalId: "101",
    formInformation: {
      offenses: ["Charge A", "Charge B"],
      docketNumbers: ["12345"],
      convictionCounties: ["123", "456"],
      sexOffenses: [],
      latestEmp: {
        contactDate: "2022-01-01",
        contactType: "EMPV",
        contactComment: "EMPLOYMENT VERIFIED",
      },
      latestVrr: {
        contactDate: "2022-02-02",
        contactType: "VRRE",
      },
      newOffenses: [
        {
          contactDate: "2022-02-09",
          contactType: "NCAF",
          contactComment: "ARRESTED",
        },
        {
          contactDate: "2022-02-17",
          contactType: "NCAC",
          contactComment: "INTERROGATED",
        },
      ],
      alcoholHistory: [
        {
          contactDate: "2022-02-12",
          contactType: "FSWR",
          contactComment: "HAD APPOINTMENT",
        },
        {
          contactDate: "2022-02-07",
          contactType: "FSWR",
          contactComment: "HAD ANOTHER APPOINTMENT",
        },
      ],
    },
    eligibleCriteria: {
      supervisionPastFullTermCompletionDate: {
        eligibleDate: "2022-02-02",
      },
      usTnNoZeroToleranceCodesSpans: {},
      usTnNotOnLifeSentenceOrLifetimeSupervision: {
        lifetimeFlag: false,
      },
    },
    ineligibleCriteria: {},
    caseNotes: {
      "Special Conditions": [
        {
          noteTitle: "MUST JOURNAL",
          noteBody: "Client must journal at least once a week",
          eventDate: "2022-08-22",
        },
      ],
    },
    isEligible: true,
    isAlmostEligible: false,
  };
