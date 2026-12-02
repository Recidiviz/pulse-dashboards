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
import { rem } from "polished";
import React from "react";
import { useMatch } from "react-router-dom";
import styled from "styled-components";

import {
  residentRelativePath,
  TIME_CALCULATION_PATHS,
} from "~@time-calculation/common";
import { UsAzTimeCalculationRoutes } from "~@time-calculation/us-az";
import { UsNvTimeCalculationRoutes } from "~@time-calculation/us-nv";
import { palette, spacing, typography } from "~design-system";

import { useRootStore } from "../../components/StoreProvider";
import useIsMobile from "../../hooks/useIsMobile";
import { TenantId } from "../../RootStore/types";
import {
  NAV_BAR_HEIGHT,
  NavigationLayout,
  OverviewNavLinks,
} from "../NavigationLayout";
import { MaxWidth } from "../sharedComponents";

/**
 * The feature's routes for each tenant that has them. A tenant not listed
 * here sees a notice that the feature isn't available.
 */
const TENANT_ROUTES: Partial<Record<TenantId, React.FC>> = {
  US_AZ: UsAzTimeCalculationRoutes,
  US_NV: UsNvTimeCalculationRoutes,
};

// The shell matches PageParole: the resident list is full width on marble1,
// like the docket, and a resident's page is narrower on marble3, like a case
// profile.
const Wrapper = styled.div<{ $backgroundColor: string }>`
  ${typography.Sans14};
  background-color: ${({ $backgroundColor }) => $backgroundColor};
  min-height: 100vh;
  width: 100%;
`;

const Main = styled.main<{ $isMobile: boolean; $isFullWidth: boolean }>`
  display: flex;
  flex-direction: column;
  flex: auto;

  padding: 2rem 1.5rem 5rem;

  height: ${({ $isMobile }) =>
    $isMobile
      ? `calc(100% - ${rem(spacing.lg + NAV_BAR_HEIGHT)})`
      : `calc(100% - ${rem(spacing.md * 5 + spacing.xl)})`};

  margin: 0 auto;
  ${({ $isFullWidth }) => !$isFullWidth && MaxWidth}
`;

/** Mounts the Time Calculation feature for the current tenant. */
const PageTimeCalculation: React.FC = observer(function PageTimeCalculation() {
  const rootStore = useRootStore();
  const { isMobile } = useIsMobile(true);
  const isResidentPage =
    useMatch(
      `${TIME_CALCULATION_PATHS.timeCalculation}/${residentRelativePath}`,
    ) !== null;
  const TenantRoutes =
    rootStore.currentTenantId && TENANT_ROUTES[rootStore.currentTenantId];

  return (
    <Wrapper
      $backgroundColor={isResidentPage ? palette.marble3 : palette.marble1}
    >
      <NavigationLayout>
        <OverviewNavLinks />
      </NavigationLayout>
      <Main $isMobile={isMobile} $isFullWidth={!isResidentPage}>
        {TenantRoutes ? (
          <TenantRoutes />
        ) : (
          <p>Time Comp isn’t available for this state yet.</p>
        )}
      </Main>
    </Wrapper>
  );
});

export default PageTimeCalculation;
