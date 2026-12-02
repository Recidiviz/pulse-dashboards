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

import type { ResidentListPresenter } from "./ResidentListPresenter";
import {
  PaginationBar,
  PaginationButton,
  PaginationButtons,
  PaginationRow,
} from "./tableStyles";
import type { ResidentSummaryBase } from "./types";

type Props = {
  presenter: Pick<
    ResidentListPresenter<string, ResidentSummaryBase>,
    "response" | "page" | "pageCount" | "setPage"
  >;
};

/**
 * Page controls: first, previous, next, and last, with a "first-last of
 * total" counter. Renders only when there is more than one page.
 */
export const ResidentPagination = observer(function ResidentPagination({
  presenter,
}: Props) {
  const { response, page, pageCount } = presenter;
  if (!response || pageCount <= 1) return null;
  const first = (response.page - 1) * response.pageSize + 1;
  const last = Math.min(response.page * response.pageSize, response.totalCount);
  const isFirstPage = page <= 1;
  const isLastPage = page >= pageCount;
  return (
    <PaginationBar>
      <PaginationRow>
        <div>
          {first}-{last} of {response.totalCount}
        </div>
        <PaginationButtons>
          <PaginationButton
            aria-label="First page"
            disabled={isFirstPage}
            onClick={() => presenter.setPage(1)}
          >
            <i className="fa fa-angle-double-left" />
          </PaginationButton>
          <PaginationButton
            aria-label="Previous page"
            disabled={isFirstPage}
            onClick={() => presenter.setPage(page - 1)}
          >
            <i className="fa fa-angle-left" />
          </PaginationButton>
          <PaginationButton
            aria-label="Next page"
            disabled={isLastPage}
            onClick={() => presenter.setPage(page + 1)}
          >
            <i className="fa fa-angle-right" />
          </PaginationButton>
          <PaginationButton
            aria-label="Last page"
            disabled={isLastPage}
            onClick={() => presenter.setPage(pageCount)}
          >
            <i className="fa fa-angle-double-right" />
          </PaginationButton>
        </PaginationButtons>
      </PaginationRow>
    </PaginationBar>
  );
});
