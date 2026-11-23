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
import styled from "styled-components";

import { palette } from "~design-system";

// "default" is taller with dark green fill
// "slim" is thinner with brighter green fill and a quicker transition
const VARIANTS = {
  default: {
    height: rem(12),
    trackColor: palette.marble5,
    transition: "width 0.3s ease",
    fillColor: palette.pine4,
  },
  slim: {
    height: rem(8),
    trackColor: palette.slate10,
    transition: "width 0.2s ease-in-out",
    fillColor: palette.signal.highlight,
  },
};

type ProgressBarVariant = keyof typeof VARIANTS;

const Track = styled.div<{ $variant: ProgressBarVariant }>`
  width: 100%;
  height: ${({ $variant }) => VARIANTS[$variant].height};
  border-radius: ${rem(8)};
  overflow: hidden;
  background-color: ${({ $variant }) => VARIANTS[$variant].trackColor};
`;

const Fill = styled.div<{ $width: number; $variant: ProgressBarVariant }>`
  width: ${({ $width }) => $width}%;
  transition: ${({ $variant }) => VARIANTS[$variant].transition};
  border-radius: ${rem(8)};
  height: 100%;
  background-color: ${({ $variant }) => VARIANTS[$variant].fillColor};
`;

/**
 * A bar filled to the given percent, from 0 to 100.
 */
export const ProgressBar = ({
  percentDone,
  variant = "default",
}: {
  percentDone: number;
  variant?: ProgressBarVariant;
}) => (
  <Track $variant={variant}>
    <Fill $width={percentDone} $variant={variant} />
  </Track>
);
