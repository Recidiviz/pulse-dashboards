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

import { observer } from "mobx-react-lite";
import { useNavigate } from "react-router-dom";

import useIsMobile from "~utils/react/useIsMobile";

import { residentUrl } from "../routing";
import type { ResidentListPresenter } from "./ResidentListPresenter";
import {
  Cell,
  CellContent,
  CellText,
  HeaderCell,
  HeaderContent,
  HeaderLabel,
  NameLink,
  Row,
  ScrollContainer,
  SortButton,
  SortIcon,
  SortIconWrapper,
  Table,
  TableBody,
  TableHeader,
} from "./tableStyles";
import type { ResidentColumn, ResidentSummaryBase } from "./types";

const ARIA_SORT = { ASC: "ascending", DESC: "descending" } as const;

type Props<TSortKey extends string, TSummary extends ResidentSummaryBase> = {
  presenter: ResidentListPresenter<TSortKey, TSummary>;
  /** The columns in order. The first links to the resident's page. */
  columns: ResidentColumn<TSortKey, TSummary>[];
};

/**
 * The resident list, drawn like the parole docket's CaseloadTable: one value
 * per cell, sortable headers with the sort icon, and each row opening the
 * resident's page.
 */
function ResidentTableComponent<
  TSortKey extends string,
  TSummary extends ResidentSummaryBase,
>({ presenter, columns }: Props<TSortKey, TSummary>) {
  const { isMobile } = useIsMobile(true);
  const navigate = useNavigate();
  const residents = presenter.response?.residents ?? [];

  return (
    <ScrollContainer>
      <Table>
        <TableHeader>
          <Row>
            {columns.map((column, index) => {
              const { sortKey } = column;
              const direction =
                sortKey && sortKey === presenter.sortKey
                  ? presenter.sortDirection
                  : undefined;
              const label =
                index === 0 ? (
                  <HeaderLabel>{column.header}</HeaderLabel>
                ) : (
                  column.header
                );
              return (
                <HeaderCell
                  key={column.header}
                  scope="col"
                  aria-sort={direction ? ARIA_SORT[direction] : undefined}
                >
                  {sortKey ? (
                    <SortButton
                      type="button"
                      onClick={() => presenter.sortBy(sortKey)}
                    >
                      {label}
                      <SortIconWrapper $sortDirection={direction}>
                        <SortIcon />
                      </SortIconWrapper>
                    </SortButton>
                  ) : (
                    <HeaderContent>{label}</HeaderContent>
                  )}
                </HeaderCell>
              );
            })}
          </Row>
        </TableHeader>
        <TableBody>
          {residents.map((resident) => {
            const url = residentUrl(resident.pseudonymizedId);
            return (
              <Row
                key={resident.pseudonymizedId}
                onClick={(event) => {
                  // A click on the name link is the link's to handle.
                  if (!(event.target as Element).closest("a")) navigate(url);
                }}
              >
                {columns.map((column, index) => {
                  const text = column.value(resident);
                  return (
                    <Cell
                      key={column.header}
                      className="fs-exclude"
                      $isMobile={isMobile}
                      $numColumns={columns.length}
                    >
                      <CellContent $leadingInset={index === 0}>
                        <CellText title={text}>
                          {index === 0 ? (
                            <NameLink to={url}>{text}</NameLink>
                          ) : (
                            text
                          )}
                        </CellText>
                      </CellContent>
                    </Cell>
                  );
                })}
              </Row>
            );
          })}
        </TableBody>
      </Table>
    </ScrollContainer>
  );
}

export const ResidentTable = observer(
  ResidentTableComponent,
) as typeof ResidentTableComponent;
