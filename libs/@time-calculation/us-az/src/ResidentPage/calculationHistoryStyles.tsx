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

import { pillBase } from "./calculationStyles";

/**
 * The Recalculation history section's styles: the header that opens and
 * closes it, the date and kind filters, and the entry rows, laid out as the
 * Time Comp wireframe draws them.
 */

/** The header: the title and count at the left, the chevron at the right. */
export const HistoryToggle = styled.button`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${rem(spacing.md)};
  width: 100%;
  padding: 0;
  border: none;
  background: none;
  font: inherit;
  color: inherit;
  text-align: left;
  cursor: pointer;

  &:hover {
    color: ${palette.pine3};
  }

  &[aria-expanded="true"] svg {
    transform: rotate(180deg);
  }
`;

export const HistoryCount = styled.span`
  ${typography.Sans14}
  font-weight: 400;
  margin-left: ${rem(10)};
  color: ${palette.slate70};
`;

export const HistoryBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(12)};
`;

/**
 * The date filters: the From and To captions in the first row, their inputs
 * and the clear link in the second, centered on each other.
 */
export const FilterRow = styled.div`
  display: grid;
  grid-template-columns: max-content max-content max-content;
  gap: ${rem(4)} ${rem(12)};
  align-items: center;
`;

/** A filter's caption, in the small uppercase of the count tables' column headers. */
export const FilterLabel = styled.label`
  font-size: ${rem(11)};
  line-height: ${rem(14)};
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: ${palette.slate70};
`;

export const DateInput = styled.input`
  ${typography.Sans14}
  height: ${rem(34)};
  padding: 0 ${rem(8)};
  border: 1px solid ${palette.slate30};
  border-radius: ${rem(6)};
  background-color: ${palette.white};
  color: ${palette.pine1};
`;

/** The kind chips, on their own line under the dates. */
export const FilterChips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${rem(6)};
`;

/** One kind chip. The chosen one is filled, as the wireframe draws it. */
export const FilterChip = styled.button<{ $isActive: boolean }>`
  ${typography.Sans14}
  height: ${rem(30)};
  padding: 0 ${rem(12)};
  border: 1px solid
    ${({ $isActive }) => ($isActive ? palette.pine1 : palette.slate30)};
  border-radius: ${rem(999)};
  background-color: ${({ $isActive }) =>
    $isActive ? palette.pine1 : palette.white};
  color: ${({ $isActive }) => ($isActive ? palette.white : palette.pine1)};
  cursor: pointer;
`;

/** The frame around the entries, so an empty filter's note sits inside it too. */
export const HistoryFrame = styled.div`
  border: 1px solid ${palette.slate30};
  border-radius: ${rem(8)};
  overflow: hidden;
`;

export const HistoryList = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
`;

/**
 * One entry: the date, the kind, the summary with its changes, and who made
 * it. The three narrow columns take their content's width, so the text
 * column keeps the rest and the change lines stay on one line.
 */
export const HistoryRow = styled.li`
  ${typography.Sans16}
  display: grid;
  grid-template-columns: max-content max-content minmax(0, 1fr) max-content;
  gap: ${rem(14)};
  align-items: baseline;
  padding: ${rem(12)} ${rem(spacing.md)};
  border-bottom: 1px solid ${palette.slate10};
  color: ${palette.pine1};

  &:last-child {
    border-bottom: none;
  }
`;

export const HistoryDate = styled.span`
  ${typography.Sans14}
  font-variant-numeric: tabular-nums;
  color: ${palette.slate85};
`;

/** The entry's kind, in the same pill as the page's other tags. */
export const HistoryKind = styled.span`
  ${pillBase}
  background-color: ${palette.slate10};
  color: ${palette.slate85};
`;

export const HistoryText = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(3)};
  min-width: 0;
`;

export const HistorySummary = styled.span`
  font-weight: 600;
`;

export const HistoryChange = styled.span`
  ${typography.Sans14}
  font-variant-numeric: tabular-nums;
  color: ${palette.slate85};
`;

export const HistoryActor = styled.span`
  ${typography.Sans14}
  color: ${palette.slate70};
  text-align: right;
  white-space: nowrap;
`;

/** The line that stands in for the entries when there are none to show. */
export const HistoryNote = styled.div`
  ${typography.Sans16}
  padding: ${rem(14)} ${rem(spacing.md)};
  color: ${palette.slate70};
`;
