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

import { sum } from "lodash";

import { PartialRecord } from "../../../../../../utils/typeUtils";
import { OpportunityTab } from "../../../../types";
import { IneligibleRecordsInOpportunityManager } from "../../../interfaces/OpportunityConfiguration";
import { ApiOpportunityConfiguration } from "../../ApiOpportunityConfigurationImpl";

export class UsMiClassification2026Configuration extends ApiOpportunityConfiguration {
  // Counts every resident shown in one of this opportunity's tabs except
  // Finalized. Residents whose tab isn't configured, such as Not Currently
  // Eligible, appear on no tab and so aren't counted.
  countFromTabCounts = (counts: PartialRecord<OpportunityTab, number>) => {
    const tabs = new Set(Object.values(this.tabGroups).flat());
    tabs.delete("Finalized");
    return sum([...tabs].map((tab) => counts[tab] ?? 0));
  };

  get sidebarComponents() {
    return [...super.sidebarComponents, "PastClassifications"];
  }

  // Officers mark ineligible residents In Progress or Ready for Supervisor
  // Approval from the resident's profile.
  get ineligibleRecordsInOpportunityManager(): IneligibleRecordsInOpportunityManager {
    return "submitted";
  }
}
