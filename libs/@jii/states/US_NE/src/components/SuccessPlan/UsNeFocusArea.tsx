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

import { toTitleCase } from "@artsy/to-title-case";
import { rem } from "polished";
import { FC } from "react";
import styled from "styled-components";

import { Card } from "~@jii/common-ui";
import { styles as copyWrapperStyles } from "~@jii/common-ui";
import { useUsNeTranslations } from "~@jii/translation";
import { palette, Sans14, Sans24, spacing } from "~design-system";

import { UsNeFocusAreaGoals } from "./UsNeFocusAreaGoals";
import { UsNeFocusAreaGoalsDisplay } from "./UsNeFocusAreaGoalsDisplay";
import { FocusAreas } from "./UsNeFocusAreasSection";

type FocusAreaProps = {
  area: FocusAreas[number];
  index: number;
  numAreas: number;
  isInteractive: boolean;
};

const Eyebrow = styled(Sans14)`
  color: ${palette.slate90};
  text-transform: uppercase;
  margin-bottom: ${rem(spacing.sm)};
`;

const FocusAreaName = styled(Sans24)`
  margin-bottom: ${rem(spacing.md)};
`;

const Callout = styled(Card)`
  border: 0;
  background-color: ${palette.marble3};
  padding: ${rem(spacing.md)} ${rem(spacing.lg)};
  margin-bottom: ${rem(36)};
`;

const FreeTextCopy = styled.div`
  ${copyWrapperStyles}

  margin-bottom: 0;
`;

export const UsNeFocusArea: FC<FocusAreaProps> = ({
  area,
  index,
  numAreas,
  isInteractive,
}) => {
  const { t } = useUsNeTranslations();
  const { benefitLabel, goalsLabel, exampleGoalsLabel } = t(
    ($) => $.successPlan.focusAreas,
    {
      returnObjects: true,
    },
  );

  // The description should not be null in practice; this is for type safety
  if (!area.description) {
    return null;
  }

  return (
    <Card>
      <Eyebrow>
        {t(($) => $.successPlan.focusAreas.areaLabel, {
          number: index + 1,
          total: numAreas,
        })}
      </Eyebrow>

      <FocusAreaName>
        {toTitleCase(area.description.toLowerCase())}
      </FocusAreaName>

      <Callout>
        <Eyebrow>{benefitLabel}</Eyebrow>
        <FreeTextCopy>{area.benefit}</FreeTextCopy>
      </Callout>

      {isInteractive ? (
        <>
          <h3>{goalsLabel}</h3>
          <UsNeFocusAreaGoals
            goal={area.goal}
            actionSteps={area.actionSteps}
            focusArea={area.description}
          />
        </>
      ) : (
        <>
          <h3>{exampleGoalsLabel}</h3>
          <UsNeFocusAreaGoalsDisplay
            goal={area.goal}
            actionSteps={area.actionSteps}
            focusArea={area.description}
          />
        </>
      )}
    </Card>
  );
};
