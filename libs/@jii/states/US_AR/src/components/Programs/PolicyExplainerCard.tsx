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

import { Card, SlateCopy } from "~@jii/common-ui";
import { useResidentsContext, useRootStore } from "~@jii/data";
import { State } from "~@jii/paths";
import { useUsArTranslations } from "~@jii/translation";
import { Icon, palette, spacing } from "~design-system";

const TightSlateCopy = styled(SlateCopy)`
  margin-bottom: 0;

  p {
    margin-bottom: 0;
  }
`;

const DismissibleCard = styled(Card)`
  position: relative;
`;

const DISMISS_BUTTON_SIZE = 32;

//copied from MA ReentryVideoBanner.styles
const DismissButton = styled.button`
  align-items: center;
  background: none;
  border: none;
  cursor: pointer;
  display: flex;
  height: ${rem(DISMISS_BUTTON_SIZE)};
  justify-content: center;
  position: absolute;
  right: ${rem(spacing.sm)};
  top: ${rem(spacing.sm)};
  width: ${rem(DISMISS_BUTTON_SIZE)};
`;

export const PolicyExplainerCard = observer(function PolicyExplainerCard() {
  const { t } = useUsArTranslations();
  const params = useTypedParams(State.Resident.UsArMoreInformation);
  const { userProperties, residentsStore } = useResidentsContext();
  const {
    userStore: { segmentClient },
  } = useRootStore();

  if (userProperties?.hasDismissedPolicyExplainer) return null;

  const dismiss = () => {
    segmentClient.trackEdovoPolicyExplainerDismissed();
    residentsStore.setUserDismissedPolicyExplainer();
  };

  const policyUrl =
    State.Resident.UsArMoreInformation.EarnedReleaseCredits.buildPath(params);
  const coursesUrl = policyUrl + "#courses";
  const resourcesUrl = policyUrl + "#resources";

  return (
    <DismissibleCard>
      <DismissButton
        type="button"
        aria-label={t(($) => $.programs.onMyTablet.dismissExplainer)}
        onClick={dismiss}
      >
        <Icon kind="Close" size={10} color={palette.slate85} />
      </DismissButton>
      <TightSlateCopy options={{ forceBlock: true }}>
        {t(($) => $.programs.onMyTablet.progressExplainer, {
          coursesUrl,
          resourcesUrl,
        })}
      </TightSlateCopy>
    </DismissibleCard>
  );
});
