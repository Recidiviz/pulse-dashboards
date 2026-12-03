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
import styled from "styled-components";

import { ParoleHearingHistoryEntry } from "~datatypes";
import { palette } from "~design-system";

import { ParoleBoardReportMode } from "../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import {
  HearingHistoryRowFields,
  ResolvedHearingHistory,
} from "../../../../ParoleStore/report/hearingHistory";
import { ResolvedRow } from "../../../../ParoleStore/report/resolveSection";
import {
  ParoleSectionCard,
  ParoleSectionTitle,
  ParoleSubsectionCaption,
} from "../ParoleCaseProfileStyles";
import { formatMonthYearNumeric, Hr } from "../shared";
import { parseReportMonth } from "./report/reportMonth";
import { ReportMonthInput } from "./report/ReportMonthInput";
import { ReportRowColumn } from "./report/reportRowColumn";
import { ReportRowList } from "./report/ReportRowList";
import { ReportRowValues } from "./report/reportRowValues";
import { ReportTextInput } from "./report/ReportTextInput";
import { Removal } from "./report/useRemoveWithUndo";

const EMPTY_STATE_TEXT = "No hearing history on record";
const REPORT_EMPTY_STATE_TEXT = "No prior hearings on record in Atlas";

// The data sheet's character limits.
export const HEARING_TYPE_MAX_LENGTH = 100;
export const HEARING_OUTCOME_MAX_LENGTH = 250;

/** One of the PHI report's Hearing History rows. */
export type HearingHistoryRow = ResolvedRow<HearingHistoryRowFields>;

/** What the section needs to show the PHI report's Hearing History. */
export type HearingHistoryReport = {
  // EDIT or READ. The report presenter picks it.
  mode: ParoleBoardReportMode;
  section: ResolvedHearingHistory;
  // Saves a hearing's changed values. A hearing the PHI is adding arrives as
  // a row with status ADDED_BY_PHI and no label, and its first save creates
  // it. A null value clears the field.
  onSave: (
    row: Pick<HearingHistoryRow, "id" | "status" | "label">,
    changes: Partial<ReportRowValues<HearingHistoryRowFields>>,
  ) => Promise<void>;
  // Deletes the PHI's value for one field of a hearing from Atlas, so
  // Atlas's shows again.
  onRevert: (
    row: HearingHistoryRow,
    field: keyof HearingHistoryRowFields,
  ) => Promise<void>;
  // Starts removing a hearing and returns the write and its undo, as
  // ParoleBoardReportPresenter.removeRow does.
  onRemove: (row: HearingHistoryRow) => Removal;
};

// The month as V1's list shows it, such as "1/2018".
const formatHearingMonth = (month: string) =>
  formatMonthYearNumeric(parseReportMonth(month));

export const HEARING_HISTORY_COLUMNS: ReadonlyArray<
  ReportRowColumn<HearingHistoryRowFields>
> = [
  {
    header: "Date",
    fields: ["date"],
    width: "8rem",
    display: ({ date }) => date && formatHearingMonth(date),
    describeAtlas: ({ date }) => (date ? formatHearingMonth(date) : "no date"),
    input: ({ values, onChange, label, disabled }) => (
      <ReportMonthInput
        value={values.date}
        onChange={(date) => onChange({ date })}
        label={label}
        disabled={disabled}
      />
    ),
  },
  {
    header: "Hearing type",
    fields: ["hearingType"],
    width: "14rem",
    display: ({ hearingType }) => hearingType,
    describeAtlas: ({ hearingType }) => hearingType ?? "no hearing type",
    input: ({ values, onChange, label, disabled }) => (
      <ReportTextInput
        value={values.hearingType}
        onChange={(hearingType) => onChange({ hearingType })}
        label={label}
        maxLength={HEARING_TYPE_MAX_LENGTH}
        disabled={disabled}
      />
    ),
  },
  {
    header: "Outcome",
    fields: ["outcome"],
    display: ({ outcome }) => outcome,
    describeAtlas: ({ outcome }) => outcome ?? "no outcome",
    input: ({ values, onChange, label, disabled }) => (
      <ReportTextInput
        value={values.outcome}
        onChange={(outcome) => onChange({ outcome })}
        label={label}
        maxLength={HEARING_OUTCOME_MAX_LENGTH}
        rows={3}
        disabled={disabled}
      />
    ),
  },
];

const HearingList = styled.ul`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.lg)};
  margin: 0;
  padding: 0;
  list-style: none;
`;

const HearingItem = styled.li`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.lg)};
`;

const HearingDetails = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.sm)};
`;

const HearingDate = styled.div`
  ${typography.Sans12}
  color: ${palette.slate85};
`;

const HearingType = styled.div`
  ${typography.Sans16}
  font-weight: 600;
  color: ${palette.pine2};
`;

const HearingDecision = styled.div`
  ${typography.Sans14}
  color: ${palette.text.primary};
`;

/**
 * The PHI report's Hearing History: a table of the case's hearings with their
 * month, type, and outcome. In edit mode the PHI adds and edits a hearing in
 * a modal, removes one with undo, and reverts a value they changed to Atlas's.
 */
function HearingHistoryReportCard({
  report,
}: {
  report: HearingHistoryReport;
}) {
  const { rows } = report.section;
  return (
    <ParoleSectionCard>
      <ParoleSectionTitle>Hearing History</ParoleSectionTitle>
      <ReportRowList
        mode={report.mode}
        rows={rows}
        columns={HEARING_HISTORY_COLUMNS}
        itemName="Hearing"
        emptyState={REPORT_EMPTY_STATE_TEXT}
        onSave={(rowId, changes) =>
          report.onSave(
            rows.find((row) => row.id === rowId) ?? {
              id: rowId,
              status: "ADDED_BY_PHI",
              label: null,
            },
            changes,
          )
        }
        onRevert={report.onRevert}
        onRemove={report.onRemove}
      />
    </ParoleSectionCard>
  );
}

/**
 * US_ID's Hearing History card: one entry per hearing the Board already held,
 * with the month it took place, its type, and the decision. Shows an empty
 * state when the case has no held hearings.
 *
 * When the profile shows the PHI report, the card shows the report's Hearing
 * History instead, where the PHI can correct, remove, and add hearings.
 *
 * @param hearingHistory - The case's held hearings, in the order to show them.
 * @param report - The PHI report's Hearing History, when the profile shows
 *   the report.
 */
export function UsIdHearingHistorySection({
  hearingHistory,
  report,
}: {
  hearingHistory: Array<ParoleHearingHistoryEntry>;
  report?: HearingHistoryReport;
}) {
  if (report) return <HearingHistoryReportCard report={report} />;

  if (!hearingHistory.length) {
    return (
      <ParoleSectionCard>
        <ParoleSectionTitle>Hearing History</ParoleSectionTitle>
        <ParoleSubsectionCaption>{EMPTY_STATE_TEXT}</ParoleSubsectionCaption>
      </ParoleSectionCard>
    );
  }

  return (
    <ParoleSectionCard>
      <ParoleSectionTitle>Hearing History</ParoleSectionTitle>
      <HearingList>
        {hearingHistory.map((hearing, index) => (
          <HearingItem
            key={
              hearing.externalId ??
              `${hearing.hearingDate}-${hearing.hearingType}-${hearing.hearingSubtype}-${hearing.hearingDecision}`
            }
          >
            <HearingDetails>
              <HearingDate>
                {formatMonthYearNumeric(hearing.hearingDate)}
              </HearingDate>
              <HearingType>{hearing.hearingType}</HearingType>
              {hearing.hearingDecision && (
                <HearingDecision>{hearing.hearingDecision}</HearingDecision>
              )}
            </HearingDetails>
            {index < hearingHistory.length - 1 && <Hr />}
          </HearingItem>
        ))}
      </HearingList>
    </ParoleSectionCard>
  );
}
