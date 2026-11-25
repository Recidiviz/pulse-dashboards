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

import { Text, View } from "@react-pdf/renderer";
import React from "react";

import type { PdfStyle } from "../SARPdfTemplate.types";
import { KeepWithNext } from "./KeepWithNext";
import { styles } from "./UnderlinedHeading.styles";

/**
 * Primary section heading — uppercase bold title with a 1pt full-width
 * underline rule beneath. Optional right-aligned meta text shares the title's
 * baseline (e.g. "Requested 11/12/25 | Completed 11/24/25" on REQUESTED OF).
 */
export const UnderlinedHeading: React.FC<{
  children: React.ReactNode;
  meta?: React.ReactNode;
  /** Space the heading needs below it on the same page. Defaults to
   * space.headingMinPresence. */
  minPresenceAhead?: number;
  style?: PdfStyle;
}> = ({ children, meta, minPresenceAhead, style = {} }) => (
  <KeepWithNext minPresenceAhead={minPresenceAhead}>
    <View style={[styles.row, style]}>
      <Text style={styles.title}>{children}</Text>
      {meta ? <Text style={styles.meta}>{meta}</Text> : null}
    </View>
  </KeepWithNext>
);

/** "{title} Continued..." in the UnderlinedHeading style, for a
 * ContinuableSection's continuedHeading. Has no hooks or style arrays, so the
 * render callback can draw it. */
export const ContinuedUnderlinedHeading = ({ title }: { title: string }) => (
  <View style={styles.row}>
    <Text style={styles.title}>{`${title} Continued...`}</Text>
  </View>
);
