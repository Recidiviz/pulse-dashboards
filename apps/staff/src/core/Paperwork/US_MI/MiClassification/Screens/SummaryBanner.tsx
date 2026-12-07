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

import { observer } from "mobx-react-lite";
import { rgba } from "polished";

import { US_MI_MAX_TOTAL_SCORE } from "~datatypes";
import { Icon, palette } from "~design-system";

import { useOpportunityFormContext } from "../../../OpportunityFormContext";
import {
  summaryFromForm,
  UsMiClassificationForm,
  UsMiClassificationSummary,
  usMiScoreCapNote,
} from "../classificationSummary";
import {
  BannerContent,
  BannerRow,
  ClassificationText,
  FinalBannerHeader,
  FinalBannerHeaderLabel,
  FinalLevelCell,
  FinalLevelColumn,
  FinalLevelGrid,
  InlineArrow,
  LevelChange,
  LevelColumn,
  LevelDividers,
  LevelPill,
  LevelSummary,
  PlacementLevel,
  PointerContainer,
  PointerRow,
  PointRange,
  PointsBySection,
  ReasonLabel,
  ReasonLine,
  ReasonsSection,
  SectionDivider,
  SectionRow,
  TopBanner,
  TotalCapNote,
  TotalRow,
} from "./OverrideStyle";

function calculateDividers(total: number, range: string): number {
  const minMax = range.split("-");
  return ((Number(minMax[1]) - Number(minMax[0])) / total) * 100;
}

/** The summary banner for the classification form being filled out. */
export const SummaryBanner = observer(function SummaryBanner({
  final,
}: {
  final?: boolean;
}) {
  const form = useOpportunityFormContext() as UsMiClassificationForm;
  return (
    <UsMiClassificationSummaryBanner
      summary={summaryFromForm(form)}
      final={final}
    />
  );
});

/**
 * The levels, points by section and point ranges of a classification. With
 * final, it shows every level the classification ends at.
 */
export function UsMiClassificationSummaryBanner({
  summary,
  final,
}: {
  summary: UsMiClassificationSummary;
  final?: boolean;
}) {
  const {
    currentLevel: displayCustodyLevel,
    totalScore,
    calculatedLevelIndex,
    calculatedLevel,
    trueLevel,
    actualLevel,
    levelChange,
    levelBreakdowns,
    sections,
    departureReason,
    waiverReason,
  } = summary;
  const totalScoreString = `${totalScore} pts - ${calculatedLevel}`;
  const pointerPosition = (totalScore / US_MI_MAX_TOTAL_SCORE) * 100;
  const scoreCapNote = usMiScoreCapNote(
    sections.map((section) => section.points),
    totalScore,
  );

  return (
    <TopBanner id="top-banner" $final={final}>
      {final && (
        <FinalBannerHeader>
          <Icon kind="Success" size={20} color={palette.white} />
          <FinalBannerHeaderLabel>Final Classification</FinalBannerHeaderLabel>
        </FinalBannerHeader>
      )}
      <BannerContent>
        <BannerRow>
          {final ? (
            <FinalLevelColumn>
              <FinalLevelGrid>
                <FinalLevelCell>Current Security Level</FinalLevelCell>
                <FinalLevelCell $value>{displayCustodyLevel}</FinalLevelCell>
                <FinalLevelCell>Calculated level</FinalLevelCell>
                <FinalLevelCell $value>{calculatedLevel}</FinalLevelCell>
                <FinalLevelCell>True Security Level</FinalLevelCell>
                <FinalLevelCell $value>
                  {trueLevel}
                  {departureReason && (
                    <LevelPill
                      $dotColor={palette.data.gold1}
                      $bg={rgba(palette.data.gold1, 0.2)}
                    >
                      Departure
                    </LevelPill>
                  )}
                </FinalLevelCell>
                <FinalLevelCell $placement>
                  Actual Placement Level
                </FinalLevelCell>
                <FinalLevelCell $value $placement>
                  <PlacementLevel>
                    {actualLevel}
                    {waiverReason && (
                      <LevelPill
                        $dotColor={palette.data.indigo2}
                        $bg={palette.slate10}
                      >
                        Waiver
                      </LevelPill>
                    )}
                  </PlacementLevel>
                  {levelChange === "DECREASE" && (
                    <LevelChange>
                      ↓ Downgrade from {displayCustodyLevel}
                    </LevelChange>
                  )}
                  {levelChange === "INCREASE" && (
                    <LevelChange>
                      ↑ Increase from {displayCustodyLevel}
                    </LevelChange>
                  )}
                </FinalLevelCell>
              </FinalLevelGrid>
              <ReasonsSection>
                {departureReason && (
                  <ReasonLine>
                    <ReasonLabel>Departure reason: </ReasonLabel>
                    {departureReason}
                  </ReasonLine>
                )}
                {waiverReason && (
                  <ReasonLine>
                    <ReasonLabel>Waiver reason: </ReasonLabel>
                    {waiverReason}
                  </ReasonLine>
                )}
              </ReasonsSection>
            </FinalLevelColumn>
          ) : (
            <LevelSummary>
              <LevelColumn>
                <ClassificationText $fontSize={14}>
                  CURRENT LEVEL
                </ClassificationText>
                <ClassificationText
                  $color={palette.text.primary}
                  $fontSize={22}
                >
                  {displayCustodyLevel}
                </ClassificationText>
              </LevelColumn>
              <InlineArrow kind="Arrow" size={14} />
              <LevelColumn>
                <ClassificationText $fontSize={14}>
                  CALCULATED LEVEL
                </ClassificationText>
                <ClassificationText
                  $color={palette.text.primary}
                  $fontSize={26}
                >
                  {calculatedLevel}
                </ClassificationText>
              </LevelColumn>
            </LevelSummary>
          )}
          <PointsBySection id="points-by-section">
            <ClassificationText $fontSize={13} $fontWeight={600}>
              POINTS BY SECTION
            </ClassificationText>
            {sections.map((section) => {
              return (
                <SectionRow key={section.title}>
                  <ClassificationText $fontSize={14}>
                    {section.title}
                  </ClassificationText>
                  <div>{section.points}</div>
                </SectionRow>
              );
            })}
            <SectionDivider />
            <TotalRow>
              <ClassificationText $color={palette.text.primary}>
                Total Points
              </ClassificationText>
              <ClassificationText $color={palette.text.primary}>
                {totalScore}
              </ClassificationText>
            </TotalRow>
            {scoreCapNote && <TotalCapNote>{scoreCapNote}</TotalCapNote>}
          </PointsBySection>
        </BannerRow>
        <SectionDivider />
        <div>Point ranges</div>
        <PointerContainer>
          <PointerRow
            $width={Math.min(
              pointerPosition + totalScoreString.length / 2,
              100,
            )}
          >
            {totalScoreString}
          </PointerRow>
          <PointerRow
            id="pointer-hover"
            // if start do we want to allocate more
            $width={Math.min(pointerPosition, 100)}
          >
            <Icon kind="DownChevron" color={palette.pine1} size={10} />
          </PointerRow>
        </PointerContainer>
        <PointRange id="point-range">
          {levelBreakdowns.map((level, index) => {
            const width = calculateDividers(US_MI_MAX_TOTAL_SCORE, level.range);
            return (
              <LevelDividers
                key={level.title}
                $width={width}
                $current={calculatedLevelIndex === index}
              >
                <div>{level.title}</div>
                <ClassificationText
                  $color={
                    calculatedLevelIndex !== index
                      ? palette.slate80
                      : palette.marble5
                  }
                  $fontSize={14}
                >
                  {level.range}
                </ClassificationText>
              </LevelDividers>
            );
          })}
        </PointRange>
      </BannerContent>
    </TopBanner>
  );
}
