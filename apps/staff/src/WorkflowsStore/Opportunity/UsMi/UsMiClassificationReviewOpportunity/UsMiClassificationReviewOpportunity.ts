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

import { DocumentData } from "firebase/firestore";

import {
  UsMiClassificationReviewReferralRecord,
  usMiClassificationReviewSchemaForSupervisionLevelFormatter,
} from "~datatypes";

import { Client } from "../../../Client";
import { OpportunityBase } from "../../OpportunityBase";

export class UsMiClassificationReviewOpportunity extends OpportunityBase<
  Client,
  UsMiClassificationReviewReferralRecord["output"]
> {
  readonly hideUnknownCaseNoteDates = true;

  constructor(client: Client, record: DocumentData) {
    super(
      client,
      "usMiClassificationReview",
      client.rootStore,
      usMiClassificationReviewSchemaForSupervisionLevelFormatter((raw) =>
        client.rootStore.workflowsStore.formatSupervisionLevel(raw),
      ).parse(record),
    );
  }

  get eligibilityDate(): Date | undefined {
    if (!this.record) return;

    // TODO(MI-7815): Remove the legacy formats once `recidiviz-data#102592` lands & deploys
    return (
      super.eligibilityDate ??
      // updated
      this.record.eligibleCriteria
        .usMiPastInitialSupervisionClassificationReviewDate?.eligibleDate ??
      // legacy
      this.record.eligibleCriteria.usMiPastInitialClassificationReviewDate
        ?.eligibleDate ??
      // updated
      this.record.eligibleCriteria
        .usMiSixMonthsPastLastSupervisionClassificationReviewDate
        ?.eligibleDate ??
      // legacy
      this.record.eligibleCriteria.usMiSixMonthsPastLastClassificationReviewDate
        ?.eligibleDate
    );
  }
}
