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

export const Toolbar = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: ${rem(spacing.sm)} ${rem(spacing.md)};
  border-bottom: 1px solid ${palette.slate20};
  background: ${palette.marble3};
`;

export const PageIndicator = styled.p`
  ${typography.Sans14}

  color: ${palette.slate};
  font-weight: 500;
  margin: 0;
`;

export const ZoomControls = styled.div`
  display: flex;
  align-items: center;
  gap: ${rem(spacing.xs)};
`;

export const ZoomButton = styled.button`
  height: ${rem(36)};
  width: ${rem(36)};
  display: flex;
  justify-content: center;
  align-items: center;
  border: none;
  border-radius: 50%;
  background: none;
  color: ${palette.signal.links};
  cursor: pointer;
  font-size: ${rem(18)};
  font-weight: 700;

  &:disabled {
    color: ${palette.slate50Opaque};
    cursor: default;
  }

  &:focus-visible {
    outline: 2px solid ${palette.pine1};
  }
`;

export const ZoomLevel = styled.span`
  ${typography.Sans14}

  color: ${palette.slate};
  font-weight: 500;
`;

export const Stage = styled.div`
  flex: 1;
  position: relative;
  background: ${palette.slate};
`;

export const ScrollContainer = styled.div`
  position: absolute;
  inset: 0;
  overflow: auto;

  &:focus-visible {
    outline: 2px solid ${palette.white};
    outline-offset: -4px;
  }
`;
