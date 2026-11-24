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
import { useTypedParams } from "react-router-typesafe-routes/dom";
import styled from "styled-components";

import {
  BackLink,
  GoButton,
  PageLinksFooter,
  withCopyWrapperOverrides,
} from "~@jii/common-ui";
import { useResidentMetadata } from "~@jii/data";
import { ScreenFillingWrapper } from "~@jii/layout";
import { State } from "~@jii/paths";
import { useCommonTranslations, useUsAzTranslations } from "~@jii/translation";
import { palette, spacing } from "~design-system";
import { withPresenterManager } from "~hydration-utils";

import { useUsAzInfoPageFooterContents } from "../../hooks/useUsAzInfoPageFooterContents";
import { useUsAzSingleResidentContext } from "../UsAzSingleResidentContext/UsAzSingleResidentContext";
import { TPREligibilityPresenter } from "./TPREligibilityPresenter";

const LearnMoreButton = styled(GoButton)`
  margin-top: ${rem(spacing.xxl)};
`;

const Callout = styled.div`
  background-color: ${palette.marble3};
  border-radius: ${rem(spacing.sm)};
  margin: ${rem(spacing.sm)} 0;
  padding: ${rem(spacing.lg)};

  > :last-child {
    margin: 0;
  }
`;

const CopyWrapper = withCopyWrapperOverrides({
  Callout: { component: Callout },
});

const ManagedComponent = observer(function TPREligibilityInfoPage({
  presenter,
}: {
  presenter: TPREligibilityPresenter;
}) {
  const params = useTypedParams(State.Resident.UsAzMoreInformation);

  return (
    <ScreenFillingWrapper
      top={
        <>
          <BackLink to={State.Resident.buildPath(params)}>
            {presenter.backLink}
          </BackLink>
          <CopyWrapper>{presenter.body}</CopyWrapper>
          <LearnMoreButton {...presenter.learnMoreProps} />
        </>
      }
      bottom={<PageLinksFooter contents={useUsAzInfoPageFooterContents()} />}
    />
  );
});

function usePresenter() {
  const metadata = useResidentMetadata("US_AZ");
  const { t } = useUsAzTranslations();
  const commonT = useCommonTranslations().t;
  const { tprInfo } = useUsAzSingleResidentContext();

  if (!tprInfo) {
    throw new Error("Missing expected release program type or date");
  }

  return new TPREligibilityPresenter(
    metadata,
    t,
    commonT,
    tprInfo.date,
    tprInfo.releaseType,
  );
}

export const TPREligibilityInfoPage = withPresenterManager({
  usePresenter,
  ManagedComponent,
  managerIsObserver: false,
});
