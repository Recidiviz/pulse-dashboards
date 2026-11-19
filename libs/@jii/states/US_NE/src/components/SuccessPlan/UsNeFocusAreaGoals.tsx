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

import { rem } from "polished";
import { FC, useState } from "react";
import styled, { css } from "styled-components";

import { Card, Checkbox, Chip, SlateCopy } from "~@jii/common-ui";
import { useUsNeTranslations, UsNeTFunction } from "~@jii/translation";
import { Icon, palette, Sans14, Sans16, Sans18, spacing } from "~design-system";

import { FocusAreas } from "./UsNeFocusAreasSection";

const GOAL_CARD_COLUMN_WIDTH = 42;

const GoalCard = styled(Card)`
  padding-left: 0;
  padding-right: 0;

  > :not(hr) {
    padding-left: ${rem(spacing.lg)};
    padding-right: ${rem(spacing.lg)};
  }
`;

const GoalExpander = styled.button`
  background: none;
  border: none;
  padding: 0;
  justify-self: left;
`;

const Goal = styled.div<{ $columns: boolean }>`
  ${({ $columns }) =>
    $columns &&
    css`
      display: grid;
      grid-template-columns: ${rem(GOAL_CARD_COLUMN_WIDTH)} 1fr auto;
      column-gap: ${rem(spacing.xs)};
      align-items: center;
    `}
`;

const NoStepsGoal = styled(Sans18)`
  margin-bottom: ${rem(spacing.sm)};
`;

const StepCheckbox = styled(Checkbox)`
  justify-self: left;
`;

export const Divider = styled.hr`
  border: none;
  border-top: 1px solid ${palette.slate30Opaque};

  margin-top: ${rem(spacing.lg)};
`;

const StepColumns = styled.div<{ $columns: boolean }>`
  ${({ $columns }) =>
    $columns &&
    css`
      display: grid;
      grid-template-columns: ${rem(GOAL_CARD_COLUMN_WIDTH)} auto;
      column-gap: ${rem(spacing.xs)};
    `}

  margin-top: ${rem(spacing.md)};
  &:not(:last-child) {
    padding-bottom: ${rem(spacing.md)};
  }
`;

const TargetDateInfo = styled(Sans14)`
  color: ${palette.slate85};
  margin-top: ${rem(spacing.sm)};
`;

type ActionStepProps = {
  description: string;
  targetDate: Date | null;
  t: UsNeTFunction;
  isInteractive: boolean;
};

type GoalsProps = Pick<FocusAreas[number], "goal" | "actionSteps"> & {
  isInteractive: boolean;
};

const UsNeActionStep: FC<ActionStepProps> = ({
  description,
  targetDate,
  t,
  isInteractive,
}) => {
  const dateText = targetDate
    ? t(($) => $.successPlan.actionStep.targetDate, { targetDate })
    : t(($) => $.successPlan.actionStep.noTargetDate);

  return (
    <StepColumns $columns={isInteractive}>
      {/* TODO(OBT-54573): Control this input and send to database */}
      {isInteractive && <StepCheckbox $size={24} />}
      <div>
        <Sans16>{description}</Sans16>
        <TargetDateInfo>{dateText}</TargetDateInfo>
      </div>
    </StepColumns>
  );
};

export const UsNeFocusAreaGoals: FC<GoalsProps> = ({
  goal,
  actionSteps,
  isInteractive,
}) => {
  const [showGoals, setShowGoals] = useState(true);
  const { t } = useUsNeTranslations();

  // TODO(OBT-54573): Replace with the actual count of checked-off steps
  const numCompletedSteps = 0;
  const numSteps = actionSteps.length;
  const stepCount = t(($) => $.successPlan.goal.numberStepsDone, {
    number: numCompletedSteps,
    total: numSteps,
  });

  const { noSteps, hideLabel, showLabel } = t(($) => $.successPlan.goal, {
    returnObjects: true,
  });

  if (numSteps === 0) {
    return (
      <Card>
        <NoStepsGoal>{goal}</NoStepsGoal>
        <SlateCopy>{noSteps}</SlateCopy>
      </Card>
    );
  }

  return (
    <GoalCard>
      <Goal $columns={isInteractive}>
        {isInteractive && (
          <GoalExpander
            onClick={() => {
              setShowGoals(!showGoals);
            }}
            aria-label={showGoals ? hideLabel : showLabel}
          >
            <Icon
              kind="ChevronDown"
              size={24}
              strokeWidth={2}
              rotate={showGoals ? 0 : 180}
            />
          </GoalExpander>
        )}
        <Sans18>{goal}</Sans18>
        {isInteractive && <Chip color={"gray"}>{stepCount}</Chip>}
      </Goal>

      {showGoals && (
        <>
          <Divider />

          {actionSteps.map(({ description, targetDate }) => {
            // The description should not be null in practice; this is for type safety
            if (!description) return null;

            return (
              <UsNeActionStep
                key={description}
                description={description}
                targetDate={targetDate}
                t={t}
                isInteractive={isInteractive}
              />
            );
          })}
        </>
      )}
    </GoalCard>
  );
};
