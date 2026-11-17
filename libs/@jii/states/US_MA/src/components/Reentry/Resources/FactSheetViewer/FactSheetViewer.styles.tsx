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

import { Modal, palette, spacing, typography } from "~design-system";

export const ViewerModal = styled(Modal)`
  .ReactModal__Content,
  .ReactModal__Overlay[class*="--after-open"] .ReactModal__Content,
  .ReactModal__Overlay[class*="--before-close"] .ReactModal__Content {
    height: 100%;
    width: 100%;
    max-height: none;
    max-width: none;
    display: flex;
    flex-direction: column;
    inset: 0;
    padding: 0;
    border-radius: 0;
    box-shadow: none;
    overflow: hidden;
    transform: none;
  }
`;

export const Header = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: ${rem(spacing.md)};
  padding: ${rem(12)} ${rem(spacing.md)};
  border-bottom: 1px solid ${palette.slate20};
`;

export const TitleGroup = styled.div`
  display: flex;
  flex: 1;
  align-items: center;
  gap: ${rem(12)};
  min-width: 0;
`;

export const FileTypeBadge = styled.span`
  height: ${rem(36)};
  width: ${rem(36)};
  display: flex;
  flex-shrink: 0;
  justify-content: center;
  align-items: center;
  border-radius: ${rem(4)};
  background: ${palette.data.crimson2};
  color: ${palette.white};
  font-size: ${rem(12)};
  font-weight: 700;
`;

export const ErrorState = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: ${rem(spacing.md)};
  padding: ${rem(spacing.lg)};
  text-align: center;
`;

export const ErrorMessage = styled.p`
  ${typography.Sans16}

  color: ${palette.pine1};
  margin: 0;
`;

export const Title = styled.h2`
  ${typography.Sans16}

  color: ${palette.pine2};
  font-weight: 700;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;
