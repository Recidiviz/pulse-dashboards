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

/** A collapsible card for one sentence or one aggregate. */
export const Card = styled.article`
  background: ${palette.white};
  border: 1px solid ${palette.slate20};
  border-radius: ${rem(8)};
  padding: ${rem(spacing.md)};
`;

/** The bar across the top of a Card whose sentence controls the PEXD. */
export const ControllingBanner = styled.div`
  ${typography.Sans12}

  background: ${palette.slate10};
  border-bottom: 1px solid ${palette.slate20};
  border-radius: ${rem(8)} ${rem(8)} 0 0;
  color: ${palette.slate80};
  font-weight: 600;
  letter-spacing: 0.04em;
  margin: -${rem(spacing.md)} -${rem(spacing.md)} ${rem(spacing.md)};
  padding: ${rem(spacing.sm)} ${rem(spacing.md)};
  text-transform: uppercase;
`;

/** The row a collapsed Card shows: its title, then its toggle. */
export const Summary = styled.div`
  align-items: flex-start;
  display: flex;
  gap: ${rem(12)};
`;

/** A sentence's sequence number in a grey circle. */
export const Sequence = styled.span`
  ${typography.Sans12}

  align-items: center;
  background: ${palette.slate10};
  border-radius: 50%;
  color: ${palette.slate80};
  display: inline-flex;
  flex: none;
  height: ${rem(24)};
  justify-content: center;
  width: ${rem(24)};
`;

export const Offense = styled.div`
  flex: 1 1 auto;
  min-width: 0;
`;

export const TitleRow = styled.div`
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: ${rem(spacing.xs)} ${rem(spacing.sm)};
`;

export const OffenseName = styled.span`
  ${typography.Sans16}

  color: ${palette.pine2};
`;

export const Caption = styled.div`
  ${typography.Sans12}

  color: ${palette.slate85};
  margin-top: ${rem(spacing.xs)};
`;

/** A Caption that sits in a TitleRow, between the title and the badge. */
export const InlineCaption = styled(Caption)`
  margin-top: 0;
`;

/** A sentence's case number, beside its offense in an aggregate's card. */
export const CaseNumber = styled.span`
  ${typography.Sans12}

  color: ${palette.slate80};
  flex: none;
`;

export const ToggleButton = styled.button`
  ${typography.Sans16}

  background: transparent;
  border: 0;
  color: ${palette.pine1};
  cursor: pointer;
  flex: none;
  line-height: 1;
  padding: 0 ${rem(spacing.xs)};
`;

/** What an opened Card shows below its Summary. */
export const Body = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.md)};
  margin-top: ${rem(spacing.md)};
`;
