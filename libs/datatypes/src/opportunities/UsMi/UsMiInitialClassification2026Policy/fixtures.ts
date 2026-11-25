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
  UsMiInitialClassificationRecord,
  usMiInitialClassificationSchema,
} from "./schema";

// Window boundaries for the misconduct interval rows on the form.
const intervalDates = {
  zeroMonthsAgo: relativeFixtureDate(),
  sixMonthsAgo: relativeFixtureDate({ months: -6 }),
  twelveMonthsAgo: relativeFixtureDate({ months: -12 }),
  twentyFourMonthsAgo: relativeFixtureDate({ months: -24 }),
  thirtySixMonthsAgo: relativeFixtureDate({ months: -36 }),
};

const emptyFormInformation = {
  ...intervalDates,
  prevLevelFiveNotes: null,
  prevLevelFiveScore: null,
};

export const usMiInitialClassificationReview2026PolicyFixtures = {
  eligibleDueSoon: makeRecordFixture(usMiInitialClassificationSchema, {
    stateCode: "US_MI",
    externalId: "RES019",
    opportunityId: relativeFixtureDate({ days: -30 }),
    eligibleDate: relativeFixtureDate({ days: -7 }),
    eligibleCriteria: {
      notHasInitialClassificationInStatePrisonCustody: null,
    },
    ineligibleCriteria: {},
    formInformation: emptyFormInformation,
    metadata: {
      initialClassificationDueDate: relativeFixtureDate({ days: 14 }),
    },
    isEligible: true,
    isAlmostEligible: false,
  }),
  eligibleNoDueDate: makeRecordFixture(usMiInitialClassificationSchema, {
    stateCode: "US_MI",
    externalId: "RES020",
    opportunityId: relativeFixtureDate({ days: -10 }),
    eligibleDate: relativeFixtureDate({ days: -3 }),
    eligibleCriteria: {
      notHasInitialClassificationInStatePrisonCustody: null,
    },
    ineligibleCriteria: {},
    formInformation: emptyFormInformation,
    metadata: {},
    isEligible: true,
    isAlmostEligible: false,
  }),
  ineligible: makeRecordFixture(usMiInitialClassificationSchema, {
    stateCode: "US_MI",
    externalId: "RES021",
    opportunityId: relativeFixtureDate({ days: -90 }),
    eligibleCriteria: {},
    ineligibleCriteria: {
      notHasInitialClassificationInStatePrisonCustody: null,
    },
    formInformation: emptyFormInformation,
    metadata: {},
    isEligible: false,
    isAlmostEligible: false,
  }),
} satisfies FixtureMapping<UsMiInitialClassificationRecord>;
