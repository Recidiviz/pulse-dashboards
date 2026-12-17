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
import { ReactNode } from "react";
import styled from "styled-components";

import { UsIaEarlyDischargeCharge } from "~datatypes";
import { palette, typography } from "~design-system";
import { pluralize } from "~utils";

import { ErrorMessage } from "./ErrorMessage";

export const ModalText = styled.p`
  ${typography.Sans14};
  color: ${palette.slate85};
  margin: 0;
`;

const List = styled.ul`
  ${typography.Sans14};
  color: ${palette.pine1};
  list-style: none;
  margin: 0;
  padding: ${rem(12)};
  align-self: stretch;
  border: 1px solid ${palette.slate20};
  border-radius: ${rem(4)};
`;

/**
 * Shows a modal's failure message, followed by the next step: try again, or
 * contact feedback@recidiviz.org.
 */
export function RetryOrContact({ children }: { children: ReactNode }) {
  return (
    <ErrorMessage>
      {children} Try again, or contact{" "}
      <a href="mailto:feedback@recidiviz.org">feedback@recidiviz.org</a> if this
      keeps happening.
    </ErrorMessage>
  );
}

/**
 * Lists each jurisdiction with its charge count, like "POLK — 2 charges".
 */
export function JurisdictionChargeList({
  chargesByJurisdiction,
}: {
  chargesByJurisdiction: Map<string, UsIaEarlyDischargeCharge[]>;
}) {
  return (
    <List>
      {[...chargesByJurisdiction].map(([jurisdiction, charges]) => (
        <li key={jurisdiction}>
          {jurisdiction} — {pluralize(charges.length, "charge")}
        </li>
      ))}
    </List>
  );
}
