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
import { FC, ReactNode, useMemo } from "react";

import {
  Hydratable,
  HydratorWithoutErrorLogging,
  withPresenterManager,
} from "~hydration-utils";
import { TimeCalculationHost } from "~time-calculation";
import useIsMobile from "~utils/react/useIsMobile";

import { createUsAzApiClient } from "../client";
import { ResidentListPresenter } from "./ResidentListPresenter";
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

type Props = { host: TimeCalculationHost };

function usePresenter(
  // The host is unused until the page reads tenant settings from it.
  _props: Props,
) {
  return useMemo(() => new ResidentListPresenter(createUsAzApiClient()), []);
}

function LoadFailed() {
  return (
    <Message role="alert">
      The resident list could not be loaded. Try again in a moment.
    </Message>
  );
}

/**
 * The page's header stays up while the list loads or fails. The presenter
 * reports its own errors to Sentry, so the Hydrator does not log them again.
 */
const PageHydrator: FC<{ children: ReactNode; hydratable: Hydratable }> = ({
  children,
  hydratable,
}) => {
  const { isMobile } = useIsMobile(true);
  return (
    <Wrapper>
      <HeaderBlock>
        <Title $isMobile={isMobile}>Time Computation</Title>
        <Subheading>
          Search by name or ADC number to open a sentence calculation.
        </Subheading>
      </HeaderBlock>
      <HydratorWithoutErrorLogging
        hydratable={hydratable}
        fallback={LoadFailed}
      >
        {children}
      </HydratorWithoutErrorLogging>
    </Wrapper>
  );
};

/**
 * The Arizona resident list: search by name or ADC number, open a resident's
 * sentence calculation. Laid out like the parole docket; the page shell
 * (background, width, nav) comes from the staff app.
 */
const ManagedComponent = observer(function ResidentListPage({
  presenter,
}: Props & { presenter: ResidentListPresenter }) {
  const { response } = presenter;
  const { query } = presenter.request;
  if (!response) return null;

  return (
    <>
      <FilterBar>
        <ResidentSearchInput onSearch={presenter.setQuery} />
      </FilterBar>
      <ResidentTable presenter={presenter} />
      {response.totalCount === 0 && (
        <Message>
          {query ? `No residents match “${query}”.` : "No residents yet."}
        </Message>
      )}
      <ResidentPagination presenter={presenter} />
    </>
  );
});

export const ResidentListPage = withPresenterManager({
  usePresenter,
  ManagedComponent,
  managerIsObserver: false,
  HydratorComponent: PageHydrator,
});
