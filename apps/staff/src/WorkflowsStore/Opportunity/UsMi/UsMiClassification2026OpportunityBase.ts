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

import { differenceInCalendarDays, startOfToday } from "date-fns";
import { DocumentData } from "firebase/firestore";

import { isHydrated } from "~hydration-utils";

import { Resident } from "../../Resident";
import { OpportunityBase } from "../OpportunityBase";
import { OpportunityTab, OpportunityTabGroup } from "../types";

/**
 * Shared tab and due-date behavior for the US_MI 2026 policy classification
 * opportunities.
 *
 * Officers move residents between tabs by marking them submitted with an
 * IN_PROGRESS or READY_FOR_SUPERVISOR subcategory. Eligible residents with no
 * action land in eligibleTabTitle. Subclasses with a due date override
 * classificationDueDate to drive isOverdue and the days-until-due column.
 */
export abstract class UsMiClassification2026OpportunityBase<
  ReferralRecord extends DocumentData,
> extends OpportunityBase<Resident, ReferralRecord> {
  get classificationDueDate(): Date | undefined {
    return undefined;
  }

  // Read from the record, not officer actions, so the alert stays with the
  // resident when they move between tabs.
  get isOverdue(): boolean {
    const days = this.daysUntilClassificationDue;
    return days !== undefined && days < 0;
  }

  // Negative once the due date has passed; 0 on the due date itself.
  get daysUntilClassificationDue(): number | undefined {
    const due = this.classificationDueDate;
    return due ? differenceInCalendarDays(due, startOfToday()) : undefined;
  }

  // The tab for eligible residents no one has acted on yet.
  get eligibleTabTitle(): OpportunityTab {
    return "Eligible Now";
  }

  tabTitle(): OpportunityTab {
    if (this.denied) return this.deniedTabTitle;
    if (this.isSubmitted) {
      switch (this.submittedUpdate?.subcategory) {
        case "IN_PROGRESS":
          return "In Progress";
        case "READY_FOR_SUPERVISOR":
          return "Ready for Supervisor Approval";
        default:
          return this.submittedTabTitle;
      }
    }
    if (this.isInSupervisorReview) return this.supervisorReviewTabTitle;
    if (this.isGrantApproved) return this.grantApprovedTabTitle;
    if (this.almostEligible) return "Almost Eligible";
    if (this.isIneligible) return "Not Currently Eligible";
    return this.eligibleTabTitle;
  }

  eligibilityStatusLabel(
    includeReasons?: boolean,
    category?: OpportunityTabGroup,
  ): string | null {
    // Submitted residents show their own submitted tab ("In Progress" or
    // "Ready for Supervisor Approval"), not the configured submittedTabTitle.
    if (
      isHydrated(this) &&
      this.isSubmitted &&
      !this.denial &&
      !this.isPendingOverdue
    ) {
      return this.tabTitle();
    }
    return super.eligibilityStatusLabel(includeReasons, category);
  }
}
