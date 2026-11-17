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

export const Tile = styled.button`
  width: 100%;
  display: flex;
  align-items: center;
  gap: ${rem(spacing.sm)};
  padding: ${rem(spacing.md)};
  border: 1px solid ${palette.slate20};
  border-radius: ${rem(8)};
  background: ${palette.marble1};
  cursor: pointer;
  text-align: left;

  &:focus-visible {
    outline: 2px solid ${palette.pine1};
    outline-offset: 2px;
  }
`;

export const FileTypeBadge = styled.span`
  height: ${rem(32)};
  width: ${rem(32)};
  display: flex;
  flex-shrink: 0;
  justify-content: center;
  align-items: center;
  border-radius: ${rem(4)};
  background: ${palette.data.crimson2};
  color: ${palette.white};
  font-size: ${rem(10)};
  font-weight: 700;
`;

export const TileText = styled.span`
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
`;

export const TileTitle = styled.span`
  ${typography.Sans14}

  color: ${palette.pine2};
  font-weight: 700;
`;

export const TileSubtitle = styled.span`
  ${typography.Sans14}

  color: ${palette.slate80};
`;

export const ChevronArea = styled.span`
  height: ${rem(24)};
  width: ${rem(24)};
  display: flex;
  flex-shrink: 0;
  justify-content: center;
  align-items: center;
  color: ${palette.pine1};
`;
