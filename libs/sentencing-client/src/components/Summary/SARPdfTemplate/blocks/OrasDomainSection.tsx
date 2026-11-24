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

import { formatBooleanDisplay } from "../../../../utils/utils";
import { LevelOfEducationLabels } from "../../../constants";
import type { RiskLevelKey } from "../../../OffenderAssessment/constants";
import { visibleEmploymentHistories } from "../../../OffenderAssessment/EmploymentHistory/utils";
import {
  buildStatic99RReportText,
  deriveStatic99RRiskCategory,
  DomainConfig,
  hasOrasAssessment,
  shouldShowSexualHistoryContent,
  STATIC_99R_RISK_CATEGORY_TO_RISK_LEVEL,
} from "../../../OffenderAssessment/utils";
import { formattedClientName } from "../derive";
import { KVRow } from "../primitives/KVRow";
import { Paragraph } from "../primitives/Paragraph";
import { SectionHeading } from "../primitives/SectionHeading";
import { useSAR } from "../SARContext";
import type { PdfStyle } from "../SARPdfTemplate.types";
import { font, space } from "../tokens";
import { EmploymentTable } from "./EmploymentTable";
import { SubstanceUseTable } from "./SubstanceUseTable";

/**
 * One ORAS domain — gray banner (with risk pip when scored) + narrative, plus
 * the Education/Employment fields or the Substance Use table when the domain
 * carries that structured data. Receives the domain config; reads the field
 * values off the SAR in context.
 */
export const OrasDomainSection: React.FC<{
  domain: DomainConfig;
  style?: PdfStyle;
}> = ({ domain, style = {} }) => {
  const { sar, activeFeatureVariants } = useSAR();
  const employmentHistories = visibleEmploymentHistories(
    sar.employmentHistories,
    !!activeFeatureVariants.SARImportEmploymentRecords,
  );
  const hasOras = hasOrasAssessment(sar);

  const rawLevel = domain.riskLevelField ? sar[domain.riskLevelField] : null;
  const riskLevel: RiskLevelKey | null =
    hasOras &&
    (rawLevel === "LOW" || rawLevel === "MODERATE" || rawLevel === "HIGH")
      ? rawLevel
      : null;

  const narrative = sar[domain.summaryField] as string | null | undefined;
  const static99RRiskLevel =
    sar.static99RScore != null
      ? STATIC_99R_RISK_CATEGORY_TO_RISK_LEVEL[
          deriveStatic99RRiskCategory(sar.static99RScore)
        ]
      : null;
  return (
    // The section must be allowed to wrap: a narrative can run longer than a
    // page, and react-pdf draws a wrap={false} node that doesn't fit on one
    // page over the footer instead of splitting it. SectionHeading keeps the
    // banner from orphaning at a page bottom.
    <View style={[{ marginBottom: space[10] }, style]}>
      {/* ORAS banners render uppercase per the Figma; the shared domain config
          keeps title-case titles (used by the on-screen ORAS UI and the
          title-case Risk Profile Summary columns). */}
      <SectionHeading title={domain.title.toUpperCase()} risk={riskLevel} />
      {narrative ? (
        <View style={{ paddingHorizontal: space[4] }}>
          <Paragraph>{narrative}</Paragraph>
        </View>
      ) : null}
      {domain.key === "educationEmployment" ? (
        <View style={{ paddingHorizontal: space[2] }}>
          <KVRow
            label="Highest Level of Education:"
            value={
              sar.levelOfEducation
                ? LevelOfEducationLabels[sar.levelOfEducation]
                : "Not specified"
            }
          />
          <KVRow
            label="Employed at Time of Offense:"
            value={formatBooleanDisplay(sar.employedAtOffense)}
          />
          {employmentHistories.length ? (
            <>
              <EmploymentTable
                style={{ marginBottom: space[2] }}
                rows={employmentHistories}
              />
              <Text
                style={{
                  fontSize: font.size.base,
                }}
              >
                * The defendant's employment was verified through independent
                documentation (such as paystubs or tax records), direct
                communication with the employer, or other reliable corroborating
                evidence.
              </Text>
            </>
          ) : null}
        </View>
      ) : null}
      {domain.key === "familySocialSupport" ? (
        <View style={{ paddingHorizontal: space[2] }}>
          {sar.client?.fatherName ? (
            <KVRow label="Father:" value={sar.client.fatherName} />
          ) : null}
          {sar.client?.motherName ? (
            <KVRow label="Mother:" value={sar.client.motherName} />
          ) : null}
          {sar.client?.guardianName ? (
            <KVRow
              label="Who Raised Offender:"
              value={sar.client.guardianName}
            />
          ) : null}
        </View>
      ) : null}
      {domain.key === "substanceUse" && sar.drugHistories.length ? (
        <View style={{ paddingHorizontal: space[2] }}>
          <SubstanceUseTable rows={sar.drugHistories} />
        </View>
      ) : null}
      {domain.key === "responsivity" &&
      shouldShowSexualHistoryContent(
        sar.involvesSexCrime,
        activeFeatureVariants,
      ) ? (
        <>
          <SectionHeading title="SEXUAL HISTORY" />
          {sar.sexualHistorySummary ? (
            <View style={{ paddingHorizontal: space[4] }}>
              <Paragraph>{sar.sexualHistorySummary}</Paragraph>
            </View>
          ) : null}
          {sar.static99RCompleted ? (
            <>
              <SectionHeading
                title="STATIC-99R TOTAL SCORE"
                meta={
                  sar.static99RScore != null
                    ? `${sar.static99RScore}/12`
                    : undefined
                }
                badge={static99RRiskLevel}
              />
              <View style={{ paddingHorizontal: space[4] }}>
                <Paragraph>
                  {buildStatic99RReportText(
                    formattedClientName(sar),
                    sar.client?.gender,
                    sar.static99RScore ?? null,
                  )}
                </Paragraph>
              </View>
            </>
          ) : null}
        </>
      ) : null}
    </View>
  );
};
