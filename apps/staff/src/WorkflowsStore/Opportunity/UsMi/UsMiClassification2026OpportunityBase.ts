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

import {
  OPPORTUNITY_STATUS_COLORS,
  StatusPalette,
} from "../../../core/utils/workflowsUtils";
import { Resident } from "../../Resident";
import { OpportunityBase } from "../OpportunityBase";
import { ActedOnOverride, OpportunityTab, OpportunityTabGroup } from "../types";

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

  // These opportunities have no Almost Eligible tab, so a record the backend
  // still flags as almost eligible is treated as ineligible instead.
  get almostEligible(): boolean {
    return false;
  }

  // The tab for eligible residents no one has acted on yet.
  get eligibleTabTitle(): OpportunityTab {
    return "Eligible Now";
  }

  // Finalizing outranks a denial, so a resident marked ineligible and then
  // finalized leaves the denied tab.
  tabTitle(): OpportunityTab {
    if (this.isCompleted) return "Finalized";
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
    if (this.isIneligible) return "Not Currently Eligible";
    return this.eligibleTabTitle;
  }

  // A finalized classification credits whoever finalized it. A submitted one
  // names its tab, such as "Ready for Supervisor Approval", rather than the
  // configured submitted title. Denials keep the default line.
  get actedOnOverride(): ActedOnOverride | undefined {
    const completed = this.updates?.completed?.update;
    if (completed) {
      // The date is null until Firestore confirms the serverTimestamp write.
      if (!completed.date) return undefined;
      return {
        text: "Finalized",
        by: completed.by,
        date: completed.date.toDate(),
      };
    }

    const submitted = this.submittedUpdate;
    if (this.isSubmitted && !this.denial && submitted?.date) {
      return {
        text: this.tabTitle(),
        by: submitted.by,
        date: submitted.date.toDate(),
      };
    }

    return undefined;
  }

  eligibilityStatusLabel(
    includeReasons?: boolean,
    category?: OpportunityTabGroup,
  ): string | null {
    if (this.isCompleted) {
      return "Finalized";
    }

    if (
      isHydrated(this) &&
      this.isSubmitted &&
      !this.denial &&
      !this.isPendingOverdue
    ) {
      return this.tabTitle();
    }
    // Untouched eligible residents show their tab, such as "Due". Denied and
    // overdue residents fall through to the base labels.
    if (
      isHydrated(this) &&
      this.isEligible &&
      !this.denial &&
      !this.isSubmitted
    ) {
      return this.tabTitle();
    }
    return super.eligibilityStatusLabel(includeReasons, category);
  }

  // A finalized classification is final. Reverting would only clear the
  // submitted update and leave the resident in the Finalized tab.
  get statusChangesLocked(): boolean {
    return this.isCompleted;
  }

  // The record stays eligible until the backend picks up the finalized
  // classification, so finalized residents get the submitted colors meanwhile.
  get customStatusPalette(): StatusPalette | undefined {
    if (this.isCompleted) return OPPORTUNITY_STATUS_COLORS.submitted;
    return super.customStatusPalette;
  }
}
