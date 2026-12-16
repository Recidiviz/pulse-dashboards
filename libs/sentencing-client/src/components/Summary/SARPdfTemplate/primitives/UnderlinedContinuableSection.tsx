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

import type { PdfStyle } from "../SARPdfTemplate.types";
import { ContinuableSection } from "./ContinuableSection";
import {
  ContinuedUnderlinedHeading,
  UnderlinedHeading,
} from "./UnderlinedHeading";

/**
 * A ContinuableSection under an UnderlinedHeading. This makes sure the
 * "{title} Continued..." heading on a page break always matches the opening
 * heading, by building both from title. Pass heading to replace the plain
 * UnderlinedHeading with an opening block that contains it.
 */
export const UnderlinedContinuableSection: React.FC<{
  title: string;
  heading?: React.ReactNode;
  /** See ContinuableSection. */
  minPresenceAhead?: number;
  style?: PdfStyle;
  children?: React.ReactNode;
}> = ({ title, heading, ...props }) => (
  <ContinuableSection
    {...props}
    heading={heading ?? <UnderlinedHeading>{title}</UnderlinedHeading>}
    continuedHeading={<ContinuedUnderlinedHeading title={title} />}
  />
);
