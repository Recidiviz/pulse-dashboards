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

import { rem } from "polished";
import styled from "styled-components";

import { GoButton, PageLinksFooter } from "~@jii/common-ui";
import { State } from "~@jii/paths";
import { useUsAzTranslations } from "~@jii/translation";
import { palette, spacing, typography } from "~design-system";

import { useUsAzInfoPageFooterContents } from "../../../hooks/useUsAzInfoPageFooterContents";
import { useUsAzSingleResidentContext } from "../../UsAzSingleResidentContext/UsAzSingleResidentContext";
import { ExplainerCard } from "./ExplainerCard";
import { Intro } from "./Intro";
import { ClassificationLastUpdatedBanner } from "./LastUpdatedBanner";
import { PointsAccordion } from "./PointsAccordion";
import { ValuesCard } from "./ValuesCard";

const SectionsWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.md)};
`;

const Heading = styled.h1`
  ${typography.Sans24}

  color: ${palette.pine1};
  margin: ${rem(spacing.lg)} 0 ${rem(spacing.md)};
`;

export const ClassificationPage = () => {
  const { t } = useUsAzTranslations();
  const { metadata } = useUsAzSingleResidentContext();

  return (
    <>
      <SectionsWrapper>
        <ClassificationLastUpdatedBanner />
        <div>
          <Heading as="h1">
            {t(($) => $.classificationPoints.page.heading)}
          </Heading>
          <Intro classType={metadata.mostRecentClassificationType} />
        </div>
        <ValuesCard />
        <ExplainerCard />
        <div>
          <GoButton
            to={State.Resident.UsAzClassificationPoints.$.FAQ.buildRelativePath(
              {},
            )}
          >
            {t(($) => $.classificationPoints.page.faqLink)}
          </GoButton>
        </div>
        <PointsAccordion />
      </SectionsWrapper>
      <PageLinksFooter contents={useUsAzInfoPageFooterContents()} />
    </>
  );
};
