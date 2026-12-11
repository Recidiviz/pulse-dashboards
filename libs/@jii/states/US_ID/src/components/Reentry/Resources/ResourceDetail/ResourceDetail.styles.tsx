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

import { palette, spacing, typography } from "~design-system";

export const Wrapper = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: ${rem(spacing.xl)};
  padding-bottom: ${rem(spacing.xl)};
  padding-top: ${rem(spacing.lg)};
`;

export const HeaderRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: ${rem(spacing.md)};
`;

export const TitleBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.sm)};
`;

export const Heading = styled.h1`
  ${typography.Serif24}

  color: ${palette.pine2};
  margin: 0;
`;

export const Subtitle = styled.p`
  ${typography.Sans14}

  color: ${palette.slate80};
  margin: 0;
`;

export const Section = styled.section`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.md)};
`;

export const SectionHeading = styled.h2`
  ${typography.Sans16}

  color: ${palette.pine1};
  margin: 0;
`;

export const ChipList = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${rem(spacing.sm)};
`;

export const Disclaimer = styled.p`
  ${typography.Sans14}

  color: ${palette.slate80};
  margin: 0;
`;

export const AddressRow = styled.dl`
  display: flex;
  align-items: baseline;
  gap: ${rem(spacing.xs)};
  padding: ${rem(spacing.md)} 0;
  border-bottom: 1px solid ${palette.slate20};
  margin: 0;
`;

export const AddressLabel = styled.dt`
  ${typography.Sans16}

  color: ${palette.slate80};
  flex-shrink: 0;
`;

export const AddressValue = styled.dd`
  ${typography.Sans16}

  color: ${palette.pine1};
  margin: 0;
`;

export const BackButtonWrapper = styled.div`
  margin: ${rem(spacing.lg)} auto 0;
`;
