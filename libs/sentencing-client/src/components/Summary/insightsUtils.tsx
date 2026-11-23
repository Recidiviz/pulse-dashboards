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

import { SARInsight } from "../../api";
import { formatDisplayDate, formatOffenseLabel } from "../../utils/utils";
import { getDescriptionGender } from "../CaseDetails/components/charts/common/utils";
import { getRiskLevelDescription } from "../CaseDetails/components/charts/DispositionChart/sarUtils";
import {
  getAssessmentTypeShortName,
  getOrasRiskLevelScoreRange,
  ORAS_TOOL_KEYS,
} from "../OffenderAssessment/assessmentTypeUtils";
import { RiskLevelKey } from "../OffenderAssessment/constants";
import { getKeyFindingValues } from "../SARDetails/utils";

export type InsightDescriptionContext = {
  gender: NonNullable<SARInsight>["gender"];
  riskLevel: RiskLevelKey | null;
  offense: NonNullable<SARInsight>["offense"];
};

/**
 * Returns the date note shown beside Insights headings, e.g. "Insights reflect
 * data from 10/13/2026", from getSARInsight's dataAsOf in the viewer's time
 * zone. getSARInsight sets dataAsOf only for a locked report without an
 * insight snapshot, so this returns undefined for every other report and
 * before the insight has loaded.
 */
export function buildInsightsDataDateText(dataAsOf: Date | null | undefined) {
  if (!dataAsOf) return undefined;
  return `Insights reflect data from ${formatDisplayDate(dataAsOf, { local: true })}`;
}

/**
 * Returns the gender, risk level and offense that the Historical Outcome text
 * describes. Taken from the insight when there is one, otherwise from
 * fallback, or null when fallback is missing the gender or offense.
 */
export function getInsightDescriptionContext(
  insight: SARInsight | null | undefined,
  fallback: {
    gender: NonNullable<SARInsight>["gender"] | null | undefined;
    riskLevel: RiskLevelKey | null | undefined;
    offense: string | null | undefined;
  },
): InsightDescriptionContext | null {
  if (insight) {
    return {
      gender: insight.gender,
      riskLevel: insight.assessmentRiskLevel,
      offense: insight.offense,
    };
  }
  const { gender, riskLevel, offense } = fallback;
  if (!gender || !offense) return null;
  return { gender, riskLevel: riskLevel ?? null, offense };
}

/** Whether the insight has the data the Average Time Served chart needs: an
 * average and at least one time-served record. */
export function hasTimeServedData(
  insight: SARInsight | null | undefined,
): insight is NonNullable<SARInsight> & {
  avgPctServed: number;
  timeServedNumRecords: number;
} {
  return (
    insight?.avgPctServed != null &&
    insight.timeServedNumRecords != null &&
    insight.timeServedNumRecords > 0
  );
}

/** Returns offense as it reads before "convictions", e.g. "Theft" for "Theft offenses". */
export function getOffenseDescriptor(offense: string) {
  return formatOffenseLabel(offense).replace(/\s*offenses$/i, "");
}

/** Renders the bold inline subject segment shared by the full and empty chart states. */
export function InsightSubjectSpans({
  gender,
  riskLevel,
  offense,
}: InsightDescriptionContext) {
  const genderString = getDescriptionGender(gender);
  const offenseDescriptor = getOffenseDescriptor(offense);

  // Omit the risk level clause when there's no risk level (e.g. no ORAS assessment).
  if (riskLevel == null) {
    return (
      <>
        <span>{genderString.trim()}</span> with{" "}
        <span>{offenseDescriptor} convictions</span>
      </>
    );
  }

  return (
    <>
      <span>{genderString.trim()}</span> with{" "}
      <span>{getRiskLevelDescription(riskLevel)} scores*</span> with{" "}
      <span>{offenseDescriptor} convictions</span>
    </>
  );
}

/**
 * Builds the footnote that defines the risk-score range behind "risk scores*",
 * e.g. "*These rates are based on records of men with moderate risk scores
 * (15-23 for the ORAS-CST, ...)". With numRecords it also states the count,
 * "based on 1,234 records".
 */
export function buildInsightsFootnoteText(
  gender: NonNullable<SARInsight>["gender"],
  riskLevel: RiskLevelKey | null,
  // TODO(MO-13185): Remove numRecords once the legacy report, its only caller
  // that passes a count, is deleted. The count repeats the chart's record count
  // and isn't in the Figma design.
  numRecords?: number,
): string {
  const genderString = getDescriptionGender(gender).trim();
  const records =
    numRecords == null ? "records" : `${numRecords.toLocaleString()} records`;
  if (riskLevel == null) {
    return `*These rates are based on ${records} of ${genderString}`;
  }
  const rangeFragments = ORAS_TOOL_KEYS.map((tool, i) => {
    const range = getOrasRiskLevelScoreRange(riskLevel, tool, gender);
    const shortName = getAssessmentTypeShortName(tool);
    const prefix = i === ORAS_TOOL_KEYS.length - 1 ? "or " : "";
    return `${prefix}${range} for the ${shortName}`;
  });
  return `*These rates are based on ${records} of ${genderString} with ${getRiskLevelDescription(riskLevel)} scores (${rangeFragments.join(", ")})`;
}

/**
 * Builds the Key Finding paragraph for the time-served section.
 * The most common sentence label, incarceration %, and avg pct served are bolded.
 * e.g. "The most common sentence given for previous, similar cases was probation. Of the 23% of
 *       defendants sentenced to incarceration, on average individuals served 16% of their sentence
 *       in custody before being granted parole."
 * e.g. "The most common sentence given for previous, similar cases was probation." (no time-served data)
 */
export function buildKeyFindingText(
  dispositionData: NonNullable<SARInsight>["dispositionData"],
  avgPctServed?: number | null,
): React.ReactNode {
  const values = getKeyFindingValues(dispositionData, avgPctServed);
  if (!values) return null;

  const baseText = (
    <>
      The most common sentence given for previous, similar cases was{" "}
      <strong>{values.mostCommonLabel}</strong>.
    </>
  );

  if (!values.incarceration) return baseText;
  const { incarceration } = values;

  return (
    <>
      {baseText} Of the <strong>{incarceration.pct}%</strong> of defendants
      sentenced to incarceration, on average individuals served{" "}
      <strong>{incarceration.avgPctServed}%</strong> of their sentence in
      custody before being granted parole.
    </>
  );
}
