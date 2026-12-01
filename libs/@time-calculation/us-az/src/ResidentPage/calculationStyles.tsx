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
import styled, { css } from "styled-components";

import { palette, spacing, typography } from "~design-system";

import { UsAzReleaseStatus } from "../types";

/**
 * The sentence calculation section's styles. The card and title follow the
 * parole case profile's ParoleSectionCard and ParoleSectionTitle, and the
 * table's text follows the parole docket's CaseloadTable; the table's columns
 * follow the Time Comp prototype.
 */

export const Section = styled.section`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.md)};
`;

export const SectionHeader = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: ${rem(spacing.sm)} ${rem(spacing.md)};
`;

export const SectionTitle = styled.h2`
  ${typography.Sans18}
  font-size: ${rem(20)};
  line-height: ${rem(28)};
  font-weight: 600;
  color: ${palette.pine1};
  margin: 0;
`;

/** The "calculated as of" and "ACIS synced" dates beside the title. */
export const AsOfPill = styled.span`
  ${typography.Sans12}
  padding: ${rem(2)} ${rem(10)};
  border-radius: ${rem(999)};
  background-color: ${palette.slate10};
  color: ${palette.slate85};
  white-space: nowrap;
`;

export const Card = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.md)};
  border: 1px solid ${palette.slate20};
  border-radius: ${rem(10)};
  background-color: ${palette.white};
  padding: ${rem(spacing.lg)};
`;

export const EarliestRelease = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: ${rem(spacing.xs)};
`;

export const EarliestReleaseHeadline = styled.div`
  ${typography.Sans18}
  font-size: ${rem(20)};
  line-height: ${rem(28)};
  font-weight: 600;
  color: ${palette.pine1};
`;

export const EarliestReleaseDate = styled.span`
  font-weight: 400;
`;

export const EarliestReleaseNote = styled.div`
  ${typography.Sans14}
  color: ${palette.slate70};
`;

const pillBase = css`
  ${typography.Sans12}
  display: inline-block;
  padding: ${rem(1)} ${rem(8)};
  border: 1px solid transparent;
  border-radius: ${rem(999)};
  white-space: nowrap;
`;

/** The "Earliest release · status" tag above the headline. */
export const EarliestReleasePill = styled.span`
  ${pillBase}
  background-color: ${palette.slate10};
  color: ${palette.slate85};
`;

const STATUS_PILL_STYLES: Record<UsAzReleaseStatus, ReturnType<typeof css>> = {
  ELIGIBLE: css`
    background-color: ${palette.slate10};
    border-color: ${palette.slate10};
    color: ${palette.pine1};
  `,
  TENTATIVE: css`
    background-color: ${palette.white};
    border-style: dashed;
    border-color: ${palette.slate70};
    color: ${palette.pine1};
  `,
  PROJECTED_RELEASE: css`
    background-color: ${palette.slate10};
    border-color: ${palette.slate10};
    color: ${palette.pine1};
    font-weight: 600;
  `,
  CALCULATED: css`
    background-color: ${palette.marble2};
    border-color: ${palette.marble2};
    color: ${palette.slate85};
  `,
  NOT_ELIGIBLE: css`
    background-color: ${palette.white};
    border-color: ${palette.slate20};
    color: ${palette.slate70};
  `,
  RELEASED: css`
    background-color: ${palette.white};
    border-color: ${palette.slate20};
    color: ${palette.slate70};
  `,
  PASSED: css`
    background-color: ${palette.white};
    border-color: ${palette.slate20};
    color: ${palette.slate70};
  `,
  NOT_APPLICABLE: css`
    background-color: ${palette.white};
    border-color: ${palette.slate20};
    color: ${palette.slate70};
  `,
};

/** A date's status, drawn as the prototype draws each status. */
export const StatusPill = styled.span<{ $status: UsAzReleaseStatus }>`
  ${pillBase}
  ${({ $status }) => STATUS_PILL_STYLES[$status]}
`;

/**
 * The ACIS comparison. A match reads quietly; a difference is outlined and
 * semibold so it is the first thing a tech sees.
 */
export const AcisPill = styled.span<{ $isDifferent: boolean }>`
  ${pillBase}
  color: ${({ $isDifferent }) =>
    $isDifferent ? palette.slate85 : palette.slate70};
  font-weight: ${({ $isDifferent }) => ($isDifferent ? 600 : 400)};
  border-color: ${({ $isDifferent }) =>
    $isDifferent ? palette.slate20 : "transparent"};
`;

// The table's text and rules are the parole docket's: a plain header row in
// slate, 14px cells in pine, and a rule under each row.
export const Table = styled.table`
  width: 100%;
  ${typography.Sans14};
  text-align: left;
  border-collapse: separate;
  border-spacing: 0;
`;

const sharedTableCellStyles = css`
  padding: ${rem(spacing.sm)};
  border-bottom: 1px solid ${palette.slate10};
  vertical-align: middle;

  &:first-child {
    padding-left: 0;
  }

  &:last-child {
    padding-right: 0;
  }
`;

/** How a column's header and cells line up. */
export type ColumnAlignment = "left" | "center" | "right";

export const HeaderCell = styled.th<{ $align?: ColumnAlignment }>`
  ${sharedTableCellStyles}
  color: ${palette.slate80};
  font-weight: unset;
  text-align: ${({ $align }) => $align ?? "left"};
`;

export const Row = styled.tr``;

export const Cell = styled.td<{ $align?: ColumnAlignment }>`
  ${sharedTableCellStyles}
  color: ${palette.pine1};
  text-align: ${({ $align }) => $align ?? "left"};
`;

/** The date's name. Semibold only on the earliest release's row. */
export const DateTypeLabel = styled.div<{ $isEarliest: boolean }>`
  font-weight: ${({ $isEarliest }) => ($isEarliest ? 600 : 400)};
`;

export const DateTypeDerivation = styled.div`
  ${typography.Sans14}
  color: ${palette.slate70};
`;

/** A date value. Muted when no date applies; semibold when it is the one that counts. */
export const DateValue = styled.span<{
  $isEmphasized: boolean;
  $isMuted: boolean;
}>`
  font-variant-numeric: tabular-nums;
  font-weight: ${({ $isEmphasized }) => ($isEmphasized ? 600 : 400)};
  color: ${({ $isMuted }) => ($isMuted ? palette.slate70 : palette.pine1)};
`;
