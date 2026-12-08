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

import { DocumentData } from "firebase/firestore";

import {
  UsTxRecentBoardDecision,
  UsTxRemovalFromElectronicMonitoringRecord,
  usTxRemovalFromElectronicMonitoringSchema,
} from "~datatypes";

import {
  OPPORTUNITY_STATUS_COLORS,
  StatusPalette,
} from "../../../../core/utils/workflowsUtils";
import { Client } from "../../../Client";
import { OpportunityBase } from "../../OpportunityBase";
import { OpportunityTab, OpportunityTabGroup } from "../../types";
import { US_TX_RECENT_BOARD_DECISIONS_TAB_TITLE } from "./constants";

const BOARD_DECISION_STATUS_LABELS: Record<UsTxRecentBoardDecision, string> = {
  APPROVED: "Board approved",
  REJECTED: "Board rejected",
  RETURNED: "Returned for revisions",
};

const BOARD_DECISION_STATUS_PALETTES: Record<
  UsTxRecentBoardDecision,
  StatusPalette
> = {
  APPROVED: OPPORTUNITY_STATUS_COLORS.eligible,
  REJECTED: OPPORTUNITY_STATUS_COLORS.ineligible,
  RETURNED: OPPORTUNITY_STATUS_COLORS.almostEligible,
};

export class UsTxRemovalFromElectronicMonitoringOpportunity extends OpportunityBase<
  Client,
  UsTxRemovalFromElectronicMonitoringRecord["output"]
> {
  readonly hideUnknownCaseNoteDates = true;

  constructor(client: Client, record: DocumentData) {
    super(
      client,
      "usTxRemovalFromElectronicMonitoring",
      client.rootStore,
      usTxRemovalFromElectronicMonitoringSchema.parse(record),
    );
  }

  get recentBoardDecision(): UsTxRecentBoardDecision | undefined {
    return this.record.metadata.recentBoardDecision;
  }

  get recentBoardDecisionDate(): Date | undefined {
    return this.record.metadata.recentBoardDecisionDate;
  }

  // A Board vote newer than the officer's Submitted mark clears that mark.
  get latestTransitionDate(): Date | undefined {
    return this.recentBoardDecisionDate;
  }

  // Once the Board has decided, the officer has no status left to update, so
  // clients in Recent Board Decisions get no status menu or Revert Changes link.
  get statusChangesLocked(): boolean {
    return !!this.recentBoardDecision;
  }

  get customStatusPalette(): StatusPalette | undefined {
    if (!this.recentBoardDecision) return undefined;
    return BOARD_DECISION_STATUS_PALETTES[this.recentBoardDecision];
  }

  eligibilityStatusLabel(
    includeReasons?: boolean,
    category?: OpportunityTabGroup,
  ): string | null {
    if (this.recentBoardDecision) {
      return BOARD_DECISION_STATUS_LABELS[this.recentBoardDecision];
    }
    return super.eligibilityStatusLabel(includeReasons, category);
  }

  // A recent Board decision wins over the Submitted mark, a snooze, and
  // eligibility, since the record can be ineligible for other reasons.
  tabTitle(category?: OpportunityTabGroup): OpportunityTab {
    if (this.recentBoardDecision) return US_TX_RECENT_BOARD_DECISIONS_TAB_TITLE;

    const title = super.tabTitle(category);
    const configuredTabs = Object.values(this.config.tabGroups ?? {}).flat();
    return title === "Eligible Now" &&
      configuredTabs.includes("Ready for Review")
      ? "Ready for Review"
      : title;
  }

  // TODO(#8429): Add caseNoteHeaders field to the admin panel config
  // Lists every section the record emits. Any section left off this list
  // follows the key order of the caseNotes map, which can differ by client.
  get caseNoteHeaders(): string[] {
    return [
      "Current Employment",
      "Programs in Progress",
      "Completed Programs",
      "Drug Screens",
      "Open Violations",
      "Most Recent Closed Violations",
    ];
  }
}
