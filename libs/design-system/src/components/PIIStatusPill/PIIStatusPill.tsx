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

import { palette, typography } from "../../styles";
import { Pill } from "../Pill";

export type PIIStatusPillProps = {
  // Whether the app is showing pseudonymized data in place of real PII
  masked: boolean;
  // Replaces the default text
  label?: string;
  className?: string;
};

const StatusPill = styled(Pill)`
  ${typography.Sans12}
  height: ${rem(24)};
`;

// Tells the user whether the names and other details on screen are real or
// pseudonymized. Green when masked, red when real PII is visible.
export function PIIStatusPill({
  masked,
  label,
  className,
}: PIIStatusPillProps) {
  return (
    <StatusPill
      className={className}
      color={masked ? palette.pine4 : palette.data.crimson2}
      filled
    >
      {label ?? (masked ? "PII masked" : "All PII visible")}
    </StatusPill>
  );
}
