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
import { Link } from "react-router-dom";
import styled from "styled-components";

import {
  BackLink,
  CopyWrapper,
  PageLinksFooter,
  styles,
} from "~@jii/common-ui";
import { ScreenFillingWrapper, useScrollToHash } from "~@jii/layout";
import { State } from "~@jii/paths";
import { useCommonTranslations, useUsAzTranslations } from "~@jii/translation";
import { palette, spacing, typography } from "~design-system";

import { useUsAzInfoPageFooterContents } from "../../../hooks/useUsAzInfoPageFooterContents";
import { AccordionSection } from "../../AccordionSection/AccordionSection";
import { linkToDateSection } from "../../utils/utils";

// copied from the info page, didn't seem worth sharing on its own
const TOCWrapper = styled.section`
  ${styles}

  margin-bottom: ${rem(spacing.xxl)};

  h2 {
    ${typography.Sans14}

    color: ${palette.slate85};
  }
`;

export function ClassificationFAQ() {
  const { t } = useUsAzTranslations();
  const { t: commonT } = useCommonTranslations();
  useScrollToHash();

  const { heading, backLink, ...sections } = t(
    ($) => $.classificationPoints.faq,
    {
      replace: {
        stpLinkUrl: `../../${linkToDateSection("tprDate")}`,
        dtpLinkUrl: `../../${linkToDateSection("dtpDate")}`,
        datesFAQUrl: `../../${State.Resident.$.UsAzMoreInformation.ImportantDates.buildRelativePath({})}`,
      },
      returnObjects: true,
    },
  );

  const tocLinks = Object.entries(sections).map(([id, section]) => (
    <li key={id}>
      <Link to={`#${id}`}>{section.heading}</Link>
    </li>
  ));

  return (
    <ScreenFillingWrapper
      top={
        <article>
          <BackLink to={"../"}>{backLink}</BackLink>
          <CopyWrapper>{`# ${heading}`}</CopyWrapper>
          <TOCWrapper>
            <h2>{commonT(($) => $.infoPage.tocHeading)}</h2>
            <ol>{tocLinks}</ol>
          </TOCWrapper>
          {Object.entries(sections).map(([id, section]) => (
            <AccordionSection
              key={id}
              accordionCopy={section.questions}
              id={id}
              sectionCopy={{
                header: section.heading,
                openAllCopy: t(($) => $.openAll),
                closeAllCopy: t(($) => $.closeAll),
              }}
            />
          ))}
        </article>
      }
      bottom={<PageLinksFooter contents={useUsAzInfoPageFooterContents()} />}
    />
  );
}
