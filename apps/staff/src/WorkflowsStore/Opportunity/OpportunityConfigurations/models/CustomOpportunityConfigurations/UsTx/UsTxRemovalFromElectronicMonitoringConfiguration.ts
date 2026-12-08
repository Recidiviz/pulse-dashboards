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

import { OpportunityTableColumnId } from "../../../../../../core/OpportunityCaseloadView/HydratedOpportunityPersonList";
import { PartialRecord } from "../../../../../../utils/typeUtils";
import { OpportunityTab, OpportunityTabGroups } from "../../../../types";
import { US_TX_RECENT_BOARD_DECISIONS_TAB_TITLE } from "../../../../UsTx/UsTxRemovalFromElectronicMonitoringOpportunity/constants";
import { IneligibleRecordsInOpportunityManager } from "../../../interfaces/OpportunityConfiguration";
import { ApiOpportunityConfiguration } from "../../ApiOpportunityConfigurationImpl";

export class UsTxRemovalFromElectronicMonitoringConfiguration extends ApiOpportunityConfiguration {
  // Only clients who are eligible now count toward the headline, so "N clients
  // may be eligible" matches the Ready for Review tab. Almost Eligible clients
  // and recent Board decisions still appear on their own tabs.
  countFromTabCounts = (counts: PartialRecord<OpportunityTab, number>) =>
    (counts["Ready for Review"] ?? 0) + (counts["Eligible Now"] ?? 0);

  // Clients with a recent Board decision can have isEligible and
  // isAlmostEligible both false, including approved clients already off EM
  get ineligibleRecordsInOpportunityManager(): IneligibleRecordsInOpportunityManager {
    return "all";
  }

  // TODO(TX-1255): Remove the enabledColumns and tabGroups overrides once the
  // admin panel config includes the Recent Board Decisions tab and column.
  get enabledColumns(): Array<OpportunityTableColumnId> {
    const cols = super.enabledColumns;
    return cols.includes("US_TX_BOARD_DECISION_DATE")
      ? cols
      : [...cols, "US_TX_BOARD_DECISION_DATE"];
  }

  // Puts the Recent Board Decisions tab before Marked Ineligible in each group
  // the admin panel configures, or last when the group has no denied tab
  get tabGroups(): OpportunityTabGroups {
    return Object.fromEntries(
      Object.entries(super.tabGroups).map(([group, tabs]) => {
        if (tabs.includes(US_TX_RECENT_BOARD_DECISIONS_TAB_TITLE)) {
          return [group, tabs];
        }
        const deniedIndex = tabs.indexOf(this.deniedTabTitle);
        const insertAt = deniedIndex === -1 ? tabs.length : deniedIndex;
        return [
          group,
          [
            ...tabs.slice(0, insertAt),
            US_TX_RECENT_BOARD_DECISIONS_TAB_TITLE,
            ...tabs.slice(insertAt),
          ],
        ];
      }),
    );
  }
}
