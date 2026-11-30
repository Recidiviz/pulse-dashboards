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

import useIsMobile from "~utils/react/useIsMobile";

import { UsAzResidentSortKey, UsAzResidentSummary } from "../types";
import { formatIsoDate, RELEASE_STATUS_LABELS } from "../utils/formatting";
import { ResidentListPresenter } from "./ResidentListPresenter";
import {
  Cell,
  CellContent,
  CellText,
  HeaderCell,
  HeaderContent,
  HeaderLabel,
  Row,
  ScrollContainer,
  SortButton,
  SortIcon,
  SortIconWrapper,
  Table,
  TableBody,
  TableHeader,
} from "./tableStyles";

type Column = {
  header: string;
  sortKey?: UsAzResidentSortKey;
  value: (resident: UsAzResidentSummary) => string;
};

const COLUMNS: Column[] = [
  {
    header: "Name",
    sortKey: "NAME",
    value: (r) => `${r.fullName.givenNames} ${r.fullName.surname}`,
  },
  { header: "ADC number", sortKey: "ADC_NUMBER", value: (r) => r.adcNumber },
  { header: "Complex", value: (r) => r.complex },
  { header: "Unit", value: (r) => r.unit },
  {
    header: "Earliest release",
    sortKey: "EARLIEST_RELEASE_DATE",
    value: (r) =>
      `${r.earliestRelease.type}${r.earliestRelease.isDpr ? " (DPR)" : ""} · ${formatIsoDate(r.earliestRelease.date)}`,
  },
  {
    header: "Status",
    value: (r) => RELEASE_STATUS_LABELS[r.earliestRelease.status],
  },
  { header: "Scenario", value: (r) => r.reviewReason },
];

const ARIA_SORT = { ASC: "ascending", DESC: "descending" } as const;

function sortDirectionOf(
  column: Column,
  presenter: ResidentListPresenter,
): "ASC" | "DESC" | undefined {
  if (!column.sortKey || column.sortKey !== presenter.sortKey) return undefined;
  return presenter.sortDirection;
}

type Props = { presenter: ResidentListPresenter };

/**
 * The resident list, drawn like the parole docket's CaseloadTable: one value
 * per cell and sortable headers with the sort icon. Rows become links to a
 * resident's page once that page exists.
 */
export const ResidentTable = observer(function ResidentTable({
  presenter,
}: Props) {
  const { isMobile } = useIsMobile(true);
  const residents = presenter.response?.residents ?? [];
  return (
    <ScrollContainer>
      <Table>
        <TableHeader>
          <Row>
            {COLUMNS.map((column, index) => {
              const direction = sortDirectionOf(column, presenter);
              const { sortKey } = column;
              const label =
                index === 0 ? (
                  <HeaderLabel>{column.header}</HeaderLabel>
                ) : (
                  column.header
                );
              return (
                <HeaderCell
                  key={column.header}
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
          {residents.map((resident) => (
            <Row key={resident.pseudonymizedId}>
              {COLUMNS.map((column, index) => {
                const text = column.value(resident);
                return (
                  <Cell
                    key={column.header}
                    className="fs-exclude"
                    $isMobile={isMobile}
                    $numColumns={COLUMNS.length}
                  >
                    <CellContent $leadingInset={index === 0}>
                      <CellText title={text}>{text}</CellText>
                    </CellContent>
                  </Cell>
                );
              })}
            </Row>
          ))}
        </TableBody>
      </Table>
    </ScrollContainer>
  );
});
