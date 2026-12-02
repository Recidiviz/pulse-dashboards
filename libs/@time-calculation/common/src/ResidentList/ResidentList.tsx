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

import { Hydrator } from "~hydration-utils";
import useIsMobile from "~utils/react/useIsMobile";

import type { ResidentListPresenter } from "./ResidentListPresenter";
import { ResidentPagination } from "./ResidentPagination";
import { ResidentSearchInput } from "./ResidentSearchInput";
import { ResidentTable } from "./ResidentTable";
import {
  FilterBar,
  HeaderBlock,
  Message,
  Subheading,
  Title,
  Wrapper,
} from "./tableStyles";
import type { ResidentColumn, ResidentSummaryBase } from "./types";

type Props<TSortKey extends string, TSummary extends ResidentSummaryBase> = {
  presenter: ResidentListPresenter<TSortKey, TSummary>;
  title: string;
  /** A line under the title. Leave it out for a page with no subheading. */
  subheading?: string;
  /** The search box's placeholder and label, naming what it matches. */
  searchLabel: string;
  columns: ResidentColumn<TSortKey, TSummary>[];
};

const Results = observer(function Results<
  TSortKey extends string,
  TSummary extends ResidentSummaryBase,
>({
  presenter,
  columns,
}: Pick<Props<TSortKey, TSummary>, "presenter" | "columns">) {
  if (presenter.hasNoResidents) {
    return <Message>No residents found.</Message>;
  }
  return (
    <>
      <ResidentTable presenter={presenter} columns={columns} />
      {presenter.response?.totalCount === 0 && (
        <Message>No residents match “{presenter.responseQuery}”.</Message>
      )}
      <ResidentPagination presenter={presenter} />
    </>
  );
}) as <TSortKey extends string, TSummary extends ResidentSummaryBase>(
  props: Pick<Props<TSortKey, TSummary>, "presenter" | "columns">,
) => JSX.Element;

/**
 * A state's resident list page, laid out like the parole docket: a title,
 * a search box, and the table of residents with its pages. The page shell
 * (background, width, nav) comes from the staff app.
 */
function ResidentListComponent<
  TSortKey extends string,
  TSummary extends ResidentSummaryBase,
>({
  presenter,
  title,
  subheading,
  searchLabel,
  columns,
}: Props<TSortKey, TSummary>) {
  const { isMobile } = useIsMobile(true);
  return (
    <Wrapper>
      <HeaderBlock>
        <Title $isMobile={isMobile}>{title}</Title>
        {subheading && <Subheading>{subheading}</Subheading>}
      </HeaderBlock>
      <FilterBar>
        <ResidentSearchInput
          label={searchLabel}
          onSearch={presenter.setQuery}
        />
      </FilterBar>
      <Hydrator
        hydratable={presenter}
        failed={
          <Message role="alert">
            The resident list could not be loaded. Try again in a moment.
          </Message>
        }
      >
        <Results presenter={presenter} columns={columns} />
      </Hydrator>
    </Wrapper>
  );
}

export const ResidentList = observer(
  ResidentListComponent,
) as typeof ResidentListComponent;
