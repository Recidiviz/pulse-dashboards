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

import { spacing } from "@recidiviz/design-system";
import { rem } from "polished";
import styled from "styled-components";

import { Button } from "~design-system";

/**
 * The main button in a report modal's footer, such as the row modal's Save
 * or the Selected Case Notes modal's Close, so every modal's button has the
 * same squared shape and size.
 */
export const ReportModalPrimaryButton = styled(Button).attrs({
  shape: "block",
})`
  && {
    min-width: ${rem(108)};
    min-height: ${rem(44)};
    padding: 0 ${rem(spacing.lg)};
  }
`;
