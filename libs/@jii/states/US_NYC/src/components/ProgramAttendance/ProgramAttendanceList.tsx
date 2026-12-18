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
import { Link } from "react-router-dom";
import styled from "styled-components";

import { useResidentMetadata } from "~@jii/data";
import { useUsNycTranslations } from "~@jii/translation";
import { Icon, palette, spacing, typography } from "~design-system";
import { withPresenterManager } from "~hydration-utils";

import { ProgramAttendanceListPresenter } from "./ProgramAttendanceListPresenter";

export const ProgramSection = styled.div`
  display: flex;

  &:not(:last-child) {
    border-bottom: ${rem(1)} solid ${palette.slate15};
  }
`;

const linkInset = spacing.sm;

export const ProgramLink = styled(Link)`
  display: flex;
  align-items: center;
  gap: ${rem(12)};
  width: calc(100% + ${rem(linkInset * 2)});
  margin: 0 ${rem(-linkInset)};
  padding: ${rem(spacing.md)} ${rem(linkInset)};
  color: inherit;
  text-decoration: none;

  &:focus {
    outline: none;
  }

  &:focus-visible {
    outline: ${rem(2)} solid ${palette.signal.links};
    outline-offset: ${rem(-2)};
  }
`;

export const Chevron = styled(Icon).attrs({ kind: "Next" })<{ kind?: never }>`
  flex-shrink: 0;

  color: ${palette.pine4};
`;

export const ProgramTitle = styled.span`
  ${typography.Sans16};

  color: ${palette.pine1};
`;

const ProgramListContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.md)};
  align-self: stretch;

  border: ${rem(1)} solid ${palette.slate30};
`;

const ProgramList = styled.div`
  display: flex;
  padding: ${rem(spacing.xs)} ${rem(spacing.lg)};
  flex-direction: column;

  border-radius: ${rem(spacing.sm)};
  border: ${rem(1)} solid ${palette.slate30};
`;

export const SessionsBadge = styled.span`
  display: flex;
  flex-shrink: 0;
  white-space: nowrap;

  background-color: ${palette.marble3};
  padding: ${rem(spacing.xs)} ${rem(spacing.sm)};
  border-radius: ${rem(999)};

  color: ${palette.pine1};
  ${typography.Sans14};
  font-weight: 400;
`;

const ProgramTextSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.xs)};
  flex: 1 0 0;
`;

const DateDescription = styled.span`
  ${typography.Sans14};
  font-weight: 400;
  color: ${palette.slate85};
`;

const ProgramAttendanceListHeader = styled.div`
  ${typography.Sans14};
  color: ${palette.slate85};
`;

const HighlightedText = styled.span`
  color: ${palette.signal.links};
`;

const ManagedComponent: React.FC<{
  presenter: ProgramAttendanceListPresenter;
}> = observer(function ManagedComponent({ presenter }) {
  const { t } = useUsNycTranslations();
  const programsAttendedByServiceType = presenter.programsAttendedByServiceType;

  return (
    <ProgramListContainer>
      <ProgramAttendanceListHeader>
        <HighlightedText>
          {t(($) => $.programAttendanceList.listHeaderCount, {
            count: presenter.countProgramsAttended,
          })}
        </HighlightedText>{" "}
        {t(($) => $.programAttendanceList.listHeaderInstructions)}
      </ProgramAttendanceListHeader>
      <ProgramList>
        {programsAttendedByServiceType.map((p) => (
          <ProgramSection key={p.programServiceType}>
            <ProgramLink to="">
              <ProgramTextSection>
                <ProgramTitle>{p.programServiceType}</ProgramTitle>
                <DateDescription>
                  {t(($) => $.programAttendanceList.mostRecentDate, {
                    latestProgramAttendedDate: p.latestProgramAttendedDate,
                    formatParams: {
                      latestProgramAttendedDate: {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      },
                    },
                  })}
                </DateDescription>
              </ProgramTextSection>
              <SessionsBadge>
                {t(($) => $.programAttendanceList.sessionsBadge, {
                  count: p.totalSessionsAttendedCount,
                })}
              </SessionsBadge>
              <Chevron size={16} />
            </ProgramLink>
          </ProgramSection>
        ))}
      </ProgramList>
    </ProgramListContainer>
  );
});

function usePresenter() {
  const stateSpecificData = useResidentMetadata("US_NYC");

  return new ProgramAttendanceListPresenter(stateSpecificData);
}

export const ProgramAttendanceList = withPresenterManager({
  usePresenter,
  ManagedComponent,
  managerIsObserver: false,
});
