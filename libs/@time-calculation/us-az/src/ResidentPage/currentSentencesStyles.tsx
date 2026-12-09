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
import {
  Tab as ReactTab,
  TabList,
  TabPanel as ReactTabPanel,
} from "react-tabs";
import styled from "styled-components";

import { palette, spacing, typography } from "~design-system";

/**
 * The Current sentences section's styles: the structure strip and the count
 * rows, laid out as the Time Comp prototype draws them and sized like the
 * parole case profile's facts: Sans14 labels and details, Sans16 values.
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
  ${typography.Sans14}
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

/** A group's heading, sized like the parole case profile's subsection title. */
export const CountGroupHeading = styled.h5`
  ${typography.Sans18}
  font-size: ${rem(18)};
  line-height: ${rem(26)};
  font-weight: 600;
  color: ${palette.slate85};
  margin: 0;
`;

export const CountGroupTally = styled.span`
  ${typography.Sans14}
  font-weight: 400;
  color: ${palette.slate70};
`;

/** One count's row. Clipped so the controlling banner keeps the corners. */
export const CountArticle = styled.article`
  border: 1px solid ${palette.slate30};
  border-radius: ${rem(8)};
  background-color: ${palette.white};
  overflow: hidden;
`;

/** The banner on the controlling count, with the caret turned to point at it. */
export const ControllingBanner = styled.div`
  ${typography.Sans14}
  display: flex;
  align-items: center;
  gap: ${rem(6)};
  font-weight: 600;
  padding: ${rem(5)} ${rem(spacing.md)};
  background-color: ${palette.slate85};
  color: ${palette.white};

  svg {
    transform: rotate(-90deg);
  }
`;

export const CountNumber = styled.span`
  ${typography.Sans16}
  line-height: 1.5;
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
  line-height: 1.5;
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
  ${typography.Sans14}
  line-height: ${rem(22)};
  padding: 0 ${rem(8)};
  border: 1px solid ${palette.slate30};
  border-radius: ${rem(999)};
  color: ${palette.slate85};
  white-space: nowrap;
`;

export const CaseNumber = styled.span`
  ${typography.Sans14}
  line-height: ${rem(24)};
  color: ${palette.slate70};
  white-space: nowrap;
`;

/**
 * The row's header, a button that opens and closes the count. Its columns
 * share a baseline, so the number, the offense, and the case number line up.
 */
export const CountToggle = styled.button`
  display: grid;
  grid-template-columns: ${rem(28)} minmax(0, 1fr) auto ${rem(16)};
  gap: ${rem(12)};
  align-items: baseline;
  width: 100%;
  padding: ${rem(14)} ${rem(spacing.md)};
  border: none;
  background: none;
  font: inherit;
  color: inherit;
  text-align: left;
  cursor: pointer;

  &:hover {
    background-color: ${palette.marble3};
  }

  &[aria-expanded="true"] svg {
    transform: rotate(180deg);
  }
`;

/** The chevron that turns when the count is open, as the parole sections' do. */
export const CountCaret = styled.span`
  display: flex;
  align-items: center;
  height: ${rem(24)};
  color: ${palette.slate70};
`;

export const CountDetails = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.md)};
  padding: ${rem(spacing.md)};
  border-top: 1px solid ${palette.slate20};
`;

/** The sentence info: label, value, and source per field, three to a row. */
export const FieldGrid = styled.dl`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: ${rem(spacing.lg)} ${rem(spacing.md)};
  margin: 0;
`;

export const Field = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(2)};
  min-width: 0;
`;

export const FieldLabel = styled.dt`
  ${typography.Sans14}
  color: ${palette.slate85};
`;

export const FieldValue = styled.dd`
  ${typography.Sans16}
  color: ${palette.pine1};
  margin: 0;
`;

export const FieldSource = styled.span<{ $isFlagged: boolean }>`
  ${typography.Sans14}
  color: ${({ $isFlagged }) => ($isFlagged ? palette.pine1 : palette.slate70)};
  font-weight: ${({ $isFlagged }) => ($isFlagged ? 700 : 400)};
`;

/** The dashed rule between the sentence info and the count's dates. */
export const CountDivider = styled.div`
  border-top: 1px dashed ${palette.slate30};
`;

export const CountDatesHeading = styled.div`
  ${typography.Sans14}
  font-weight: 600;
  color: ${palette.slate85};
  margin-bottom: ${rem(6)};
`;

/** The count's five dates on one line; a narrow card scrolls them sideways. */
export const CountDates = styled.div`
  display: flex;
  flex-wrap: nowrap;
  gap: ${rem(8)};
  overflow-x: auto;
`;

/** One date as a pill: its key, then the date in bold. */
export const CountDate = styled.span`
  ${typography.Sans12}
  display: inline-flex;
  align-items: baseline;
  gap: ${rem(5)};
  padding: ${rem(3)} ${rem(8)};
  border-radius: ${rem(999)};
  background-color: ${palette.marble3};
  color: ${palette.pine1};
  white-space: nowrap;
`;

export const CountDateKey = styled.span`
  color: ${palette.slate70};
`;

export const CountDateValue = styled.span`
  font-weight: 600;
  font-variant-numeric: tabular-nums;
`;

/** The tab list under an opened count, drawn as an underline bar. */
export const TabBar = styled(TabList)`
  display: flex;
  gap: ${rem(spacing.md)};
  margin: 0;
  padding: 0;
  border-bottom: 1px solid ${palette.slate20};
  list-style: none;
`;

export const Tab = styled(ReactTab).attrs<{ selected?: boolean }>(
  ({ selected }) => ({
    selectedClassName: "Tab--selected",
    // react-tabs sets no tabindex on an unselected tab, so the tab list is
    // not reachable by keyboard the way ARIA expects. Setting it restores that.
    tabIndex: selected ? "0" : "-1",
  }),
)`
  ${typography.Sans16}
  padding: ${rem(8)} 0;
  border-bottom: 2px solid transparent;
  margin-bottom: -1px;
  color: ${palette.slate70};
  cursor: pointer;

  &.Tab--selected {
    border-bottom-color: ${palette.pine1};
    color: ${palette.pine1};
    font-weight: 600;
  }
`;

export const TabPanel = styled(ReactTabPanel).attrs({
  selectedClassName: "TabPanel--selected",
})`
  ${typography.Sans16}
  display: none;
  color: ${palette.pine1};

  &.TabPanel--selected {
    display: block;
  }
`;

/**
 * The frame around a count's table: a rounded border, and a sideways scroll
 * when the table is wider than the card, as the prototype draws it. The
 * scrollbar is drawn in the frame, so a mouse can drag it, and the frame
 * takes focus, so the arrow keys scroll it.
 */
export const CountTableFrame = styled.div<{ $isLight?: boolean }>`
  border: 1px solid
    ${({ $isLight }) => ($isLight ? palette.slate20 : palette.slate60)};
  border-radius: ${rem(6)};
  overflow-x: auto;

  &::-webkit-scrollbar {
    height: ${rem(10)};
  }

  &::-webkit-scrollbar-track {
    background-color: ${palette.marble3};
  }

  &::-webkit-scrollbar-thumb {
    background-color: ${palette.slate60};
    border-radius: ${rem(5)};
  }

  &:focus-visible {
    outline: 2px solid ${palette.pine3};
    outline-offset: 2px;
  }
`;

/** A count's table: tabular figures, no narrower than its columns need. */
export const CountTable = styled.table<{ $minWidth: number }>`
  ${typography.Sans14}
  font-variant-numeric: tabular-nums;
  width: 100%;
  min-width: ${({ $minWidth }) => rem($minWidth)};
  table-layout: fixed;
  border-collapse: collapse;
  text-align: left;

  th,
  td {
    box-sizing: border-box;
    padding: ${rem(8)} ${rem(6)};
  }

  th:first-child,
  td:first-child {
    padding-left: ${rem(12)};
  }

  th:last-child,
  td:last-child {
    padding-right: ${rem(12)};
  }
`;

/** A column header: small uppercase on a grey ground, with the column's width. */
export const CountTableHeaderCell = styled.th<{
  $align?: "left" | "right";
  $width?: number;
}>`
  width: ${({ $width }) => ($width === undefined ? "auto" : rem($width))};
  font-size: ${rem(11)};
  line-height: ${rem(14)};
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  text-align: ${({ $align }) => $align ?? "left"};
  color: ${palette.slate70};
  background-color: ${palette.marble3};
  border-bottom: 1px solid ${palette.slate60};
  vertical-align: bottom;
`;

export const CountTableCell = styled.td<{
  $align?: "left" | "right";
  $isBold?: boolean;
}>`
  text-align: ${({ $align }) => $align ?? "left"};
  font-weight: ${({ $isBold }) => ($isBold ? 600 : "inherit")};
`;

/** A worksheet line. A total is bold on a tinted ground. */
export const WorksheetRow = styled.tr<{ $isTotal: boolean }>`
  font-weight: ${({ $isTotal }) => ($isTotal ? 600 : 400)};
  background-color: ${({ $isTotal }) =>
    $isTotal ? palette.marble3 : "transparent"};

  td {
    border-bottom: 1px solid ${palette.slate10};
  }

  &:last-child td {
    border-bottom: none;
  }
`;

export const OperatorCell = styled.td`
  text-align: center;
  color: ${palette.slate70};
`;

/** The rule that sets the ACIS column apart from our values. */
const acisColumnRule = `border-left: 1px solid ${palette.slate60};`;

export const AcisHeaderCell = styled(CountTableHeaderCell)`
  ${acisColumnRule}
`;

export const AcisCell = styled(CountTableCell)`
  ${acisColumnRule}
`;

/**
 * The ledger's framing facts on one line, boxed on a light ground as the
 * prototype draws them, spread to the box's width.
 */
export const LedgerFacts = styled.div`
  ${typography.Sans14}
  font-size: ${rem(13)};
  display: flex;
  flex-wrap: nowrap;
  justify-content: space-between;
  gap: ${rem(spacing.sm)};
  padding: ${rem(10)} ${rem(12)};
  overflow-x: auto;
  border: 1px solid ${palette.slate20};
  border-radius: ${rem(6)};
  background-color: ${palette.marble2};
`;

export const LedgerFact = styled.span`
  display: inline-flex;
  align-items: baseline;
  gap: ${rem(6)};
  white-space: nowrap;
`;

export const LedgerFactLabel = styled.span`
  color: ${palette.slate70};
`;

export const LedgerFactValue = styled.span`
  font-weight: 600;
  color: ${palette.pine1};
`;

/** A line of plain text under a tab, such as the not-started note. */
export const TabNote = styled.div`
  ${typography.Sans16}
  color: ${palette.slate70};
`;

/** The ledger's table: the count table at the prototype's denser size. */
export const LedgerTable = styled(CountTable)`
  font-size: ${rem(13)};
`;

/** A ledger row. The closing row is bold on a tinted ground. */
export const LedgerRow = styled.tr<{ $isFinal: boolean }>`
  font-weight: ${({ $isFinal }) => ($isFinal ? 600 : 400)};
  background-color: ${({ $isFinal }) =>
    $isFinal ? palette.marble2 : "transparent"};

  td {
    border-bottom: 1px solid ${palette.slate10};
    white-space: nowrap;
  }

  &:last-child td {
    border-bottom: none;
  }
`;

/** A cell whose text wraps, such as the event or what triggered a period. */
export const LedgerTextCell = styled.td`
  && {
    white-space: normal;
  }
`;

/** An earning period. A period that earns nothing is set apart on a tinted ground. */
export const PeriodRow = styled.tr<{ $isEarning: boolean }>`
  background-color: ${({ $isEarning }) =>
    $isEarning ? "transparent" : palette.marble3};

  td {
    border-bottom: 1px solid ${palette.slate10};
    white-space: nowrap;
  }

  &:last-child td {
    border-bottom: none;
  }
`;

export const PeriodStatusCell = styled(LedgerTextCell)<{ $isEarning: boolean }>`
  font-weight: ${({ $isEarning }) => ($isEarning ? 400 : 600)};
`;

/** A totals line under the periods: bold on a tinted ground. */
export const LedgerTotalRow = styled.tr`
  font-weight: 600;
  background-color: ${palette.marble2};

  td {
    border-top: 1px solid ${palette.slate20};
  }
`;

/** The line under the ledger that adds the totals up, with the reconciled mark at the right. */
export const LedgerSummary = styled.div`
  ${typography.Sans14}
  font-size: ${rem(13)};
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: ${rem(12)};
  padding: ${rem(10)} ${rem(12)};
  border-top: 1px solid ${palette.slate60};
  color: ${palette.pine1};
`;

export const LedgerSummaryMark = styled.span<{ $isError?: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: ${rem(6)};
  font-weight: 600;
  color: ${({ $isError }) => ($isError ? palette.signal.error : "inherit")};
`;

/** The stacked sections under a tab, such as the tickets and the earning status ledger. */
export const TabSections = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(18)};
`;

export const TabSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.sm)};
`;

/** A section's heading, with room at the right for a note such as the earning rate. */
export const TabSectionHeading = styled.div`
  ${typography.Sans14}
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: baseline;
  gap: ${rem(12)};
  font-weight: 600;
  color: ${palette.pine1};
`;

export const TabSectionNote = styled.span`
  ${typography.Sans14}
  font-weight: 400;
  color: ${palette.slate70};
`;
