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

import {
  formatTimeServedPct,
  printFormattedRecordString,
} from "../../../../utils/utils";
import {
  hasTimeServedData,
  type InsightDescriptionContext,
} from "../../insightsUtils";
import { EmptyInsightCard } from "../primitives/EmptyInsightCard";
import { RecordsChip } from "../primitives/RecordsChip";
import { useSAR } from "../SARContext";
import type { PdfStyle } from "../SARPdfTemplate.types";
import { keepPunctuationWithWord } from "../utils";
import { styles } from "./AverageTimeServed.styles";
import { InsightSubject } from "./InsightSubject";

/**
 * "Average Time Served" Historical Outcome card — same card chrome as
 * SentenceDistribution; Start/End labels above the bar, a solid fill +
 * continuous dashed continuation, and the filled %/100% labels beneath. Shows
 * an empty-state card when the insight has no time-served data.
 */
export const AverageTimeServed: React.FC<{
  descriptionContext: InsightDescriptionContext;
  style?: PdfStyle;
}> = ({ descriptionContext, style = {} }) => {
  const { insight } = useSAR();
  if (!insight) return null;

  if (!hasTimeServedData(insight)) {
    return (
      <EmptyInsightCard
        title="Average Time Served"
        subheading="There are not enough historical records of time served to show this data."
        style={style}
      >
        Average Time Served shows the average amount of time served in prison
        for <InsightSubject context={descriptionContext} /> before being granted
        parole. There are not enough previous records to show.
      </EmptyInsightCard>
    );
  }

  const pct = formatTimeServedPct(insight.avgPctServed);
  const filledPct = Math.max(0, Math.min(100, insight.avgPctServed));
  const remainderPct = 100 - filledPct;
  const numRecords = insight.timeServedNumRecords;
  return (
    <View style={[styles.card, style]} wrap={false}>
      <View style={styles.descriptionColumn}>
        <Text style={styles.title}>Average Time{"\n"}Served</Text>
        <Text style={styles.description} {...keepPunctuationWithWord}>
          Average Time Served shows the average amount of time{" "}
          <InsightSubject context={descriptionContext} /> were incarcerated
          before being granted parole. Incarceration includes jail time credited
          as well as time spent in prison. The rates are based on{" "}
          {numRecords.toLocaleString()} {printFormattedRecordString(numRecords)}{" "}
          of such cases, using MODOC data from 2017 to present.
        </Text>
      </View>
      <View style={styles.chartColumn}>
        <RecordsChip style={styles.recordsChip} count={numRecords} />
        <Text style={styles.average}>
          Average time served: <Text style={styles.averageValue}>{pct}%</Text>
        </Text>
        <View style={styles.endpointRow}>
          <Text style={styles.endpointLabel}>Start</Text>
          <Text style={styles.endpointLabel}>End</Text>
        </View>
        {/* Bar mirrors the Figma: a 30%-black fill bracketed by black caps at
            Start (0%) and the fill end, a centered dashed continuation, and a
            black End cap at 100%. Widths are percentages of the column so the
            fill end lands exactly at the average regardless of column width;
            the caps are fixed-width Views so they stay crisp at any width. */}
        <View style={styles.bar}>
          <View style={[styles.barFill, { width: `${filledPct}%` }]} />
          {remainderPct > 0 ? (
            <>
              <View style={styles.barRemainder}>
                <View style={styles.barDash} />
              </View>
              <View style={styles.barEndCap} />
            </>
          ) : null}
        </View>
        <View style={styles.barLabels}>
          <Text style={[styles.filledLabel, { width: `${filledPct}%` }]}>
            {pct}%
          </Text>
          <Text style={[styles.totalLabel, { width: `${remainderPct}%` }]}>
            100%
          </Text>
        </View>
      </View>
    </View>
  );
};
