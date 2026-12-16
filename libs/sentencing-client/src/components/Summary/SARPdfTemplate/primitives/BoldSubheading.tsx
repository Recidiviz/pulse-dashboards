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

import { Text } from "@react-pdf/renderer";
import React from "react";

import type { PdfStyle } from "../SARPdfTemplate.types";
import { font, space } from "../tokens";
import { KeepWithNext } from "./KeepWithNext";

export const BoldSubheading: React.FC<{
  children: React.ReactNode;
  /** Adds an 8pt gap above the usual 6pt top margin, for a subheading that
   * starts a new block after other content. */
  startsNewBlock?: boolean;
  style?: PdfStyle;
}> = ({ children, startsNewBlock, style = {} }) => (
  <KeepWithNext>
    <Text
      style={[
        {
          fontSize: font.size.base,
          fontWeight: font.weight.bold,
          marginTop: startsNewBlock ? space[8] + space[6] : space[6],
          marginBottom: space[4],
        },
        style,
      ]}
    >
      {children}
    </Text>
  </KeepWithNext>
);
