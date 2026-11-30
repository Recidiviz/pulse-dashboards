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

import { spacing, typography } from "@recidiviz/design-system";
import { observer } from "mobx-react-lite";
import { rem } from "polished";
import React from "react";
import styled from "styled-components";

import { UsAzTimeCalculationRoutes } from "~@time-calculation/us-az";
import { palette } from "~design-system";
import { TimeCalculationHost, TimeCalculationPage } from "~time-calculation";

import { useRootStore } from "../../components/StoreProvider";
import useIsMobile from "../../hooks/useIsMobile";
import { TenantId } from "../../RootStore/types";
import {
  NAV_BAR_HEIGHT,
  NavigationLayout,
  OverviewNavLinks,
} from "../NavigationLayout";

/**
 * The feature's routes for each tenant that has its own pages. A tenant not
 * listed here gets the shared page.
 */
const TENANT_ROUTES: Partial<
  Record<TenantId, React.FC<{ host: TimeCalculationHost }>>
> = {
  US_AZ: UsAzTimeCalculationRoutes,
};

// The shell matches the parole docket: full width on marble1.
const Wrapper = styled.div`
  ${typography.Sans14};
  background-color: ${palette.marble1};
  min-height: 100vh;
  width: 100%;
`;

const Main = styled.main<{ $isMobile: boolean }>`
  display: flex;
  flex-direction: column;
  flex: auto;

  padding: 2rem 1.5rem 5rem;

  height: ${({ $isMobile }) =>
    $isMobile
      ? `calc(100% - ${rem(spacing.lg + NAV_BAR_HEIGHT)})`
      : `calc(100% - ${rem(spacing.md * 5 + spacing.xl)})`};
`;

/** Mounts the Time Calculation feature for the current tenant. */
const PageTimeCalculation: React.FC = observer(function PageTimeCalculation() {
  const rootStore = useRootStore();
  const { isMobile } = useIsMobile(true);
  const TenantRoutes =
    rootStore.currentTenantId && TENANT_ROUTES[rootStore.currentTenantId];

  return (
    <Wrapper>
      <NavigationLayout>
        <OverviewNavLinks />
      </NavigationLayout>
      <Main $isMobile={isMobile}>
        {TenantRoutes ? (
          <TenantRoutes host={rootStore} />
        ) : (
          <TimeCalculationPage host={rootStore} />
        )}
      </Main>
    </Wrapper>
  );
});

export default PageTimeCalculation;
