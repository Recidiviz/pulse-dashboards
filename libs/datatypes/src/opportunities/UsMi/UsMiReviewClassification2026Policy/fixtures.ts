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

import { relativeFixtureDate } from "../../../utils/zod/date/fixtureDates";
import { makeRecordFixture } from "../../../utils/zod/object/makeRecordFixture";
import { FixtureMapping } from "../../utils/types";
import {
  UsMiReviewClassificationRecord,
  usMiReviewClassificationSchema,
} from "./schema";

type FormInformationInput =
  UsMiReviewClassificationRecord["input"]["formInformation"];

// Window boundaries for the misconduct interval rows on the form.
const intervalDates = {
  zeroMonthsAgo: relativeFixtureDate(),
  sixMonthsAgo: relativeFixtureDate({ months: -6 }),
  twelveMonthsAgo: relativeFixtureDate({ months: -12 }),
  twentyFourMonthsAgo: relativeFixtureDate({ months: -24 }),
  thirtySixMonthsAgo: relativeFixtureDate({ months: -36 }),
};

const cleanRecordFormInformation: FormInformationInput = {
  ...intervalDates,
  ageNotes: {
    age: 34,
    birthdate: relativeFixtureDate({ years: -34 }),
    noViolentOrFightThreatenPowIncInLast12Months: true,
    servedAtLeastOneYear: true,
  },
  vfoNotes: {
    assessmentDate: relativeFixtureDate({ years: -2 }),
    vfoLevel: "LOW",
    vfoLevelDetail: "LOW",
  },
  currentViolentIncNotes: { incidentsList: [] },
  pastViolentIncNotes: { incidentsList: [] },
  currentFightThreatPowIncNotes: { incidentsList: [] },
  pastFightThreatPowIncNotes: { incidentsList: [] },
  currentOtherIncNotes: { incidentsList: [] },
  felonyConvictionsNotes: [
    {
      description: "UTTERING AND PUBLISHING",
      imposedDate: relativeFixtureDate({ years: -3 }),
      statute: "750.249",
    },
  ],
  pastAdSegNotes: { numAdSegStartsInPast36Months: 0, adSegStartsList: [] },
  programCompleteCoreScore: -1,
  programCompleteHighScore: 0,
  programCompleteCoreNotes: {
    coreProgramCompletionCount: 1,
    coreProgramCompletionsList: [
      {
        completionDate: relativeFixtureDate({ months: -8 }),
        programName: "Thinking for a Change",
      },
    ],
  },
  programCompleteHighNotes: {
    highProgramCompletionCount: 0,
    highProgramCompletionsList: [],
  },
  goodBehPastYearNotes: { adSegPlacementsList: [], incidentsList: [] },
  goodBehPastYearScore: -1.7,
  goodBehPastFourMonthScore: -2.6,
  goodBehPastFourMonthNotes: {
    latestAdSegPlacement: null,
    latestIncidents: [],
  },
};

const recentMisconductFormInformation: FormInformationInput = {
  ...intervalDates,
  ageNotes: {
    age: 23,
    birthdate: relativeFixtureDate({ years: -23 }),
    noViolentOrFightThreatenPowIncInLast12Months: false,
    servedAtLeastOneYear: true,
  },
  vfoNotes: {
    assessmentDate: relativeFixtureDate({ years: -1 }),
    vfoLevel: "HIGH",
    vfoLevelDetail: "HIGH",
  },
  currentViolentIncNotes: {
    incidentsList: [
      {
        incarcerationIncidentId: 9001,
        incidentClass: "I",
        incidentDate: relativeFixtureDate({ months: -2 }),
        incidentTimePeriod: "0-6 months",
        infractionTypeRawText: "ASSAULT AND BATTERY",
      },
    ],
    latestIncidentDate: relativeFixtureDate({ months: -2 }),
  },
  pastViolentIncNotes: { incidentsList: [] },
  currentFightThreatPowIncNotes: {
    incidentsList: [
      {
        incarcerationIncidentId: 9002,
        incidentClass: "I",
        incidentDate: relativeFixtureDate({ months: -7 }),
        incidentTimePeriod: "6-12 months",
        infractionTypeRawText: "FIGHTING",
      },
    ],
    latestIncidentDate: relativeFixtureDate({ months: -7 }),
  },
  pastFightThreatPowIncNotes: { incidentsList: [] },
  currentOtherIncNotes: { incidentsList: [] },
  felonyConvictionsNotes: [
    {
      description: "ARMED ROBBERY",
      imposedDate: relativeFixtureDate({ years: -4 }),
      statute: "750.529",
    },
  ],
  pastAdSegNotes: {
    numAdSegStartsInPast36Months: 1,
    adSegStartsList: [
      {
        adSegStartDate: relativeFixtureDate({ months: -2 }),
        adSegEndDateExclusive: relativeFixtureDate({ months: -1 }),
      },
    ],
  },
  programCompleteCoreScore: 0,
  programCompleteHighScore: 0,
  programCompleteCoreNotes: {
    coreProgramCompletionCount: 0,
    coreProgramCompletionsList: [],
  },
  programCompleteHighNotes: {
    highProgramCompletionCount: 0,
    highProgramCompletionsList: [],
  },
  goodBehPastYearNotes: {
    adSegPlacementsList: [
      {
        adSegStartDate: relativeFixtureDate({ months: -2 }),
        adSegEndDateExclusive: relativeFixtureDate({ months: -1 }),
      },
    ],
    incidentsList: [
      {
        incarcerationIncidentId: 9001,
        incidentClass: "I",
        incidentDate: relativeFixtureDate({ months: -2 }),
        infractionTypeRawText: "ASSAULT AND BATTERY",
      },
    ],
  },
  goodBehPastYearScore: 0,
  goodBehPastFourMonthScore: 0,
  goodBehPastFourMonthNotes: {
    latestAdSegPlacement: {
      adSegStartDate: relativeFixtureDate({ months: -2 }),
      adSegEndDateExclusive: relativeFixtureDate({ months: -1 }),
    },
    latestIncidents: [
      {
        incarcerationIncidentId: 9001,
        incidentClass: "I",
        incidentDate: relativeFixtureDate({ months: -2 }),
        infractionTypeRawText: "ASSAULT AND BATTERY",
      },
    ],
  },
};

const notDueForAnnualReview = {
  ineligibleCriteria: [
    "US_MI_ANNUAL_CLASSIFICATION_REVIEW_2026_POLICY_ELIGIBILITY",
  ],
};

export const usMiCustodyLevelDowngrade2026PolicyFixtures = {
  eligibleFemale: makeRecordFixture(usMiReviewClassificationSchema, {
    stateCode: "US_MI",
    externalId: "RES020",
    opportunityId: relativeFixtureDate({ days: -10 }),
    officerId: "MIOFFICER1",
    locationId: "FACILITY2",
    eligibleCriteria: {
      inStatePrisonCustodyAtLeast4Months: {
        minimumTimeServedDate: relativeFixtureDate(
          { years: -2, days: -14 },
          { months: 4 },
        ),
      },
      usMiIneligibleForAnnualReclassification: notDueForAnnualReview,
      usMiNotHas2026PolicyAssessmentInStatePrisonCustodyInPast6Months: {
        latest2026PolicyAssessmentDate: null,
      },
      usMiCustodyLevelHigherThanRecommended2026Policy: {
        custodyLevel: "Level IV",
        recommendedCustodyLevel: "Level II",
        upcomingEligibilityDate: relativeFixtureDate({ days: -10 }),
      },
      usMiNoWaiverOrBedspaceWaiverAbove2026PolicyRecommended: {
        waiverReason: null,
        latestTrueSecurityLevel: "IV",
        recommendedCustodyLevel: "RESTRICTIVE_MINIMUM",
      },
    },
    ineligibleCriteria: {},
    formInformation: cleanRecordFormInformation,
    metadata: {},
    isEligible: true,
    isAlmostEligible: false,
  }),
  eligibleMale: makeRecordFixture(usMiReviewClassificationSchema, {
    stateCode: "US_MI",
    externalId: "RES021",
    opportunityId: relativeFixtureDate({ days: -3 }),
    locationId: "FACILITY2",
    eligibleCriteria: {
      inStatePrisonCustodyAtLeast4Months: {
        minimumTimeServedDate: relativeFixtureDate(
          { years: -3, days: -21 },
          { months: 4 },
        ),
      },
      usMiIneligibleForAnnualReclassification: notDueForAnnualReview,
      usMiNotHas2026PolicyAssessmentInStatePrisonCustodyInPast6Months: {
        latest2026PolicyAssessmentDate: relativeFixtureDate({ months: -9 }),
      },
      usMiCustodyLevelHigherThanRecommended2026Policy: {
        custodyLevel: "Level II",
        recommendedCustodyLevel: "Level I",
        upcomingEligibilityDate: relativeFixtureDate({ days: -3 }),
      },
      usMiNoWaiverOrBedspaceWaiverAbove2026PolicyRecommended: {
        waiverReason: null,
        latestTrueSecurityLevel: "II",
        recommendedCustodyLevel: "MINIMUM",
      },
    },
    ineligibleCriteria: {},
    formInformation: cleanRecordFormInformation,
    metadata: {},
    isEligible: true,
    isAlmostEligible: false,
  }),
} satisfies FixtureMapping<UsMiReviewClassificationRecord>;

export const usMiSpecialCustodyLevelUpgrade2026PolicyFixtures = {
  eligibleRecentMisconduct: makeRecordFixture(usMiReviewClassificationSchema, {
    stateCode: "US_MI",
    externalId: "RES019",
    opportunityId: relativeFixtureDate({ days: -5 }),
    locationId: "FACILITY1",
    eligibleCriteria: {
      inStatePrisonCustodyAtLeast4Months: {
        minimumTimeServedDate: relativeFixtureDate(
          { years: -8, months: -1 },
          { months: 4 },
        ),
      },
      usMiIneligibleForAnnualReclassification: notDueForAnnualReview,
      usMiNotHas2026PolicyAssessmentInStatePrisonCustody: {
        latest2026PolicyAssessmentDate: null,
      },
      usMiCustodyLevelLowerThanRecommended2026Policy: {
        custodyLevel: "Level IV",
        recommendedCustodyLevel: "Level V",
        upcomingEligibilityDate: relativeFixtureDate({ days: -5 }),
      },
      usMiOriginallyAssessedLowerThan2026PolicyRecommendedAtAssessmentDate: {
        originallyAssessedLevel: "IV",
        recommendedCustodyLevel: "MAXIMUM",
      },
      usMiNoWaiverOrBedspaceWaiverBelow2026PolicyRecommended: {
        waiverReason: null,
        latestTrueSecurityLevel: "IV",
        recommendedCustodyLevel: "MAXIMUM",
      },
    },
    ineligibleCriteria: {},
    formInformation: recentMisconductFormInformation,
    metadata: {},
    isEligible: true,
    isAlmostEligible: false,
  }),
  eligibleBedspaceWaiver: makeRecordFixture(usMiReviewClassificationSchema, {
    stateCode: "US_MI",
    externalId: "RES022",
    officerId: "OFFICER8",
    locationId: "FACILITY2",
    eligibleCriteria: {
      inStatePrisonCustodyAtLeast4Months: {
        minimumTimeServedDate: relativeFixtureDate({ months: -2 }),
      },
      usMiIneligibleForAnnualReclassification: notDueForAnnualReview,
      usMiNotHas2026PolicyAssessmentInStatePrisonCustody: {
        latest2026PolicyAssessmentDate: null,
      },
      usMiCustodyLevelLowerThanRecommended2026Policy: {
        custodyLevel: "Level I",
        recommendedCustodyLevel: "Level II",
        upcomingEligibilityDate: relativeFixtureDate({ days: -1 }),
      },
      usMiOriginallyAssessedLowerThan2026PolicyRecommendedAtAssessmentDate: {
        originallyAssessedLevel: "I",
        recommendedCustodyLevel: "RESTRICTIVE_MINIMUM",
      },
      usMiNoWaiverOrBedspaceWaiverBelow2026PolicyRecommended: {
        waiverReason: "W03 - LACK OF BED SPACE.",
        latestTrueSecurityLevel: "I",
        recommendedCustodyLevel: "RESTRICTIVE_MINIMUM",
      },
    },
    ineligibleCriteria: {},
    formInformation: recentMisconductFormInformation,
    metadata: {},
    isEligible: true,
    isAlmostEligible: false,
  }),
} satisfies FixtureMapping<UsMiReviewClassificationRecord>;

const emptyFormInformation = {
  ...intervalDates,
  programCompleteCoreScore: null,
  programCompleteHighScore: null,
  goodBehPastYearScore: null,
  goodBehPastYearNotes: null,
  goodBehPastFourMonthScore: null,
  goodBehPastFourMonthNotes: null,
};

export const usMiAnnualClassificationReview2026PolicyFixtures = {
  eligibleFullForm: makeRecordFixture(usMiReviewClassificationSchema, {
    stateCode: "US_MI",
    externalId: "RES019",
    // The annual classification due date, which the BQ view exports as
    // opportunity_id so each review cycle gets its own updates document.
    opportunityId: relativeFixtureDate({ days: -14 }),
    locationId: "FACILITY1",
    eligibleDate: relativeFixtureDate({ days: -14 }),
    eligibleCriteria: {
      usMiCustodyLevelComparedToRecommended2026Policy: {
        custodyLevel: "MEDIUM",
        recommendedCustodyLevel: "MINIMUM",
        upcomingEligibilityDate: relativeFixtureDate({ days: -14 }),
      },
      hasInitialClassificationInStatePrisonCustody: {
        initialClassificationDate: relativeFixtureDate({ years: -2 }),
        initialClassificationDecisionDate: relativeFixtureDate({ years: -2 }),
        initialAssessmentDate: relativeFixtureDate({ years: -2, days: -7 }),
        mostRecentPrisonCustodyStartDate: relativeFixtureDate({
          years: -2,
          days: -30,
        }),
      },
      usMiAtLeast12MonthsSinceLatestAssessment: null,
    },
    ineligibleCriteria: {},
    formInformation: {
      ...intervalDates,
      ageNotes: { age: 34 },
      ageScore: 1,
      vfoNotes: {
        assessmentDate: relativeFixtureDate({ years: -1 }),
        vfoLevel: "LOW",
        vfoLevelDetail: null,
      },
      vfoScore: 0,
      currentViolentIncNotes: null,
      currentViolentIncScore: 0,
      pastViolentIncNotes: null,
      pastViolentIncScore: 0,
      currentFightThreatPowIncNotes: null,
      currentFightThreatPowIncScore: 0,
      pastFightThreatPowIncNotes: null,
      pastFightThreatPowIncScore: 0,
      currentOtherIncNotes: {
        incidentsList: [
          {
            incarcerationIncidentId: 1001,
            incidentClass: "III",
            incidentDate: relativeFixtureDate({ months: -5 }),
            incidentTimePeriod: "PAST_12_MONTHS",
            infractionTypeRawText: "OUT OF PLACE",
          },
        ],
        latestIncidentDate: relativeFixtureDate({ months: -5 }),
      },
      currentOtherIncScore: 1,
      felonyConvictionsNotes: [
        {
          description: "FIXTURE OFFENSE",
          imposedDate: relativeFixtureDate({ years: -3 }),
          statute: "000.000",
        },
      ],
      pastAdSegNotes: { numAdSegStartsInPast36Months: 0, adSegStartsList: [] },
      pastAdSegScore: 0,
      programCompleteCoreScore: -1,
      programCompleteCoreNotes: {
        coreProgramCompletionCount: 1,
        coreProgramCompletionsList: [
          {
            completionDate: relativeFixtureDate({ months: -8 }),
            programName: "FIXTURE CORE PROGRAM",
          },
        ],
      },
      programCompleteHighScore: 0,
      programCompleteHighNotes: {
        highProgramCompletionCount: 0,
        highProgramCompletionsList: [],
      },
      goodBehPastYearScore: 0,
      goodBehPastYearNotes: {
        adSegPlacementsList: [],
        incidentsList: [
          {
            incarcerationIncidentId: 1001,
            incidentClass: "III",
            incidentDate: relativeFixtureDate({ months: -5 }),
            infractionTypeRawText: "OUT OF PLACE",
          },
        ],
      },
      goodBehPastFourMonthScore: -1,
      goodBehPastFourMonthNotes: {
        latestAdSegPlacement: null,
        latestIncidents: [],
      },
      calculatedTotalScore: 0,
    },
    isEligible: true,
    isAlmostEligible: false,
    metadata: {
      tabName: "OVERDUE",
      annualClassificationDueDate: relativeFixtureDate({ days: -14 }),
    },
  }),
  eligibleMinimalForm: makeRecordFixture(usMiReviewClassificationSchema, {
    stateCode: "US_MI",
    externalId: "RES020",
    opportunityId: relativeFixtureDate({ days: 30 }),
    officerId: "MIOFFICER1",
    locationId: "FACILITY2",
    eligibleDate: relativeFixtureDate({ days: -3 }),
    eligibleCriteria: {
      usMiAtLeast12MonthsSinceLatestAssessment: null,
    },
    ineligibleCriteria: {},
    formInformation: emptyFormInformation,
    isEligible: true,
    isAlmostEligible: false,
    metadata: {
      annualClassificationDueDate: relativeFixtureDate({ days: 0 }),
    },
  }),
  ineligible: makeRecordFixture(usMiReviewClassificationSchema, {
    stateCode: "US_MI",
    externalId: "RES021",
    opportunityId: relativeFixtureDate({ months: 6 }),
    locationId: "FACILITY2",
    eligibleCriteria: {},
    ineligibleCriteria: {
      usMiAtLeast12MonthsSinceLatestAssessment: null,
    },
    formInformation: emptyFormInformation,
    isEligible: false,
    isAlmostEligible: false,
  }),
  eligibleNoEligibleDate: makeRecordFixture(usMiReviewClassificationSchema, {
    stateCode: "US_MI",
    externalId: "RES022",
    opportunityId: relativeFixtureDate({ days: 8 }),
    officerId: "OFFICER8",
    locationId: "FACILITY2",
    eligibleCriteria: {
      usMiAtLeast12MonthsSinceLatestAssessment: null,
    },
    ineligibleCriteria: {},
    formInformation: emptyFormInformation,
    isEligible: true,
    isAlmostEligible: false,
    metadata: {
      annualClassificationDueDate: relativeFixtureDate({ days: 60 }),
    },
  }),
} satisfies FixtureMapping<UsMiReviewClassificationRecord>;
