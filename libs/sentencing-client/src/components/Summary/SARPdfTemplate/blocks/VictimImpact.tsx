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

import React from "react";

import { shouldShowVictimImpact } from "../derive";
import { Paragraph } from "../primitives/Paragraph";
import { UnderlinedContinuableSection } from "../primitives/UnderlinedContinuableSection";
import { useSAR } from "../SARContext";
import type { PdfStyle } from "../SARPdfTemplate.types";

const SECTION_TITLE = "Victim Impact";

/** This makes sure each page after the first starts with "Victim Impact
 * Continued..." on a page break, since the statement can run longer than a
 * page. */
export const VictimImpact: React.FC<{ style?: PdfStyle }> = ({
  style = {},
}) => {
  const { sar } = useSAR();
  if (!shouldShowVictimImpact(sar)) return null;
  return (
    <UnderlinedContinuableSection title={SECTION_TITLE} style={style}>
      <Paragraph>{sar.victimImpactStatement}</Paragraph>
    </UnderlinedContinuableSection>
  );
};
