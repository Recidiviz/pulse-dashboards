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

const HOUSING_GRADIENT_START = "#6F97AB";

export const HOUSING_ILLUSTRATION_BACKGROUND = `linear-gradient(135deg, ${HOUSING_GRADIENT_START}, ${palette.slate})`;

export const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
`;

export const SectionLabel = styled.h2`
  ${typography.Sans18}

  color: ${palette.pine1};
  font-weight: 700;
  margin: 0 0 ${rem(spacing.sm)};
`;
