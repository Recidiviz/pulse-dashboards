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
import styled from "styled-components";

import { Card } from "~@jii/common-ui";
import { useResidentMetadata } from "~@jii/data";
import { useUsNycTranslations } from "~@jii/translation";
import { palette, spacing, typography } from "~design-system";
import { withPresenterManager } from "~hydration-utils";

import { ProgramAttendanceCardPresenter } from "./ProgramAttendanceCardPresenter";

const CardContainer = styled(Card)`
  display: flex;

  border: ${rem(1)} solid ${palette.slate30};
  overflow: hidden;
  padding: 0;
  margin: ${rem(spacing.lg)} 0;
`;

const CardText = styled.p`
  color: ${palette.slate85};
  ${typography.Sans14}

  line-height: 140%; /* 18.2px */
  margin: 0;
`;

const CardSubtext = styled.p`
  color: ${palette.slate85};
  ${typography.Sans14}

  margin: 0;
`;

const CardColumn = styled.div`
  display: flex;
  padding: ${rem(spacing.md)};
  flex-direction: column;
  align-items: flex-start;
  gap: ${rem(6)};
  flex: 1 0 0;

  &:not(:last-child) {
    border-right: ${rem(1)} solid ${palette.slate15};
  }
`;

const CardValue = styled.div`
  color: ${palette.pine1};

  ${typography.Sans24}
`;

const ManagedComponent: React.FC<{
  presenter: ProgramAttendanceCardPresenter;
}> = observer(function ManagedComponent({ presenter }) {
  const { t } = useUsNycTranslations();

  return (
    <CardContainer>
      <CardColumn>
        <CardText>
          {t(($) => $.programAttendanceCard.programsAttendedTitle)}
        </CardText>
        <CardValue>{presenter.totalProgramsAttendedCount}</CardValue>
        <CardSubtext>{presenter.earliestProgramAttendedString}</CardSubtext>
      </CardColumn>
      <CardColumn>
        <CardText>
          {t(($) => $.programAttendanceCard.sessionsAttendedTitle)}
        </CardText>
        <CardValue>{presenter.totalSessionsAttendedCount}</CardValue>
        <CardSubtext>
          {t(($) => $.programAttendanceCard.sessionsAttendedDescription)}
        </CardSubtext>
      </CardColumn>
    </CardContainer>
  );
});

function usePresenter() {
  const stateSpecificData = useResidentMetadata("US_NYC");
  const { t } = useUsNycTranslations();

  return new ProgramAttendanceCardPresenter(stateSpecificData, t);
}

export const ProgramAttendanceCard = withPresenterManager({
  usePresenter,
  ManagedComponent,
  managerIsObserver: false,
});
