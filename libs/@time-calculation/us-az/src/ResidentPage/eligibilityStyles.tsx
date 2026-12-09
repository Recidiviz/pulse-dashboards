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

import { UsAzConditionOutcome } from "../types";

/**
 * The eligibility checklists' styles: a note box for a violator, and one
 * panel per checklist with a tinted header, a row per condition, and a
 * summary of the open conditions at the foot, as the Time Comp prototype
 * draws them.
 */

/** The note that early release eligibility does not apply to a violator. */
export const EligibilityNote = styled.div`
  ${typography.Sans14}
  padding: ${rem(12)} ${rem(14)};
  border: 1px solid ${palette.slate20};
  border-radius: ${rem(8)};
  background-color: ${palette.marble3};
  color: ${palette.slate85};
`;

export const ChecklistPanel = styled.section`
  border: 1px solid ${palette.slate20};
  border-radius: ${rem(8)};
  overflow: hidden;
`;

/** The title with the tally and the status pill to its right. */
export const ChecklistHeader = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: ${rem(spacing.xs)} ${rem(spacing.sm)};
  padding: ${rem(11)} ${rem(spacing.md)};
  background-color: ${palette.marble3};
  border-bottom: 1px solid ${palette.slate10};
`;

export const ChecklistTitle = styled.h6`
  ${typography.Sans14}
  margin: 0;
  color: ${palette.pine1};
  font-weight: 600;
`;

export const ChecklistMeta = styled.div`
  display: flex;
  align-items: center;
  gap: ${rem(10)};
`;

export const ChecklistTally = styled.span`
  ${typography.Sans12}
  color: ${palette.slate70};
`;

/** One condition: the mark, the label, the result, and the source. */
export const ConditionRow = styled.div`
  ${typography.Sans14}
  display: grid;
  grid-template-columns: ${rem(24)} minmax(0, 1.4fr) minmax(0, 1.4fr) minmax(
      0,
      1fr
    );
  align-items: center;
  gap: ${rem(spacing.sm)};
  padding: ${rem(9)} ${rem(spacing.md)};
  color: ${palette.pine1};

  & + & {
    border-top: 1px solid ${palette.slate10};
  }
`;

/** The outcome mark: filled and quiet when met, outlined when pending or not met. */
export const ConditionMark = styled.span<{ $outcome: UsAzConditionOutcome }>`
  ${typography.Sans12}
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: ${rem(18)};
  height: ${rem(18)};
  border-radius: 50%;
  font-weight: 700;
  color: ${palette.pine1};
  background-color: ${({ $outcome }) =>
    $outcome === "MET" ? palette.slate10 : palette.white};
  border: 1px solid
    ${({ $outcome }) => ($outcome === "MET" ? palette.slate10 : palette.pine1)};
`;

/** The result reads semibold when the condition is still open. */
export const ConditionResult = styled.span<{ $isMet: boolean }>`
  font-weight: ${({ $isMet }) => ($isMet ? 400 : 600)};
`;

export const ConditionSource = styled.span`
  ${typography.Sans12}
  color: ${palette.slate70};
`;

export const ChecklistSummary = styled.div`
  ${typography.Sans12}
  padding: ${rem(10)} ${rem(spacing.md)};
  border-top: 1px solid ${palette.slate10};
  color: ${palette.slate85};
`;
