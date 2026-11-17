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
import styled, { css } from "styled-components";

import {
  HomepageSectionHeading as BaseHomepageSectionHeading,
  PageContainer as BasePageContainer,
} from "~@jii/common-ui";
import { spacing } from "~design-system";

import { SectionWrapper } from "../../components/SectionWrapper/SectionWrapper";

export const PageContainer = styled(BasePageContainer)`
  display: flex;
  flex-direction: column;
  gap: ${rem(64)};
  align-self: stretch;
  padding-top: ${rem(spacing.xl)};
  padding-bottom: ${rem(spacing.xxl)};
`;

export const SpacedDiv = styled(SectionWrapper)<{
  $gap?: number;
}>`
  display: flex;
  align-self: stretch;
  align-items: flex-start;
  flex-direction: column;

  ${({ $gap }) => css`
    gap: ${$gap ? rem($gap) : rem(20)};
  `}

  && > * {
    margin-top: 0;
    margin-bottom: 0;
  }
`;

export const HomepageSectionHeading = styled(BaseHomepageSectionHeading)`
  font-weight: 500;
`;
