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

import { palette, typography } from "~design-system";

/** A white card in the resident page's main column, such as Release dates. */
export const MainCard = styled.section`
  background: ${palette.white};
  border: 1px solid ${palette.slate20};
  border-radius: ${rem(8)};
  padding: ${rem(24)};
`;

/** The title at the top of a MainCard. */
export const MainCardHeading = styled.h3`
  ${typography.Sans18}

  color: ${palette.pine1};
  margin: 0;
`;
