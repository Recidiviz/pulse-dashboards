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
import { Link } from "react-router-dom";
import styled from "styled-components";

import { palette, spacing, typography } from "~design-system";

/**
 * Table, search box, and pagination styles for the Time Comp resident list,
 * in the style of the parole docket's list. They are copied from the staff
 * app's ParoleDocketView, ParoleDocketTable, CaseloadTable,
 * ParoleListTableParts, and Pagination, because a library cannot import from
 * the app; the two should converge in a shared library.
 */

export const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
`;

export const HeaderBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.md)};
  margin-bottom: ${rem(spacing.md)};
`;

export const Title = styled.h1<{ $isMobile: boolean }>`
  ${({ $isMobile }) => ($isMobile ? typography.Serif24 : typography.Serif34)}
  margin: 0;
  color: ${palette.pine2};
`;

export const Subheading = styled.div`
  ${typography.Body16}
  color: ${palette.slate80};
`;

export const FilterBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  margin-bottom: ${rem(spacing.md)};
`;

export const SearchInputWrapper = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  width: ${rem(360)};
  margin-right: auto;
  border: 1px solid ${palette.slate10};
  border-radius: ${rem(spacing.sm)};
  padding: 0 ${rem(spacing.md)};
`;

export const SearchInput = styled.input`
  width: 100%;
  padding: ${rem(spacing.sm)};
  border-radius: ${rem(spacing.sm)};
  border: 0;
  outline: 0;

  &::placeholder {
    color: ${palette.slate60};
  }
`;

const SearchIconSvg = styled.svg`
  width: ${rem(18)};
  height: ${rem(18)};
  flex-shrink: 0;
`;

// The staff app loads this icon from assets/static/images/search.svg through
// svgr. A library has no svgr, so the same SVG is inlined here.
export function SearchIcon() {
  return (
    <SearchIconSvg viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path
        d="M16.6 18L10.3 11.7C9.8 12.1 9.225 12.4167 8.575 12.65C7.925 12.8833 7.23333 13 6.5 13C4.68333 13 3.146 12.3707 1.888 11.112C0.63 9.85333 0.000667196 8.316 5.29101e-07 6.5C-0.000666138 4.684 0.628667 3.14667 1.888 1.888C3.14733 0.629333 4.68467 0 6.5 0C8.31533 0 9.853 0.629333 11.113 1.888C12.373 3.14667 13.002 4.684 13 6.5C13 7.23333 12.8833 7.925 12.65 8.575C12.4167 9.225 12.1 9.8 11.7 10.3L18 16.6L16.6 18ZM6.5 11C7.75 11 8.81267 10.5627 9.688 9.688C10.5633 8.81333 11.0007 7.75067 11 6.5C10.9993 5.24933 10.562 4.187 9.688 3.313C8.814 2.439 7.75133 2.00133 6.5 2C5.24867 1.99867 4.18633 2.43633 3.313 3.313C2.43967 4.18967 2.002 5.252 2 6.5C1.998 7.748 2.43567 8.81067 3.313 9.688C4.19033 10.5653 5.25267 11.0027 6.5 11Z"
        fill="#2B5469"
        fillOpacity="0.5"
      />
    </SearchIconSvg>
  );
}

export const ScrollContainer = styled.div`
  overflow-x: auto;
  max-width: 100%;
  -webkit-overflow-scrolling: touch;
`;

export const Table = styled.table`
  width: 100%;
  ${typography.Sans14};
  text-align: left;

  border-collapse: separate;
  border-spacing: 0;
  flex: 1 1 auto;
`;

const headerContentStyles = `
  display: inline-flex;
  align-items: center;
  gap: ${rem(spacing.sm)};
`;

/** A header that does not sort. */
export const HeaderContent = styled.div`
  ${headerContentStyles}
`;

/**
 * A header that sorts its column, drawn like a plain header so keyboard and
 * screen-reader users get a button and sighted users see no change.
 */
export const SortButton = styled.button`
  ${headerContentStyles}
  padding: 0;
  border: none;
  background: none;
  font: inherit;
  color: inherit;
  cursor: pointer;
`;

export const TableHeader = styled.thead`
  position: sticky;
  top: 0;
  margin: 0;
  width: 100%;
  opacity: 100%;
  background-color: ${palette.marble1};
`;

const sharedTableCellStyles = `
  height: 49px;
  padding: ${rem(spacing.xs)} ${rem(spacing.sm)};
  border-bottom: 1px solid ${palette.slate10};
`;

export const HeaderCell = styled.th`
  ${sharedTableCellStyles}
  color: ${palette.slate80};
  font-weight: unset;
  user-select: none;
`;

export const Cell = styled.td<{ $isMobile: boolean; $numColumns: number }>`
  ${sharedTableCellStyles}

  color: ${palette.pine1};

  ${({ $numColumns }) =>
    $numColumns > 7 ? `width: calc(91% / ${$numColumns});` : `width: 13%;`}

  ${({ $isMobile }) => ($isMobile ? `min-width: 100px;` : `min-width: 125px;`)}
`;

export const Row = styled.tr`
  ${Cell} {
    transition: all 0.15s ease-in-out;
  }
`;

export const TableBody = styled.tbody`
  width: 100%;

  /* Give the hover state to only body rows, not header rows */
  & ${Row} {
    cursor: pointer;

    &:hover,
    &:focus-within {
      background-color: ${palette.marble2};
    }
  }
`;

// display: contents keeps the <a> from breaking the table layout while still
// making each row a real link, so "Open in new tab" and keyboard navigation
// work.
export const RowLink = styled(Link)`
  display: contents;
  color: inherit;
  text-decoration: none;

  &:focus-visible td {
    outline: 2px solid ${palette.signal.links};
    outline-offset: -2px;
  }
`;

const svgPathFillCSS = `
  fill-opacity: 1 !important;
  fill: ${palette.pine3}
`;

export const SortIconWrapper = styled.div<{
  $sortDirection: "ASC" | "DESC" | undefined;
}>`
  color: ${palette.slate30};

  ${({ $sortDirection }) => {
    if ($sortDirection === "ASC") {
      return `
          svg > path:first-child {
            ${svgPathFillCSS}
          }
        `;
    }
    if ($sortDirection === "DESC") {
      return `
          svg > path:last-child {
            ${svgPathFillCSS}
          }
        `;
    }
    return "";
  }};
`;

// Inlined from assets/static/images/sortIcon.svg, for the same reason as the
// search icon.
export function SortIcon() {
  return (
    <svg
      width="10"
      height="13"
      viewBox="0 0 10 13"
      fill="none"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M5 12.5L10 7.35714H0L5 12.5Z"
        fill="#2B5469"
        fillOpacity="0.3"
      />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M5 0.5L10 5.64286H0L5 0.5Z"
        fill="#2B5469"
        fillOpacity="0.3"
      />
    </svg>
  );
}

// Cells default to the browser's baseline vertical-align, so plain text sits
// at the top of the fixed-height row instead of centered.
export const CellContent = styled.div<{ $leadingInset?: boolean }>`
  display: flex;
  align-items: center;
  height: 100%;
  ${({ $leadingInset }) => $leadingInset && `padding-left: ${rem(spacing.md)};`}
`;

// Long values truncate with an ellipsis instead of wrapping, which would grow
// the row past its fixed height.
export const CellText = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
`;

export const HeaderLabel = styled.span`
  padding-left: ${rem(spacing.md)};
`;

export const PaginationBar = styled.div`
  margin-top: ${rem(spacing.md)};
`;

export const PaginationRow = styled.div`
  ${typography.Sans14}
  color: ${palette.pine1};
  align-items: flex-end;
  display: flex;
  gap: 20px;
  justify-content: right;
  padding-top: 5px;
  padding-right: 5px;

  & i {
    font-size: 1.25rem;
  }
`;

export const PaginationButtons = styled.div`
  display: flex;
  gap: 8px;
`;

export const PaginationButton = styled.button`
  background: none;
  border: none;
  color: ${palette.slate60};
  cursor: pointer;
  padding: 0;

  &:hover:not(:disabled) {
    color: ${palette.pine1};
  }

  &:disabled {
    color: ${palette.slate30};
    cursor: not-allowed;
  }
`;

export const Message = styled.div`
  ${typography.Body16}
  color: ${palette.slate70};
  padding: ${rem(spacing.lg)} 0;
`;
