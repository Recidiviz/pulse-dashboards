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

import { spacing } from "@recidiviz/design-system";
import { ColumnDef, PaginationState } from "@tanstack/react-table";
import { observer } from "mobx-react-lite";
import { rem } from "polished";
import { useMemo, useState } from "react";
import styled from "styled-components";

import { palette } from "~design-system";

import { ParoleDocketPresenter } from "../../../ParoleStore/presenters/ParoleDocketPresenter";
import {
  PAROLE_BOARD_REPORT_DOCKET_STATUS_LABELS,
  ParoleBoardReportDocketStatus,
} from "../../../ParoleStore/report/reportStatus";
import { formatDocId } from "../../../ParoleStore/utils";
import { BadgePillStyled, statusStyles } from "../../BadgePill/BadgePill";
import { CaseloadTable } from "../../CaseloadTable";
import { ParoleDocketColumn, ParoleDocketRow } from "../../models/types";
import { Pagination } from "../../Pagination/Pagination";
import { paroleUrl } from "../../views";
import { WorkflowsFilterDropdown } from "../../WorkflowsFilters/WorkflowsFilterDropdown";
import {
  SearchIcon,
  SearchInput,
  SearchInputWrapper,
  Summary,
} from "../components/ParoleListTableParts";
import { formatMonth, parseIsoDate } from "../components/shared";

type HearingDatePrecision = "month" | "date";

const DOCKET_PAGE_SIZE_OPTIONS = [10, 25, 50] as const;

const FilterBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  margin-bottom: ${rem(spacing.md)};
`;

const PaginationBar = styled.div`
  margin-top: ${rem(spacing.md)};
`;

// CaseloadTable's cells default to the browser's baseline vertical-align
// (rather than middle), so plain text sits at the top of the fixed-height
// row instead of centered.
const CellContent = styled.div<{ $leadingInset?: boolean }>`
  display: flex;
  align-items: center;
  height: 100%;
  ${({ $leadingInset }) => $leadingInset && `padding-left: ${rem(spacing.md)};`}
`;

// Long values (e.g. facility names) truncate with an ellipsis instead of
// wrapping -- wrapped text would grow the row past CaseloadTable's fixed
// row height and lose its vertical padding.
const CellText = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
`;

function renderCellText(value: unknown, leadingInset = false): JSX.Element {
  const text = typeof value === "string" ? value : String(value ?? "");
  return (
    <CellContent $leadingInset={leadingInset}>
      <CellText title={text}>{text}</CellText>
    </CellContent>
  );
}

// The report status badge colors from the docket design. In Progress matches
// Workflows' yellow badge, and Published's green has no palette token.
const REPORT_STATUS_BADGE_COLORS: Record<
  ParoleBoardReportDocketStatus,
  { backgroundColor: string; borderColor: string; color: string }
> = {
  NOT_STARTED: {
    backgroundColor: palette.slate10,
    borderColor: palette.slate50,
    color: palette.slate85,
  },
  IN_PROGRESS: statusStyles.YELLOW,
  PUBLISHED: {
    backgroundColor: "rgb(235, 255, 222)",
    borderColor: "rgb(0, 117, 64)",
    color: "rgb(0, 117, 64)",
  },
};

/**
 * Draws where the resident's report stands as a badge, or an empty cell
 * for a hearing with no status.
 */
function renderReportStatus(
  status: ParoleBoardReportDocketStatus | undefined,
  leadingInset: boolean,
): JSX.Element {
  if (!status) return renderCellText("", leadingInset);
  const { backgroundColor, borderColor, color } =
    REPORT_STATUS_BADGE_COLORS[status];
  return (
    <CellContent $leadingInset={leadingInset}>
      <BadgePillStyled
        filled
        color={backgroundColor}
        textColor={color}
        $borderColor={borderColor}
      >
        {PAROLE_BOARD_REPORT_DOCKET_STATUS_LABELS[status]}
      </BadgePillStyled>
    </CellContent>
  );
}

const formatHearingDate = (
  dateString: string,
  precision: HearingDatePrecision,
) =>
  precision === "month"
    ? formatMonth(parseIsoDate(dateString))
    : parseIsoDate(dateString).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      });

const HeaderLabel = styled.span`
  padding-left: ${rem(spacing.md)};
`;

/** Header for the first column, which carries the row's leading inset. */
function renderLeadingHeader(header: string) {
  return function LeadingHeader(): JSX.Element {
    return <HeaderLabel>{header}</HeaderLabel>;
  };
}

/**
 * Draws one cell's value according to its column's format.
 *
 * @param value - The raw row field.
 * @param column - The column being drawn.
 * @param isLeading - Whether this is the first column, which is inset.
 * @param hearing - The row.
 */
function renderCell(
  value: unknown,
  column: ParoleDocketColumn,
  isLeading: boolean,
  hearing: ParoleDocketRow,
): JSX.Element {
  if (column.format === "docId") {
    return renderCellText(formatDocId(value as string), isLeading);
  }
  if (column.format === "reportStatus") {
    return renderReportStatus(
      value as ParoleBoardReportDocketStatus | undefined,
      isLeading,
    );
  }
  if (column.format === "month" || column.format === "date") {
    const precision =
      column.field === "hearingDate" && hearing.hearingDateIsPlaceholder
        ? "month"
        : column.format;
    return renderCellText(
      formatHearingDate(value as string, precision),
      isLeading,
    );
  }
  return renderCellText(value, isLeading);
}

/**
 * Turns a tenant's column list into the table's own column definitions.
 * Callers must memoize on that list: a fresh array identity each render would
 * defeat CaseloadTable's (@tanstack/react-table) memoization of column/sort
 * state.
 *
 * @param columns - The tenant's columns, in display order.
 */
function buildColumns(
  columns: ReadonlyArray<ParoleDocketColumn>,
): Array<ColumnDef<ParoleDocketRow>> {
  return columns.map((column, index) => {
    const isLeading = index === 0;
    return {
      header: isLeading ? renderLeadingHeader(column.header) : column.header,
      id: column.field,
      accessorKey: column.field,
      enableSorting: Boolean(column.sortable),
      sortingFn: "alphanumeric",
      cell: (info) =>
        renderCell(info.getValue(), column, isLeading, info.row.original),
    };
  });
}

/**
 * Renders the docket's filter bar (search + facility/hearing-type/status
 * dropdown) and the hearings table beneath it. Grouped together because the
 * filter bar only exists to narrow what the table displays.
 */
export const ParoleDocketTable = observer(function ParoleDocketTable({
  presenter,
}: {
  presenter: ParoleDocketPresenter;
}) {
  const searchLabel = `Search by name or ${presenter.docketIdLabel}`;
  const columns = useMemo(
    () => buildColumns(presenter.docketColumns),
    [presenter.docketColumns],
  );
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: DOCKET_PAGE_SIZE_OPTIONS[0],
  });

  const hearingCount = presenter.filteredHearings.length;
  const firstRowOnPage = pagination.pageIndex * pagination.pageSize + 1;
  const lastRowOnPage = Math.min(
    firstRowOnPage + pagination.pageSize - 1,
    hearingCount,
  );

  return (
    <>
      <FilterBar>
        {presenter.docketSearchEnabled && (
          <SearchInputWrapper>
            <SearchIcon />
            <SearchInput
              className="fs-exclude"
              value={presenter.searchQuery}
              onChange={(e) => presenter.setSearchQuery(e.target.value)}
              placeholder={searchLabel}
              aria-label={searchLabel}
            />
          </SearchInputWrapper>
        )}
        <WorkflowsFilterDropdown presenter={presenter} />
      </FilterBar>

      <CaseloadTable
        data={presenter.filteredHearings}
        columns={columns}
        initialState={{ sorting: [{ id: "hearingDate", desc: false }] }}
        pagination={
          presenter.docketPaginationEnabled
            ? { state: pagination, onChange: setPagination }
            : undefined
        }
        rowLinkUrl={(hearing) =>
          paroleUrl("caseProfile", {
            pseudonymizedId: hearing.pseudonymizedId,
          })
        }
      />

      {presenter.docketPaginationEnabled ? (
        hearingCount > DOCKET_PAGE_SIZE_OPTIONS[0] && (
          <PaginationBar>
            <Pagination
              currentPage={pagination.pageIndex}
              totalPages={Math.ceil(hearingCount / pagination.pageSize)}
              onPageChange={(pageIndex) =>
                setPagination((current) => ({ ...current, pageIndex }))
              }
              summary={`${firstRowOnPage}-${lastRowOnPage} of ${hearingCount}`}
              size="large"
              pageSize={{
                value: pagination.pageSize,
                options: DOCKET_PAGE_SIZE_OPTIONS,
                onChange: (pageSize) =>
                  setPagination({ pageIndex: 0, pageSize }),
              }}
            />
          </PaginationBar>
        )
      ) : (
        <Summary>
          Showing {hearingCount} of {presenter.totalHearingsCount} upcoming
          hearings
        </Summary>
      )}
    </>
  );
});
