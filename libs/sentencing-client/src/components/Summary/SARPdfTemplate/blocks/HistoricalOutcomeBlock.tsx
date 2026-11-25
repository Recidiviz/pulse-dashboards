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

// Tag chips and legend rows render from stable data-driven arrays; array
// indices are safe React keys here.
/* eslint-disable react/no-array-index-key */

import { Link, Text, View } from "@react-pdf/renderer";
import React from "react";

import { getRiskChipLabel } from "../../../CaseDetails/components/charts/DispositionChart/sarUtils";
import { GenderToDisplayName } from "../../../CaseDetails/constants";
import { type DispositionLegendLabel } from "../../../SARDetails/constants";
import { getKeyFindingValues } from "../../../SARDetails/utils";
import {
  buildInsightsDataDateText,
  buildInsightsFootnoteText,
  hasTimeServedData,
  type InsightDescriptionContext,
} from "../../insightsUtils";
import {
  insightDescriptionContext,
  sentenceDistributionRows,
  shouldShowHistoricalOutcome,
} from "../derive";
import { BoldSubheading } from "../primitives/BoldSubheading";
import { Chip } from "../primitives/Chip";
import { ContinuableSection } from "../primitives/ContinuableSection";
import { EmptyInsightCard } from "../primitives/EmptyInsightCard";
import { FlagIcon } from "../primitives/icons/FlagIcon";
import { Paragraph } from "../primitives/Paragraph";
import {
  ContinuedUnderlinedHeading,
  UnderlinedHeading,
} from "../primitives/UnderlinedHeading";
import { useSAR } from "../SARContext";
import type {
  LegendGlyph,
  PdfStyle,
  SARInsight,
} from "../SARPdfTemplate.types";
import { AverageTimeServed } from "./AverageTimeServed";
import { styles } from "./HistoricalOutcomeBlock.styles";
import { InsightSubject } from "./InsightSubject";
import { SentenceDistribution } from "./SentenceDistribution";

// Maps each disposition label to a slice/legend glyph, matching the reference:
// non-incarceration dispositions use the solid gray ramp; incarceration buckets
// escalate through textures (dots -> crosshatch -> plus) to solid black at 6+.

const GLYPH_BY_LABEL: Record<string, LegendGlyph> = {
  "Treatment Court/Deferred Prosecution": "stripes",
  Probation: "light",
  "Court-Ordered Treatment": "mid",
  "Suspended Sentence": "dark",
  "< 1 Year Incarceration": "dots",
  "1-2 Years Incarceration": "crosshatch",
  "3-5 Years Incarceration": "plus",
  "6+ Years Incarceration": "black",
} satisfies Record<DispositionLegendLabel, LegendGlyph>;

const SECTION_TITLE = "Historical Outcome Reference";

/** Sentence Distribution card for an offense with no previous records. */
const SentenceDistributionEmpty: React.FC<{
  context: InsightDescriptionContext | null;
}> = ({ context }) => (
  <EmptyInsightCard
    title="Sentence Distribution"
    subheading="No previous records"
    recordsCount={0}
  >
    Sentence Distribution represents the percentage of cases sentenced to a
    particular disposition, using MODOC data from 2020 to present.
    {context ? (
      <>
        {" "}
        There are no previous records of <InsightSubject context={context} />.
      </>
    ) : null}
  </EmptyInsightCard>
);

/** Key Finding paragraph, with the most common sentence and the percentages
 * in bold. */
const KeyFinding: React.FC<{ insight: NonNullable<SARInsight> }> = ({
  insight,
}) => {
  const values = getKeyFindingValues(
    insight.dispositionData,
    insight.avgPctServed,
  );
  if (!values) return null;
  return (
    <View style={styles.keyFinding} wrap={false}>
      <BoldSubheading style={styles.keyFindingHeading}>
        Key Finding
      </BoldSubheading>
      <Paragraph>
        The most common sentence given for previous, similar cases was{" "}
        <Text style={styles.bold}>{values.mostCommonLabel}</Text>.
        {values.incarceration ? (
          <>
            {" "}
            Of the <Text style={styles.bold}>
              {values.incarceration.pct}%
            </Text>{" "}
            of defendants sentenced to incarceration, on average individuals
            served{" "}
            <Text style={styles.bold}>
              {values.incarceration.avgPctServed}%
            </Text>{" "}
            of their sentence in custody before being granted parole.
          </>
        ) : null}
      </Paragraph>
    </View>
  );
};

const HistoricalOutcomeChips: React.FC<{
  insight: NonNullable<SARInsight>;
}> = ({ insight }) => {
  const tags = [
    GenderToDisplayName[insight.gender],
    getRiskChipLabel(insight.assessmentRiskLevel),
    insight.offense.toUpperCase(),
  ].filter(Boolean) as string[];
  if (!tags.length) return null;
  return (
    <View style={styles.chipsRow}>
      {tags.map((t, i) => (
        <Chip key={i} style={styles.chip}>
          {t}
        </Chip>
      ))}
    </View>
  );
};

export const HistoricalOutcomeBlock: React.FC<{ style?: PdfStyle }> = ({
  style = {},
}) => {
  const { sar, insight, insightDataAsOf, activeFeatureVariants } = useSAR();
  if (!shouldShowHistoricalOutcome(sar, activeFeatureVariants)) return null;

  const context = insightDescriptionContext(sar, insight);
  // Non-null only when there's history to chart.
  const recordsInsight = insight?.dispositionNumRecords ? insight : null;
  const hasTimeServed = hasTimeServedData(insight);
  // The heading, disclaimer, chips and first chart (or the empty card) can't
  // split, so the section never starts a page without a chart under it.
  const openingBlock = (
    <View wrap={false}>
      <UnderlinedHeading meta={buildInsightsDataDateText(insightDataAsOf)}>
        {SECTION_TITLE}
      </UnderlinedHeading>
      {recordsInsight && context ? (
        <>
          <View style={styles.disclaimerRow}>
            <View style={styles.disclaimerFlag}>
              <FlagIcon height={7} width={7} />
            </View>
            <Paragraph style={styles.disclaimerText}>
              The following data represents historical trends, which do not
              predict or guarantee the outcome of any individual case.
            </Paragraph>
          </View>
          <HistoricalOutcomeChips insight={recordsInsight} />
          <SentenceDistribution
            data={{
              numRecords: recordsInsight.dispositionNumRecords,
              items: sentenceDistributionRows(recordsInsight).map((row) => ({
                label: row.label,
                pct: row.pct,
                glyph: GLYPH_BY_LABEL[row.label] ?? "mid",
              })),
              context,
            }}
          />
        </>
      ) : (
        <SentenceDistributionEmpty context={context} />
      )}
    </View>
  );

  return (
    <ContinuableSection
      continuedHeading={<ContinuedUnderlinedHeading title={SECTION_TITLE} />}
      style={style}
      heading={openingBlock}
    >
      {insight && context ? (
        <AverageTimeServed descriptionContext={context} />
      ) : null}
      {/* Defines the risk-score range behind "risk scores*", which the chart
          and empty-state text include whenever there's a risk level. */}
      {context?.riskLevel != null ? (
        <Text style={styles.footnote}>
          {buildInsightsFootnoteText(context.gender, context.riskLevel)}
        </Text>
      ) : null}
      {hasTimeServed ? (
        <Text style={styles.calculatorText}>
          Visit{" "}
          <Link
            style={styles.calculatorLink}
            href="www.courts.mo.gov/sentencing-calc"
          >
            www.courts.mo.gov/sentencing-calc
          </Link>{" "}
          to further explore the range of time a defendant may serve in prison
          based on statutory requirements and regulations.
        </Text>
      ) : null}

      {recordsInsight ? <KeyFinding insight={recordsInsight} /> : null}
    </ContinuableSection>
  );
};
