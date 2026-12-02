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
import { styles } from "./Banner.styles";
import { KeepWithNext } from "./KeepWithNext";

export type BannerProps = {
  title: string;
  /** Space the title needs below it on the same page. Defaults to
   * space.headingMinPresence. */
  minPresenceAhead?: number;
  style?: PdfStyle;
  children: React.ReactNode;
};

/** Cream banner heading — scoped to Community / Institutional Strategies. */
export const Banner: React.FC<BannerProps> = ({
  title,
  minPresenceAhead,
  style = {},
  children,
}) => (
  <View style={[styles.banner, style]}>
    {/* This makes sure the title never ends a page alone, and no blank
        banner is left behind, on a page break. KeepWithNext keeps the title
        with the start of the body so that the banner moves to the next page
        together. The fill sits on the title and body, not this View, because
        this View stays behind on the old page when the title moves. */}
    <KeepWithNext minPresenceAhead={minPresenceAhead}>
      <View style={styles.titleFill}>
        <Text style={styles.title}>{title}</Text>
      </View>
    </KeepWithNext>
    <View style={styles.bodyFill}>{children}</View>
  </View>
);
