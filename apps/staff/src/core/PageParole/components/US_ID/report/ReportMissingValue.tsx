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

import { typography } from "@recidiviz/design-system";
import { rem } from "polished";
import styled from "styled-components";

import { Icon, palette } from "~design-system";

const Missing = styled.span`
  ${typography.Body14}
  display: inline-flex;
  align-items: center;
  gap: ${rem(6)};
  color: ${palette.slate85};
`;

/**
 * Shows "Missing" with a warning icon in place of a required field's value
 * on the review page, so the PHI can see what to fill in before publishing.
 */
export function ReportMissingValue() {
  return (
    <Missing>
      <Icon
        kind="WarningCircle"
        size={16}
        color={palette.data.gold1}
        aria-hidden
      />
      Missing
    </Missing>
  );
}
