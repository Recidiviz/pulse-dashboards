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

import { FC } from "react";

import { useUsNeTranslations } from "~@jii/translation";
import { Sans18 } from "~design-system";

import {
  Goal,
  GoalCard,
  GoalDivider,
  GoalsProps,
  UsNeActionStep,
} from "./UsNeFocusAreaGoals";

/**
 * Non-interactive version of the UsNeFocusAreaGoals component, for use in displaying the
 * sample Success Plan.
 */
export const UsNeFocusAreaGoalsDisplay: FC<GoalsProps> = ({
  goal,
  actionSteps,
}) => {
  const { t } = useUsNeTranslations();

  return (
    <GoalCard>
      <Goal $columns={false}>
        <Sans18>{goal}</Sans18>
      </Goal>

      <GoalDivider />

      {actionSteps.map(({ description, targetDate }) => {
        // The description should not be null in practice; this is for type safety
        if (!description) return null;

        return (
          <UsNeActionStep
            key={description}
            description={description}
            targetDate={targetDate}
            t={t}
            isInteractive={false}
          />
        );
      })}
    </GoalCard>
  );
};
