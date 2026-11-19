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

import { Row } from "@tanstack/react-table";
import simplur from "simplur";

import { Opportunity } from "../../../WorkflowsStore";
import { UsMiClassification2026OpportunityBase } from "../../../WorkflowsStore/Opportunity/UsMi/UsMiClassification2026OpportunityBase";
import { WorkflowsBadgePill } from "../../BadgePill/BadgePill";

export function UsMiDaysUntilClassificationDueCell({
  row,
}: {
  row: Row<Opportunity>;
}) {
  const opp = row.original;
  if (!(opp instanceof UsMiClassification2026OpportunityBase)) return null;
  const days = opp.daysUntilClassificationDue;
  if (days === undefined) return "-";
  if (days < 0) return <WorkflowsBadgePill text="Overdue" palette="RED" />;
  if (days === 0)
    return <WorkflowsBadgePill text="Due Today" palette="GREEN" />;
  return <WorkflowsBadgePill text={simplur`${days} day[|s]`} palette="GREEN" />;
}
