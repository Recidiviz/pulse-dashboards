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
import { rem } from "polished";
import { ComponentProps } from "react";
import styled from "styled-components";

import { ParoleCase, ParoleOffense } from "~datatypes";
import { Icon, IconSVG, palette } from "~design-system";

import { ParoleBoardReportMode } from "../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import { ResolvedOffenseInformation } from "../../../../ParoleStore/report/offenseInformation";
import {
  ParoleFactLabel,
  ParoleFactStack,
  paroleRecordCardStyles,
  ParoleRecordHeader,
  ParoleRecordHeaderDetail,
  ParoleRecordHeading,
  ParoleSectionCard,
  ParoleSectionTitle,
  ParoleSmallFactValue,
  ParoleSubsection,
  ParoleSubsectionTitle,
} from "../ParoleCaseProfileStyles";
import {
  FactRow,
  formatDateLong,
  formatDateNumeric,
  SectionStack,
} from "../shared";
import { offenseFlagLabel } from "./offenseFlagLabel";
import { UsIdCaseDetails } from "./UsIdCaseDetails";

// Shown for a date or date range that Idaho has not recorded on the offense yet.
const EMPTY_PLACEHOLDER = "----";

const OffenseCard = styled.div`
  ${paroleRecordCardStyles}
`;

// Holds the heading row and, under it, the offense's label, if it has one.
const OffenseCardHeading = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.xs)};
`;

const OffenseFlag = styled.div`
  ${typography.Sans14}
  display: flex;
  align-items: center;
  gap: ${rem(spacing.sm)};
  color: ${palette.slate70};
`;

const OffenseFact = styled(ParoleFactStack)`
  flex: 0 0 auto;
  min-width: ${rem(164)};
`;

const LIFE = "Life";

/** What the section needs to show the PHI report's Offense Information. */
export type OffenseInformationReport = {
  // EDIT or READ. The report presenter picks it.
  mode: ParoleBoardReportMode;
  section: ResolvedOffenseInformation;
} & Pick<
  ComponentProps<typeof UsIdCaseDetails>,
  "onSavePsychologicalEvaluation" | "onSaveVictim"
>;

const formatDateOrPlaceholder = (date: string | undefined): string =>
  date ? formatDateLong(date) : EMPTY_PLACEHOLDER;

const formatFullTerm = (offense: ParoleOffense): string =>
  offense.isLife ? LIFE : formatDateOrPlaceholder(offense.fullTermDate);

/**
 * A span running to a date, or to "Life" where the sentence has no end. A
 * life sentence still shows when it began, so the row reads as a real span
 * rather than a placeholder.
 *
 * @param start - First day of the span.
 * @param end - Last day, absent on a life sentence.
 * @param isLife - Whether the sentence runs for life.
 */
const formatSpan = (
  start: string | undefined,
  end: string | undefined,
  isLife: boolean | undefined,
): string => {
  if (!start) return EMPTY_PLACEHOLDER;
  if (isLife) return `${formatDateNumeric(start)} - ${LIFE}`;
  return formatDateRangeOrPlaceholder(start, end);
};

// Both spans on the card are open-ended until their end date is known, so a
// range renders only when both of its bounds are present.
const formatDateRangeOrPlaceholder = (
  start: string | undefined,
  end: string | undefined,
): string =>
  start && end
    ? `${formatDateNumeric(start)} - ${formatDateNumeric(end)}`
    : EMPTY_PLACEHOLDER;

/**
 * US_ID-specific Offense Information section. Contains a card for each offense,
 * showing the conviction, its statute, and its case number, over a row of sentencing facts.
 * An out-of-state or determinate sentence also gets a label under its heading
 * (see offenseFlagLabel).
 *
 * Each fact is either a date or a date range, or a placeholder if the date(s) are unknown.
 *
 * @param caseDetail - The case whose offenses to show.
 * @param showSentencingDate - Whether to add Atlas's sentencing date as the
 *   first fact. The page shows it only with usIdParoleBoardReports on.
 * @param report - The PHI report's Offense Information, when the profile shows
 *   the report. The section then opens with the report's Case Details.
 */
export function UsIdOffenseHistorySection({
  caseDetail,
  showSentencingDate = false,
  report,
}: {
  caseDetail: ParoleCase;
  showSentencingDate?: boolean;
  report?: OffenseInformationReport;
}) {
  return (
    <ParoleSectionCard>
      <ParoleSectionTitle>Offense Information</ParoleSectionTitle>
      {report && (
        <UsIdCaseDetails
          mode={report.mode}
          fields={report.section.fields}
          onSavePsychologicalEvaluation={report.onSavePsychologicalEvaluation}
          onSaveVictim={report.onSaveVictim}
        />
      )}
      <ParoleSubsection>
        <ParoleSubsectionTitle>Instant Offenses</ParoleSubsectionTitle>
        <SectionStack>
          {caseDetail.offenseHistory.offenses.map((offense) => {
            const facts: Array<{ label: string; value: string }> = [
              ...(showSentencingDate
                ? [
                    {
                      label: "Sentencing Date",
                      // Empty for an interstate compact sentence, which has no
                      // Atlas sentencing date.
                      value: formatDateOrPlaceholder(offense.sentencingDate),
                    },
                  ]
                : []),
              {
                label: "Parole Elig.",
                value: formatDateOrPlaceholder(offense.paroleEligibilityDate),
              },
              {
                label: "Full Term",
                value: formatFullTerm(offense),
              },
              {
                label: "Sent. Length",
                value: formatSpan(
                  offense.sentenceStartDate,
                  offense.fullTermDate,
                  offense.isLife,
                ),
              },
              {
                label: "Indeterm. Length",
                value: formatSpan(
                  offense.indeterminateStartDate,
                  offense.indeterminateEndDateInclusive,
                  offense.isLife,
                ),
              },
            ];
            const flagLabel = offenseFlagLabel(offense);

            return (
              // A docket can hold two counts of the same charge, so the
              // docket and charge alone don't identify an offense.
              <OffenseCard
                key={offense.id ?? `${offense.docket}-${offense.conviction}`}
              >
                <OffenseCardHeading>
                  <ParoleRecordHeader>
                    <ParoleRecordHeading>
                      {offense.conviction}
                      {offense.statute && (
                        <ParoleRecordHeaderDetail as="span">
                          §{offense.statute}
                        </ParoleRecordHeaderDetail>
                      )}
                    </ParoleRecordHeading>
                    <ParoleRecordHeaderDetail>
                      Case # {offense.docket}
                    </ParoleRecordHeaderDetail>
                  </ParoleRecordHeader>
                  {flagLabel && (
                    <OffenseFlag>
                      <Icon
                        kind={IconSVG.WarningCircle}
                        size={16}
                        color={palette.signal.important}
                        aria-hidden="true"
                      />
                      {flagLabel}
                    </OffenseFlag>
                  )}
                </OffenseCardHeading>
                <FactRow>
                  {facts.map((fact) => (
                    <OffenseFact key={fact.label}>
                      <ParoleFactLabel>{fact.label}</ParoleFactLabel>
                      <ParoleSmallFactValue>{fact.value}</ParoleSmallFactValue>
                    </OffenseFact>
                  ))}
                </FactRow>
              </OffenseCard>
            );
          })}
        </SectionStack>
      </ParoleSubsection>
    </ParoleSectionCard>
  );
}
