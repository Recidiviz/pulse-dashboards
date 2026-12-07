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

import { spacing, typography } from "@recidiviz/design-system";
import { rem, rgba } from "polished";
import styled from "styled-components";

import {
  ParoleRiskAssessment,
  ParoleRiskNeedFactor,
  ParoleRiskTool,
} from "~datatypes";
import { palette } from "~design-system";

import { ParoleBoardReportMode } from "../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import { ResolvedHealthAssessments } from "../../../../ParoleStore/report/institutionalHistory";
import { statusStyles } from "../../../BadgePill/BadgePill";
import { AssessmentScore } from "../AssessmentScore";
import {
  PAROLE_SUBSECTION_TITLE_COLOR,
  ParoleFactStack,
  ParoleSubsection,
  ParoleSubsectionTitle,
} from "../ParoleCaseProfileStyles";
import { ChartWrapper } from "../RiskAssessmentSection.styles";
import {
  getRiskLevelForAssessment,
  latestAssessmentsByTool,
} from "../RiskAssessmentSection.utils";
import { FactRow, FactValue, formatDate, MutedText } from "../shared";
import { SubcategoryBreakdownChart } from "../SubcategoryBreakdownChart";
import { ReportLongTextField } from "./report/ReportLongTextField";

const MENTAL_HEALTH_FACTOR = "Mental Health";
const NOT_REPORTED = "None reported";

const CHART_HEIGHT_PER_BAR = 30;
const CHART_HEIGHT_PADDING = 32;
const MIN_CARD_CHART_HEIGHT = 240;
/**
 * The breakdown chart draws one bar per subcategory, so a fixed height
 * squeezes them as the count grows -- VRAG's twelve, with labels as long as
 * "Failure on Prior Conditional Release", need far more room than STABLE's
 * five. The floor stops a short breakdown looking stunted beside a tall one.
 *
 * @param subcategoryCount - How many bars the chart draws.
 */
function cardChartHeight(subcategoryCount: number): number {
  return Math.max(
    MIN_CARD_CHART_HEIGHT,
    subcategoryCount * CHART_HEIGHT_PER_BAR + CHART_HEIGHT_PADDING,
  );
}

const CardRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${rem(spacing.md)};
`;

const AssessmentCard = styled.div`
  flex: 0 1 ${rem(320)};
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.md)};
  background: ${palette.marble1};
  border: 1px solid ${palette.slate20};
  border-radius: ${rem(4)};
  padding: ${rem(spacing.lg)} ${rem(spacing.md)};
`;

const CardHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: ${rem(spacing.sm)};
`;

const ToolName = styled.div`
  ${typography.Sans16}
  color: ${palette.pine1};
`;

const RiskLabel = styled.div<{ $color: string }>`
  ${typography.Sans14}
  color: ${({ $color }) => $color};
`;

const RiskLevelName = styled.span`
  text-transform: uppercase;
`;

// Matches the CO profile, which puts the score and its date on one line.
const ScoreLine = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: ${rem(spacing.md)};
`;

const AssessedOn = styled.div`
  ${typography.Sans14}
  color: ${PAROLE_SUBSECTION_TITLE_COLOR};
`;

const MentalHealthLabel = styled(MutedText)`
  color: ${PAROLE_SUBSECTION_TITLE_COLOR};
`;

const NORMAL_TEXT_COLOR = "#00413E";

const ChartCaption = styled.div`
  ${typography.Sans12}
  font-size: ${rem(11)};
  color: ${rgba(NORMAL_TEXT_COLOR, 0.5)};
`;

const ChartBlock = styled.div`
  ${ChartWrapper} {
    margin: 0;
  }
`;

// The Physical box and the mental health level of care share a row, in two
// equal columns that stack when the card is narrow.
const HealthFactRow = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(${rem(240)}, 1fr));
  gap: ${rem(spacing.lg)};
`;

/**
 * Returns the resident's mental health level of care, such as "3/M — High",
 * or undefined when the profile has none.
 */
export function usIdMentalHealthLevelOfCare(
  riskAndNeedsFactors: Array<ParoleRiskNeedFactor>,
): string | undefined {
  const factor = riskAndNeedsFactors.find(
    (f) => f.factor === MENTAL_HEALTH_FACTOR,
  );
  return factor && [factor.score, factor.scale].filter(Boolean).join(" — ");
}

/**
 * Returns the assessments the subsection shows: each tool's latest, for the
 * tools the tenant tracks, in the tenant's order. The PHI report resolves its
 * assessments from this same list.
 *
 * @param riskAssessments - Every assessment on the resident, across tools.
 * @param tools - Tools this tenant tracks, in display order.
 */
export function usIdAssessmentsOnFile(
  riskAssessments: Array<ParoleRiskAssessment>,
  tools: Array<ParoleRiskTool>,
): Array<ParoleRiskAssessment> {
  const latestByTool = new Map(
    latestAssessmentsByTool(riskAssessments).map((a) => [a.tool, a]),
  );
  return tools
    .map((tool) => latestByTool.get(tool))
    .filter((a): a is ParoleRiskAssessment => a !== undefined);
}

/** What the subsection needs to show the PHI report's Health section. */
export type UsIdHealthAndAssessmentsReport = {
  mode: ParoleBoardReportMode;
  section: ResolvedHealthAssessments;
  onSavePhysicalHealth: (value: string | null) => Promise<void>;
  // Whether the box is required and empty, which the review page marks
  // Missing.
  physicalHealthMissing?: boolean;
};

/**
 * One tool's latest assessment, as a compact card with its subcategory
 * breakdown charted beneath.
 *
 * @param assessment - The assessment to show.
 */
function AssessmentSummaryCard({
  assessment,
}: {
  assessment: ParoleRiskAssessment;
}) {
  const risk = getRiskLevelForAssessment(assessment);

  return (
    <AssessmentCard>
      <CardHeader>
        <ToolName>{assessment.tool}</ToolName>
        {risk && (
          <RiskLabel $color={statusStyles[risk.palette].color}>
            <RiskLevelName>{risk.label}</RiskLevelName> Risk
          </RiskLabel>
        )}
      </CardHeader>
      <ScoreLine>
        <AssessmentScore assessment={assessment} />
        <AssessedOn>Assessed {formatDate(assessment.date)}</AssessedOn>
      </ScoreLine>
      {assessment.subcategories && (
        <ChartBlock>
          <ChartCaption>Subcategory breakdown</ChartCaption>
          <SubcategoryBreakdownChart
            assessment={assessment}
            showCarasComponentList={false}
            title=""
            height={cardChartHeight(assessment.subcategories.length)}
          />
        </ChartBlock>
      )}
    </AssessmentCard>
  );
}

/**
 * US_ID's Health and Assessments subsection: the mental health level of care,
 * then one compact card per assessment tool the tenant tracks. With the PHI
 * report, it shows the report's level of care and assessments, and a Physical
 * box beside the level of care.
 *
 * @param riskAssessments - Every assessment on the resident, across tools.
 * @param riskAndNeedsFactors - The resident's latest health classifications.
 * @param tools - Tools this tenant tracks, in display order.
 * @param report - The PHI report's Health and Assessments section and how to
 *   save its Physical box, or undefined when the profile shows no report.
 */
export function UsIdHealthAndAssessmentsSection({
  riskAssessments,
  riskAndNeedsFactors,
  tools,
  report,
}: {
  riskAssessments: Array<ParoleRiskAssessment>;
  riskAndNeedsFactors: Array<ParoleRiskNeedFactor>;
  tools: Array<ParoleRiskTool>;
  report?: UsIdHealthAndAssessmentsReport;
}) {
  const onFileAssessments = report
    ? report.section.fields.assessments.value ?? []
    : usIdAssessmentsOnFile(riskAssessments, tools);
  const levelOfCare = report
    ? report.section.fields.mentalHealthLevelOfCare.value
    : usIdMentalHealthLevelOfCare(riskAndNeedsFactors);
  const levelOfCareFact = (
    <ParoleFactStack>
      <MentalHealthLabel>Mental health level of care</MentalHealthLabel>
      <FactValue>{levelOfCare ?? NOT_REPORTED}</FactValue>
    </ParoleFactStack>
  );

  return (
    <ParoleSubsection>
      <ParoleSubsectionTitle>Health and Assessments</ParoleSubsectionTitle>

      {report ? (
        <HealthFactRow>
          <ReportLongTextField
            mode={report.mode}
            label="Physical"
            value={report.section.fields.physicalHealth.value}
            onSave={report.onSavePhysicalHealth}
            maxLength={1000}
            placeholder="Enter notes"
            missing={report.physicalHealthMissing}
          />
          {levelOfCareFact}
        </HealthFactRow>
      ) : (
        <FactRow>{levelOfCareFact}</FactRow>
      )}

      {onFileAssessments.length > 0 && (
        <CardRow>
          {onFileAssessments.map((assessment) => (
            <AssessmentSummaryCard
              key={assessment.tool}
              assessment={assessment}
            />
          ))}
        </CardRow>
      )}
    </ParoleSubsection>
  );
}
