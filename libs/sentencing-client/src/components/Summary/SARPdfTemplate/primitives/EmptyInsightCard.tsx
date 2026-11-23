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
import { keepPunctuationWithWord } from "../utils";
import { styles } from "./EmptyInsightCard.styles";
import { RecordsChip } from "./RecordsChip";

/**
 * Historical Outcome card shown in place of a chart when there aren't enough
 * records, with the same chrome as the chart cards. children is the
 * explanatory sentence, rendered inside a Text so it can hold bold spans.
 */
export const EmptyInsightCard: React.FC<{
  title: string;
  subheading: string;
  recordsCount?: number;
  children: React.ReactNode;
  style?: PdfStyle;
}> = ({ title, subheading, recordsCount, children, style = {} }) => (
  <View style={[styles.card, style]} wrap={false}>
    {recordsCount != null ? (
      <RecordsChip style={styles.recordsChip} count={recordsCount} />
    ) : null}
    <Text style={styles.title}>{title}</Text>
    <Text style={styles.subheading}>{subheading}</Text>
    <Text style={styles.body} {...keepPunctuationWithWord}>
      {children}
    </Text>
  </View>
);
