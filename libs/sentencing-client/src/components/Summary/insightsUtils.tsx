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
 * Builds the footnote string for the Insights panel.
 * e.g. "*These rates are based on 1,234 records of male with moderate scores (0-7 for the ORAS-CST, ...)"
 */
export function buildInsightsFootnoteText(
  numRecords: number,
  gender: NonNullable<SARInsight>["gender"],
  riskLevel: RiskLevelKey | null,
): string {
  const genderString = getDescriptionGender(gender).trim();
  if (riskLevel == null) {
    return `*These rates are based on ${numRecords.toLocaleString()} records of ${genderString}`;
  }
  const rangeFragments = ORAS_TOOL_KEYS.map((tool, i) => {
    const range = getOrasRiskLevelScoreRange(riskLevel, tool, gender);
    const shortName = getAssessmentTypeShortName(tool);
    const prefix = i === ORAS_TOOL_KEYS.length - 1 ? "or " : "";
    return `${prefix}${range} for the ${shortName}`;
  });
  return `*These rates are based on ${numRecords.toLocaleString()} records of ${genderString} with ${getRiskLevelDescription(riskLevel)} scores (${rangeFragments.join(", ")})`;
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
