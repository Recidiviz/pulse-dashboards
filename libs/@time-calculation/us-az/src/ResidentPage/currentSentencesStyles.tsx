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

import { palette, spacing, typography } from "~design-system";

/**
 * The Current sentences section's styles: the structure strip and the count
 * rows, as the Time Comp prototype draws them.
 */

/** The strip across the top: the stage boxes, then the structure line and note. */
export const StructureStrip = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${rem(spacing.md)} ${rem(spacing.xl)};
  padding: ${rem(14)} ${rem(spacing.md)};
  border: 1px solid ${palette.slate20};
  border-radius: ${rem(8)};
  background-color: ${palette.marble3};
`;

export const Stages = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${rem(12)};
`;

export const Stage = styled.div`
  display: flex;
  align-items: center;
  gap: ${rem(12)};
`;

/**
 * A stage's counts. Concurrent counts stack one above the other inside a
 * dashed box, with the separator between them.
 */
export const StageCounts = styled.div<{ $isConcurrent: boolean }>`
  display: flex;
  flex-direction: ${({ $isConcurrent }) => ($isConcurrent ? "column" : "row")};
  align-items: stretch;
  gap: ${rem(6)};
  padding: ${({ $isConcurrent }) => ($isConcurrent ? rem(8) : 0)};
  border: 1px dashed
    ${({ $isConcurrent }) => ($isConcurrent ? palette.slate60 : "transparent")};
  border-radius: ${rem(8)};
`;

export const CountBox = styled.div<{ $isControlling: boolean }>`
  ${typography.Sans14}
  font-weight: 600;
  text-align: center;
  padding: ${rem(4)} ${rem(10)};
  border: 1px solid ${palette.slate60};
  border-radius: ${rem(6)};
  background-color: ${({ $isControlling }) =>
    $isControlling ? palette.slate85 : palette.white};
  color: ${({ $isControlling }) =>
    $isControlling ? palette.white : palette.pine1};
`;

export const StageArrow = styled.span`
  ${typography.Sans16}
  color: ${palette.slate60};
`;

export const ConcurrentSeparator = styled.div`
  ${typography.Sans12}
  color: ${palette.slate70};
  text-align: center;
  white-space: nowrap;
`;

export const StructureText = styled.div`
  ${typography.Sans14}
  display: flex;
  flex: 1 1 ${rem(260)};
  flex-direction: column;
  gap: ${rem(2)};
  min-width: 0;
  color: ${palette.slate85};
`;

export const StructureLine = styled.span`
  font-weight: 600;
  color: ${palette.pine1};
`;

export const CountGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(10)};
`;

export const CountGroupHeading = styled.h5`
  ${typography.Sans16}
  font-weight: 600;
  color: ${palette.pine1};
  margin: 0;
`;

export const CountGroupTally = styled.span`
  font-weight: 400;
  color: ${palette.slate70};
`;

/** One count's row. Clipped so the controlling banner keeps the corners. */
export const CountRow = styled.article`
  border: 1px solid ${palette.slate30};
  border-radius: ${rem(8)};
  background-color: ${palette.white};
  overflow: hidden;
`;

export const ControllingBanner = styled.div`
  ${typography.Sans12}
  font-weight: 600;
  padding: ${rem(5)} ${rem(spacing.md)};
  background-color: ${palette.slate85};
  color: ${palette.white};
`;

export const CountSummary = styled.div`
  display: grid;
  grid-template-columns: ${rem(28)} minmax(0, 1fr) auto;
  gap: ${rem(12)};
  align-items: start;
  padding: ${rem(14)} ${rem(spacing.md)};
`;

export const CountNumber = styled.span`
  ${typography.Sans14}
  font-weight: 600;
  color: ${palette.pine1};
`;

export const CountTitle = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(4)};
  min-width: 0;
`;

export const CountOffense = styled.span`
  ${typography.Sans16}
  font-weight: 600;
  color: ${palette.pine1};
`;

export const CountStatute = styled.span`
  ${typography.Sans14}
  color: ${palette.slate70};
`;

export const CountRelationship = styled.span`
  ${typography.Sans14}
  color: ${palette.slate85};
`;

export const CountChips = styled.span`
  display: flex;
  flex-wrap: wrap;
  gap: ${rem(6)};
`;

export const CountChip = styled.span`
  ${typography.Sans12}
  line-height: ${rem(18)};
  padding: 0 ${rem(7)};
  border: 1px solid ${palette.slate30};
  border-radius: ${rem(999)};
  color: ${palette.slate85};
  white-space: nowrap;
`;

export const CaseNumber = styled.span`
  ${typography.Sans14}
  color: ${palette.slate70};
  white-space: nowrap;
`;
