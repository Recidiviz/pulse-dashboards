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

import { mix, rem } from "polished";
import { ReactNode } from "react";
import styled from "styled-components";

import { Icon, IconSVG, palette, spacing, typography } from "~design-system";

// The tints are opaque so the title keeps 4.5:1 contrast whatever the page
// background is behind the block.
const TONES = {
  error: {
    accent: palette.logoRed,
    background: mix(0.04, palette.logoRed, palette.white),
    icon: palette.signal.warning,
  },
};

export type CalculationIssueTone = keyof typeof TONES;

const Region = styled.div<{ $tone: CalculationIssueTone }>`
  background: ${({ $tone }) => TONES[$tone].background};
  border-left: ${rem(4)} solid ${({ $tone }) => TONES[$tone].accent};
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.md)};
  margin-bottom: ${rem(20)};
  padding: ${rem(spacing.md)} ${rem(spacing.md)} ${rem(spacing.md)} ${rem(22)};
`;

const Title = styled.h3`
  ${typography.Sans12}

  color: ${palette.slate80};
  font-weight: 700;
  letter-spacing: 0.02em;
  margin: 0;
  text-transform: uppercase;
`;

const Body = styled.p`
  ${typography.Sans14}

  color: ${palette.pine1};
  margin: 0;
`;

const List = styled.ul`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.sm)};
  list-style: none;
  margin: 0;
  padding: 0;
`;

const Item = styled.li`
  ${typography.Sans14}

  align-items: flex-start;
  color: ${palette.pine1};
  display: flex;
  gap: ${rem(spacing.sm)};
`;

const ItemIcon = styled(Icon)`
  flex-shrink: 0;
`;

/**
 * A tinted block with a colored left border that lists problems the sentence
 * calculation found, one icon-marked line per problem, under a short
 * uppercase title and a sentence about what the problems mean for the dates.
 */
export function CalculationIssues({
  tone,
  label,
  title,
  description,
  issues,
}: {
  tone: CalculationIssueTone;
  /** The region's accessible name. */
  label: string;
  title: string;
  description: ReactNode;
  issues: string[];
}) {
  return (
    <Region $tone={tone} role="region" aria-label={label}>
      <Title>{title}</Title>
      <Body>{description}</Body>
      <List>
        {issues.map((issue) => (
          <Item key={issue}>
            <ItemIcon
              kind={IconSVG["Error"]}
              size={16}
              color={TONES[tone].icon}
              aria-hidden="true"
            />
            {issue}
          </Item>
        ))}
      </List>
    </Region>
  );
}
