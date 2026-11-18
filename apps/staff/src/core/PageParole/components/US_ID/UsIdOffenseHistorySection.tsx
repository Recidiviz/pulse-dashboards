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
import { ComponentProps, ReactNode } from "react";
import styled from "styled-components";

import { ParoleCase, ParoleOffense } from "~datatypes";
import { Icon, IconSVG, palette } from "~design-system";

import { ParoleBoardReportMode } from "../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import {
  InstantOffenseFields,
  ResolvedOffenseInformation,
} from "../../../../ParoleStore/report/offenseInformation";
import { ResolvedRow } from "../../../../ParoleStore/report/resolveSection";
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
import { reportLinkButtonStyles } from "./report/reportFieldControls";
import { Removal, useRemoveWithUndo } from "./report/useRemoveWithUndo";
import { UsIdCaseDetails } from "./UsIdCaseDetails";
import { UsIdSentencingDate } from "./UsIdSentencingDate";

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

const NoLongerInAtlasNote = styled.div`
  ${typography.Sans14}
  display: flex;
  align-items: center;
  gap: ${rem(spacing.sm)};
  color: ${palette.slate70};
`;

const RemoveButton = styled.button.attrs({ type: "button" })`
  ${reportLinkButtonStyles}
`;

const LIFE = "Life";

/** One of the PHI report's instant offense rows. */
export type InstantOffenseRow = ResolvedRow<InstantOffenseFields>;

/** What the section needs to show the PHI report's Offense Information. */
export type OffenseInformationReport = {
  // EDIT or READ. The report presenter picks it.
  mode: ParoleBoardReportMode;
  section: ResolvedOffenseInformation;
  // Saves the sentencing date the PHI picked, or null when they cleared it.
  onSaveSentencingDate: (
    row: InstantOffenseRow,
    value: string | null,
  ) => Promise<void>;
  // Deletes the PHI's sentencing date so Atlas's shows again.
  onRevertSentencingDate: (row: InstantOffenseRow) => Promise<void>;
  // Removes an offense that's no longer in Atlas, with the PHI's entries.
  onRemoveOffense: (row: InstantOffenseRow) => Removal;
} & Pick<
  ComponentProps<typeof UsIdCaseDetails>,
  "onSavePsychologicalEvaluation" | "onSaveVictim"
>;

// The facts an offense card shows, whether they come from the case or from a
// row of the PHI report.
type CardOffense = Pick<
  ParoleOffense,
  | "conviction"
  | "statute"
  | "docket"
  | "sentenceStartDate"
  | "paroleEligibilityDate"
  | "fullTermDate"
  | "indeterminateStartDate"
  | "indeterminateEndDateInclusive"
  | "isLife"
  | "isOutOfState"
  | "isDeterminate"
>;

const formatDateOrPlaceholder = (date: string | undefined): string =>
  date ? formatDateLong(date) : EMPTY_PLACEHOLDER;

const formatFullTerm = (offense: CardOffense): string =>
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

/** Reads the facts an offense card shows from a row of the PHI report. */
function offenseFromRow({ fields }: InstantOffenseRow): CardOffense {
  return {
    conviction: fields.conviction.value ?? EMPTY_PLACEHOLDER,
    statute: fields.statute.value ?? undefined,
    docket: fields.docket.value ?? EMPTY_PLACEHOLDER,
    sentenceStartDate: fields.sentenceStartDate.value ?? undefined,
    paroleEligibilityDate: fields.paroleEligibilityDate.value ?? undefined,
    fullTermDate: fields.fullTermDate.value ?? undefined,
    indeterminateStartDate: fields.indeterminateStartDate.value ?? undefined,
    indeterminateEndDateInclusive:
      fields.indeterminateEndDateInclusive.value ?? undefined,
    isLife: fields.isLife.value ?? undefined,
    isOutOfState: fields.isOutOfState.value ?? undefined,
    isDeterminate: fields.isDeterminate.value ?? undefined,
  };
}

/**
 * One instant offense: its conviction, statute, and case number, any
 * out-of-state or determinate label, and a row of sentencing facts.
 *
 * @param offense - The facts to show.
 * @param sentencingDate - The Sentencing Date fact, which goes first in the
 *   row, or undefined to leave it out.
 */
function InstantOffenseCard({
  offense,
  sentencingDate,
}: {
  offense: CardOffense;
  sentencingDate?: ReactNode;
}) {
  const facts: Array<{ label: string; value: string }> = [
    {
      label: "Parole Elig.",
      value: formatDateOrPlaceholder(offense.paroleEligibilityDate),
    },
    { label: "Full Term", value: formatFullTerm(offense) },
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
    <OffenseCard>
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
        {sentencingDate && <OffenseFact>{sentencingDate}</OffenseFact>}
        {facts.map((fact) => (
          <OffenseFact key={fact.label}>
            <ParoleFactLabel>{fact.label}</ParoleFactLabel>
            <ParoleSmallFactValue>{fact.value}</ParoleSmallFactValue>
          </OffenseFact>
        ))}
      </FactRow>
    </OffenseCard>
  );
}

/**
 * An offense that has dropped out of Atlas since the PHI dated it. It keeps
 * the label saved with the PHI's first edit and the PHI's date, which can't be
 * changed any more. In edit mode it says the entries are saved and offers to
 * remove them.
 *
 * @param mode - EDIT or READ.
 * @param row - The offense's row of the PHI report.
 * @param onRemove - Removes the row, with a chance to undo.
 */
function NoLongerInAtlasCard({
  mode,
  row,
  onRemove,
}: {
  mode: ParoleBoardReportMode;
  row: InstantOffenseRow;
  onRemove: () => void;
}) {
  return (
    <OffenseCard>
      <OffenseCardHeading>
        <ParoleRecordHeading>{row.label}</ParoleRecordHeading>
        {mode === "EDIT" && (
          <NoLongerInAtlasNote>
            No longer in Atlas. Your entries are saved.
            <RemoveButton
              aria-label={`Remove ${row.label ?? "offense"}`}
              onClick={onRemove}
            >
              Remove
            </RemoveButton>
          </NoLongerInAtlasNote>
        )}
      </OffenseCardHeading>
      <FactRow>
        <OffenseFact>
          <ParoleFactLabel>Sentencing Date</ParoleFactLabel>
          <ParoleSmallFactValue>
            {formatDateOrPlaceholder(
              row.fields.sentencingDate.value ?? undefined,
            )}
          </ParoleSmallFactValue>
        </OffenseFact>
      </FactRow>
    </OffenseCard>
  );
}

/**
 * US_ID-specific Offense Information section. Contains a card for each offense,
 * showing the conviction, its statute, and its case number, over a row of sentencing facts.
 * An out-of-state or determinate sentence also gets a label under its heading
 * (see offenseFlagLabel).
 *
 * Each fact is either a date or a date range, or a placeholder if the date(s) are unknown.
 *
 * When the profile shows the PHI report, the section opens with the report's
 * Case Details, and each offense becomes a row of the report with a Sentencing
 * Date the PHI can correct. An offense the PHI dated that has since left Atlas
 * stays, under its saved label, until the PHI removes it.
 *
 * @param caseDetail - The case whose offenses to show.
 * @param showSentencingDate - Whether to add Atlas's sentencing date as the
 *   first fact when the profile shows no report. The page shows it only with
 *   usIdParoleBoardReports on.
 * @param report - The PHI report's Offense Information, when the profile shows
 *   the report.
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
  const { remove } = useRemoveWithUndo({
    removedMessage: "Offense removed",
    failedMessage: "Offense wasn't removed. Try again.",
    undoFailedMessage: "Offense wasn't restored.",
  });
  const { offenses } = caseDetail.offenseHistory;

  let cards: ReactNode;
  if (report) {
    const reportCards = report.section.rows.map((row) =>
      row.status === "IN_ATLAS" ? (
        <InstantOffenseCard
          key={row.id}
          offense={offenseFromRow(row)}
          sentencingDate={
            <UsIdSentencingDate
              mode={report.mode}
              field={row.fields.sentencingDate}
              onSave={(value) => report.onSaveSentencingDate(row, value)}
              onRevert={() => report.onRevertSentencingDate(row)}
            />
          }
        />
      ) : (
        <NoLongerInAtlasCard
          key={row.id}
          mode={report.mode}
          row={row}
          onRemove={() => remove(row.id, () => report.onRemoveOffense(row))}
        />
      ),
    );
    // The report has no row for an offense without an id, such as the
    // placeholder for a resident with no sentences, so it shows as it does
    // without the report.
    const offensesWithoutId = offenses
      .filter((offense) => offense.id === undefined)
      .map((offense) => (
        <InstantOffenseCard
          key={`${offense.docket}-${offense.conviction}`}
          offense={offense}
        />
      ));
    cards = [...reportCards, ...offensesWithoutId];
  } else {
    cards = offenses.map((offense) => (
      // A docket can hold two counts of the same charge, so the docket and
      // charge alone don't identify an offense.
      <InstantOffenseCard
        key={offense.id ?? `${offense.docket}-${offense.conviction}`}
        offense={offense}
        sentencingDate={
          showSentencingDate && (
            <>
              <ParoleFactLabel>Sentencing Date</ParoleFactLabel>
              <ParoleSmallFactValue>
                {/* Empty for an interstate compact sentence, which has no
                    Atlas sentencing date. */}
                {formatDateOrPlaceholder(offense.sentencingDate)}
              </ParoleSmallFactValue>
            </>
          )
        }
      />
    ));
  }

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
        <SectionStack>{cards}</SectionStack>
      </ParoleSubsection>
    </ParoleSectionCard>
  );
}
