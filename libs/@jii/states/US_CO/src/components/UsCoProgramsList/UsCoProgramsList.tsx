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
import { FC } from "react";
import { useTypedParams } from "react-router-typesafe-routes/dom";
import styled from "styled-components";

import {
  BackLink,
  ButtonLink,
  CollapsibleSection,
  CopyWrapper,
  HomepageSectionHeading,
  PageContainer,
} from "~@jii/common-ui";
import {
  sendEdovoReferral,
  useRootStore,
  useSingleResidentContext,
} from "~@jii/data";
import {
  LastUpdatedBanner,
  MainContentHydratorWithErrorLogging,
} from "~@jii/layout";
import { State } from "~@jii/paths";
import { UsCoTFunction, useUsCoTranslations } from "~@jii/translation";
import { Icon, palette } from "~design-system";
import { withPresenterManager } from "~hydration-utils";

import {
  UsCoProgram,
  UsCoProgramsPresenter,
} from "../../presenters/UsCoProgramsPresenter";
import { EdovoCoursesCard } from "./EdovoCoursesCard";
import { FilterPanel } from "./FilterPanel";
import { ProgramCard } from "./ProgramCard";
import { ProgramDetailModal } from "./ProgramDetailModal";

const Header = styled.header`
  margin-top: ${rem(spacing.lg)};
  margin-bottom: ${rem(spacing.lg)};
`;

const Description = styled(CopyWrapper)`
  ${typography.Sans14};
  color: ${palette.slate85};
  margin: 0 0 ${rem(spacing.md)} 0;
  line-height: 1.4;
`;

const FilterSection = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: ${rem(spacing.sm)};
  margin-bottom: ${rem(spacing.md)};
  padding: ${rem(spacing.md)};
  border-top: 1px solid ${palette.slate20};
  border-bottom: 1px solid ${palette.slate20};
`;

const ResultsText = styled.p`
  ${typography.Sans14};
  color: ${palette.slate70};
`;

const HighlightedText = styled.span`
  color: ${palette.opportunitiesAppGreen};
`;

const CategoriesList = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.xs)};
  padding-bottom: ${rem(spacing.lg)};
`;

const Content = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: ${rem(spacing.md)};
`;

function getCategoryBadgeLabel(
  t: UsCoTFunction,
  programCount: number,
  totalCount: number | undefined,
): string {
  if (totalCount !== undefined && totalCount > programCount) {
    return t(($) => $.programs.category.programCountFiltered, {
      count: programCount,
      total: totalCount,
    });
  }
  return t(($) => $.programs.category.programCount, { count: programCount });
}

const ManagedComponent: FC<{ presenter: UsCoProgramsPresenter }> = observer(
  function UsCoProgramsList({ presenter }) {
    const { t } = useUsCoTranslations();
    const pathParams = useTypedParams(State.Resident);
    const showBackLink = !presenter.isYOSResident;

    const {
      userStore: { segmentClient },
    } = useRootStore();
    const handleGoToCourses = () => {
      if (sendEdovoReferral())
        segmentClient.trackEdovoReferralSent({ type: "program-navigation" });
    };

    const handleToggleStar = (program: UsCoProgram) => {
      presenter.toggleStarred(program);
    };

    return (
      <PageContainer>
        <LastUpdatedBanner
          overrideCopy={t(($) => $.programs.lastUpdated, {
            date: presenter.lastUpdatedDate,
          })}
        />

        <Header>
          {showBackLink && (
            <BackLink to={State.Resident.buildPath(pathParams)}>
              {t(($) => $.programs.backLink)}
            </BackLink>
          )}
          <HomepageSectionHeading>
            {t(($) => $.programs.pageTitle)}
          </HomepageSectionHeading>
          <Description options={{ forceBlock: true }}>
            {t(($) => $.programs.pageDescription)}
          </Description>
          <ButtonLink
            to={State.Resident.UsCoMoreInformation.EarnedTime.buildPath(
              pathParams,
              { backTarget: "programs" },
            )}
          >
            {t(($) => $.programs.learnMoreLink)}
            <Icon kind="Arrow" size={12} />
          </ButtonLink>
        </Header>

        {/* AET does not apply to YOS residents */}
        {!presenter.isYOSResident && (
          <EdovoCoursesCard onGoToCourses={handleGoToCourses} />
        )}

        <FilterSection>
          <ResultsText>
            <HighlightedText>
              {t(($) => $.programs.resultsCount, {
                count: presenter.filteredProgramCount,
              })}
            </HighlightedText>{" "}
            {t(($) => $.programs.resultsHint)}
          </ResultsText>
          <FilterPanel presenter={presenter} />
        </FilterSection>

        <CategoriesList>
          {presenter.filteredProgramsByCategory.map(
            ({ category, programs }) => (
              <CollapsibleSection
                key={category}
                title={category}
                badgeLabel={getCategoryBadgeLabel(
                  t,
                  programs.length,
                  presenter.totalProgramsByCategory.get(category),
                )}
                defaultOpen
              >
                <Content>
                  {programs.map((program) => (
                    <ProgramCard
                      key={`${program.programId}-${program.title}`}
                      program={program}
                      onToggleStar={handleToggleStar}
                      onClick={presenter.setSelectedProgram}
                    />
                  ))}
                </Content>
              </CollapsibleSection>
            ),
          )}
        </CategoriesList>

        <ProgramDetailModal
          program={presenter.selectedProgram}
          isOpen={!!presenter.selectedProgram}
          onClose={() => presenter.setSelectedProgram(undefined)}
          onToggleStar={handleToggleStar}
        />
      </PageContainer>
    );
  },
);

function usePresenter() {
  const rootStore = useRootStore();
  const { resident } = useSingleResidentContext();
  return new UsCoProgramsPresenter(
    resident,
    rootStore.apiClient,
    rootStore.userStore,
  );
}

export const UsCoProgramsList = withPresenterManager({
  usePresenter,
  managerIsObserver: false,
  ManagedComponent,
  HydratorComponent: MainContentHydratorWithErrorLogging,
});
