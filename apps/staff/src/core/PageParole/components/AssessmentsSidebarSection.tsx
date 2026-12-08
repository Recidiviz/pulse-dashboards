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
import { format } from "date-fns";
import { rem } from "polished";
import { Fragment } from "react";
import styled from "styled-components";

import { ParoleRiskAssessment, ParoleRiskTool } from "~datatypes";
import { palette } from "~design-system";

import { PaletteKey, statusStyles } from "../../BadgePill/BadgePill";
import { AssessmentScore } from "./AssessmentScore";
import {
  ParoleFactLabel,
  ParoleFactStack,
  ParoleSidebarTitle,
  ParoleSmallFactValue,
} from "./ParoleCaseProfileStyles";
import {
  getRiskLevelForAssessment,
  groupAssessmentsByTool,
} from "./RiskAssessmentSection.utils";
import { FactRow, formatDate, Hr, parseIsoDate, SectionStack } from "./shared";

// SectionStack's gap already spaces this from the first AssessmentRow, so
// the title's own margin-bottom would double that spacing here.
const AssessmentsTitle = styled(ParoleSidebarTitle)`
  margin-bottom: 0;
`;

// Groups one tool's fact row with its score line -- a tighter version of
// SectionStack's gap, sized for facts within a single assessment rather than
// the larger groups (a fact grid, a divider, a labeled subsection, ...)
// SectionStack itself stacks.
const AssessmentRow = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.sm)};
`;

const AssessmentFactRow = styled(FactRow)`
  > * {
    flex: 0 0 auto;
  }
`;

const ScoreStack = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.xs)};
  margin-top: 0.5rem;
`;

const ScoreRow = styled.div`
  display: flex;
  align-items: center;
  gap: ${rem(spacing.md)};
`;

const ScoreChange = styled.p`
  ${typography.Sans12}
  margin: 0;
  color: ${palette.slate85};
`;

const ScoreChangeArrow = styled.span<{ $color: string }>`
  color: ${({ $color }) => $color};
`;

/**
 * How the score moved from the tool's previous assessment, such as "↓ from
 * 38 (HIGH) Jan 2025". A lower score is lower risk on every tool, so a down
 * arrow is green and an up arrow red.
 *
 * @param assessment - The tool's latest assessment.
 * @param previous - The tool's assessment before that one.
 */
function AssessmentScoreChange({
  assessment,
  previous,
}: {
  assessment: ParoleRiskAssessment;
  previous: ParoleRiskAssessment;
}) {
  const previousRisk = getRiskLevelForAssessment(previous);
  const from = [
    `from ${previous.score}`,
    previousRisk && `(${previousRisk.label})`,
    format(parseIsoDate(previous.date), "MMM yyyy"),
  ]
    .filter(Boolean)
    .join(" ");

  if (assessment.score === previous.score) {
    return <ScoreChange>No change {from}</ScoreChange>;
  }
  const isLower = assessment.score < previous.score;
  return (
    <ScoreChange>
      <ScoreChangeArrow
        $color={isLower ? palette.pine4 : palette.signal.error}
        role="img"
        aria-label={isLower ? "Down" : "Up"}
      >
        {isLower ? "↓" : "↑"}
      </ScoreChangeArrow>{" "}
      {from}
    </ScoreChange>
  );
}

/**
 * The risk level's colour as plain text. Each badge palette's foreground is
 * meant to sit on its own tinted background; only SLATE_DARK inverts, white
 * on dark slate, so unbacked it takes the dark slate instead.
 *
 * @param key - The palette the risk level maps to.
 */
function riskTextColor(key: PaletteKey): string {
  const { color, backgroundColor } = statusStyles[key];
  return key === "SLATE_DARK" ? backgroundColor : color;
}

const RiskLevel = styled.span<{ $color: string }>`
  ${typography.Sans14}
  color: ${({ $color }) => $color};
  font-weight: 500;
`;

const NotOnFileList = styled.ul`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.xs)};
  margin: 0;
  padding: 0;
  list-style: none;
`;

/**
 * Sidebar (left column) block on the parole case profile page showing the
 * most recent result per assessment tool this tenant tracks, plus which of
 * those tools have no result on file. US_ID-specific (OBT-45410) -- see
 * ParoleConfig.riskAssessmentConfig, which supplies `tools`.
 *
 * @param showScoreChange - Whether to say under each score how it moved from
 *   the tool's previous assessment.
 */
export function AssessmentsSidebarSection({
  riskAssessments,
  tools,
  showScoreChange = false,
}: {
  riskAssessments: Array<ParoleRiskAssessment>;
  // Tools this tenant tracks, in display order. A tool with no matching
  // entry in `riskAssessments` still renders, under "Non Applicable/Not on
  // File".
  tools: Array<ParoleRiskTool>;
  showScoreChange?: boolean;
}) {
  if (tools.length === 0) return null;

  // Each tool's assessments, oldest first.
  const historyByTool = groupAssessmentsByTool(riskAssessments);
  const onFileTools = tools.filter((tool) => historyByTool.has(tool));
  const notOnFileTools = tools.filter((tool) => !historyByTool.has(tool));

  return (
    <SectionStack>
      <AssessmentsTitle>Assessments</AssessmentsTitle>

      {onFileTools.map((tool, index) => {
        const history = historyByTool.get(tool) ?? [];
        const assessment = history[history.length - 1];
        const previous = history.at(-2);
        const risk = getRiskLevelForAssessment(assessment);
        return (
          <Fragment key={assessment.tool}>
            {index > 0 && <Hr />}
            <AssessmentRow>
              <AssessmentFactRow>
                <ParoleFactStack>
                  <ParoleFactLabel>Type</ParoleFactLabel>
                  <ParoleSmallFactValue>{assessment.tool}</ParoleSmallFactValue>
                </ParoleFactStack>
                <ParoleFactStack>
                  <ParoleFactLabel>Date</ParoleFactLabel>
                  <ParoleSmallFactValue>
                    {formatDate(assessment.date)}
                  </ParoleSmallFactValue>
                </ParoleFactStack>
              </AssessmentFactRow>
              <ScoreStack>
                <ScoreRow>
                  <AssessmentScore assessment={assessment} />
                  {risk && (
                    <RiskLevel $color={riskTextColor(risk.palette)}>
                      {risk.label} Risk
                    </RiskLevel>
                  )}
                </ScoreRow>
                {showScoreChange && previous && (
                  <AssessmentScoreChange
                    assessment={assessment}
                    previous={previous}
                  />
                )}
              </ScoreStack>
            </AssessmentRow>
          </Fragment>
        );
      })}

      {notOnFileTools.length > 0 && (
        <ParoleFactStack>
          <ParoleFactLabel>Non Applicable/ Not on File</ParoleFactLabel>
          <NotOnFileList>
            {notOnFileTools.map((tool) => (
              <ParoleSmallFactValue as="li" key={tool}>
                {tool}
              </ParoleSmallFactValue>
            ))}
          </NotOnFileList>
        </ParoleFactStack>
      )}
    </SectionStack>
  );
}
